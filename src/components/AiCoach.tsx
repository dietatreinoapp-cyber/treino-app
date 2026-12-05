import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { suggestSheetAdjustments } from "@/lib/ai-coach.functions";

type Form = { objectives: string; limitations: string; availability: string };
const FIELDS: [keyof Form, string, string][] = [
  ["objectives", "Objetivos", "Ex.: hipertrofia de quadríceps, emagrecimento"],
  ["limitations", "Limitações e lesões", "Ex.: dor no joelho direito, hérnia L5-S1"],
  ["availability", "Disponibilidade e preferências", "Ex.: 4x por semana, 50 min, prefere halteres"],
];

export function AiCoach({ studentId }: { studentId: string }) {
  const [form, setForm] = useState<Form>({ objectives: "", limitations: "", availability: "" });
  const [status, setStatus] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const suggest = useServerFn(suggestSheetAdjustments);
  useEffect(() => {
    void supabase.from("student_assessments").select("objectives,limitations,availability").eq("user_id", studentId).maybeSingle().then(r => { if (r.data) setForm(r.data); });
  }, [studentId]);
  const save = async () => {
    const r = await supabase.from("student_assessments").upsert({ user_id: studentId, ...form, updated_at: new Date().toISOString() });
    setStatus(r.error ? `Não foi possível salvar. ${r.error.message}` : "Avaliação salva.");
    return !r.error;
  };
  const analyze = async () => {
    setBusy(true); setResult(""); setStatus("Analisando o histórico…");
    try {
      if (!(await save())) return;
      const r = await suggest({ data: { studentId } });
      setResult(r.text); setStatus("");
    } catch (e) { setStatus(e instanceof Error ? e.message : "Erro na análise."); }
    finally { setBusy(false); }
  };
  return <div className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
    <h3 className="font-semibold">Avaliação e sugestões da IA</h3>
    <p className="mt-1 text-xs text-muted-foreground">Visível só para o treinador. A IA apenas sugere; a ficha não é alterada sozinha.</p>
    {FIELDS.map(([k, label, ph]) => <label key={k} className="mt-3 block text-xs text-muted-foreground">{label}
      <textarea aria-label={label} className="field mt-1 min-h-16 w-full p-2" placeholder={ph} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}/></label>)}
    <div className="mt-3 flex flex-wrap gap-2">
      <Button variant="secondary" disabled={busy} onClick={() => void save()}>Salvar</Button>
      <Button disabled={busy} onClick={() => void analyze()}><Sparkles size={16}/>{busy ? "Analisando…" : "Sugerir ajustes"}</Button>
    </div>
    {status && <p role="status" className="mt-2 text-sm text-muted-foreground">{status}</p>}
    {result && <div className="mt-3 whitespace-pre-wrap rounded border border-border p-3 text-sm">{result}</div>}
  </div>;
}
