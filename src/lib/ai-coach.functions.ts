import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const INSTRUCTIONS = `Você é um assistente de um treinador de musculação e nutricionista esportivo (Caio Correa Goulart).
Analise objetivos, limitações, disponibilidade, a ficha atual e o histórico real de treinos do aluno.
Responda em português do Brasil, em texto simples com tópicos curtos:
1. Diagnóstico (adesão, progressão de carga, trocas de exercício, platôs).
2. Ajustes sugeridos na ficha (exercício, séries, repetições), cada um com justificativa curta.
3. Cuidados com as limitações informadas.
Seja prático e objetivo. Não invente dados que não estejam no histórico. As sugestões serão revisadas pelo treinador.`;

export const suggestSheetAdjustments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { studentId: string }) => {
    if (typeof d?.studentId !== "string" || !/^[0-9a-f-]{36}$/i.test(d.studentId)) throw new Error("Aluno inválido");
    return d;
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: trainer } = await sb.rpc("is_trainer");
    if (trainer !== true) throw new Error("Apenas o treinador pode usar a análise.");
    const [a, s, u] = await Promise.all([
      sb.from("student_assessments").select("objectives,limitations,availability").eq("user_id", data.studentId).maybeSingle(),
      sb.from("training_sheets").select("name,plan,cardio_goal_minutes").eq("student_id", data.studentId).eq("active", true).maybeSingle(),
      sb.from("user_data").select("history").eq("user_id", data.studentId).maybeSingle(),
    ]);
    const history = Array.isArray(u.data?.history) ? (u.data!.history as unknown[]).slice(-20) : [];
    const input = JSON.stringify({ avaliacao: a.data ?? {}, ficha_atual: s.data ?? null, ultimos_treinos: history }).slice(0, 60000);

    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Análise indisponível: chave de IA não configurada.");
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({ model: "openai/gpt-6-astra", instructions: INSTRUCTIONS, input, reasoning: { effort: "low" }, store: false, stream: true }),
    });
    if (!res.ok || !res.body) {
      if (res.status === 402) throw new Error("Créditos de IA esgotados. Adicione créditos no workspace.");
      if (res.status === 429) throw new Error("Muitas análises seguidas. Aguarde um minuto e tente de novo.");
      throw new Error(`Não foi possível gerar a análise (erro ${res.status}).`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          const ev = JSON.parse(raw);
          if (ev.type === "response.output_text.delta") text += ev.delta ?? "";
          if (ev.type === "error" || ev.type === "response.failed") throw new Error("A IA não conseguiu concluir a análise.");
        } catch (e) { if (e instanceof Error && e.message.startsWith("A IA")) throw e; }
      }
    }
    if (!text.trim()) throw new Error("A IA não retornou sugestões.");
    return { text };
  });
