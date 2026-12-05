import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MUSCLE_GROUPS } from "@/lib/workout";
import { parseGeneratedSheetPayload, type GeneratedSheet } from "@/lib/sheet-generator";

const INSTRUCTIONS = `Você é um assistente técnico de um treinador de musculação e nutricionista esportivo (Caio Correa Goulart).
Converta o texto fornecido (metodologia científica, protocolo, lista de exercícios e/ou diretrizes) em uma ficha de treino estruturada em português do Brasil.
Regras obrigatórias:
- Use exatamente um destes grupos musculares em cada exercício: ${MUSCLE_GROUPS.join(", ")}.
- Se o texto trouxer faixa de repetições (ex: 8-12), use o valor alvo superior (ex: 12) em "reps" e registre a faixa exata em "note" (ex: "8-12 reps · descanso 2 min").
- Preserve RIR/RPE, tempo de descanso e observações técnicas em "rir", "note" e "guidance".
- Extraia todas as regras, recomendações, progressão, aquecimento e diretrizes metodológicas do texto para "guidelines" como pares de título curto e descrição completa.
- Se houver dias exclusivos de cardio, marque cardioOnly: true e coloque a orientação em cardioGuidance.
- Quando o texto indicar bi-set ou super-série (dois exercícios consecutivos feitos em par sem descanso entre eles), preencha "biset" com o mesmo código curto (ex: "bs1") nos dois exercícios; caso contrário deixe "biset" como string vazia "".
- Não invente exercícios que não estejam no texto; organize fielmente o que foi enviado.`;

const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "cardioGoalMinutes", "days", "guidelines"],
  properties: {
    name: { type: "string" },
    cardioGoalMinutes: { type: ["integer", "null"] },
    days: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "title", "focus", "cardioOnly", "cardioGuidance", "exercises"],
        properties: {
          label: { type: "string" },
          title: { type: "string" },
          focus: { type: "string" },
          cardioOnly: { type: "boolean" },
          cardioGuidance: { type: "string" },
          exercises: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "group", "sets", "reps", "rir", "note", "guidance", "biset"],
              properties: {
                name: { type: "string" },
                group: { type: "string" },
                sets: { type: "integer" },
                reps: { type: "integer" },
                rir: { type: "string" },
                note: { type: "string" },
                guidance: { type: "string" },
                biset: { type: "string" },
              },
            },
          },
        },
      },
    },
    guidelines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
        },
      },
    },
  },
};

export const generateSheetFromText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { text: string; sheetName?: string }) => {
    const text = typeof d?.text === "string" ? d.text.trim() : "";
    if (text.length < 15) throw new Error("Cole pelo menos uma lista básica de exercícios ou diretrizes.");
    if (text.length > 30000) throw new Error("Texto muito longo (limite de 30.000 caracteres).");
    const sheetName = typeof d?.sheetName === "string" ? d.sheetName.trim().slice(0, 100) : "";
    return { text, sheetName };
  })
  .handler(async ({ data, context }): Promise<GeneratedSheet> => {
    const { data: trainer } = await context.supabase.rpc("is_trainer");
    if (trainer !== true) throw new Error("Apenas o treinador pode gerar fichas.");

    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Geração indisponível: chave de IA não configurada.");

    const userInput = data.sheetName
      ? `Nome sugerido para a ficha: ${data.sheetName}\n\nTexto da metodologia/treino:\n${data.text}`
      : data.text;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        instructions: INSTRUCTIONS,
        input: userInput,
        reasoning: { effort: "low" },
        store: false,
        stream: true,
        text: {
          format: {
            type: "json_schema",
            name: "training_sheet",
            strict: true,
            schema: OUTPUT_SCHEMA,
          },
        },
      }),
    });

    if (!res.ok || !res.body) {
      if (res.status === 402) throw new Error("Créditos de IA esgotados. Adicione créditos no workspace.");
      if (res.status === 429) throw new Error("Muitas gerações seguidas. Aguarde um minuto e tente novamente.");
      throw new Error(`Não foi possível gerar a ficha (erro ${res.status}).`);
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let output = "";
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
          if (ev.type === "response.output_text.delta") output += ev.delta ?? "";
          if (ev.type === "error" || ev.type === "response.failed") {
            throw new Error("A IA não conseguiu estruturar a ficha.");
          }
        } catch (e) {
          if (e instanceof Error && e.message.startsWith("A IA")) throw e;
        }
      }
    }

    if (!output.trim()) throw new Error("A IA não retornou uma ficha válida.");
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(output);
    } catch {
      throw new Error("Não foi possível ler a estrutura retornada pela IA. Tente novamente.");
    }
    return parseGeneratedSheetPayload(parsedJson, data.sheetName || "NOVA FICHA");
  });