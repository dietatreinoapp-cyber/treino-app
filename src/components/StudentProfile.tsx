import { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiCoach } from "@/components/AiCoach";
import { supabase } from "@/integrations/supabase/client";
import { cardioWeekProgress, localDateKey, weightProjection, type Session } from "@/lib/workout";

const RATES = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
const rateLabel = (r: number) => r === 0 ? "Manter o peso" : `${r > 0 ? "Ganhar" : "Perder"} ${String(Math.abs(r)).replace(".", ",")} kg/semana`;
type Entry = { id: string; recorded_on: string; weight_kg: number };

export function StudentProfile({ studentId, admin, own, writable, history, cardioGoal }: { studentId: string; admin: boolean; own: boolean; writable: boolean; history: Session[]; cardioGoal: number | null | undefined }) {
  const [rate, setRate] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [weight, setWeight] = useState("");
  const [day, setDay] = useState(localDateKey(new Date()));
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    void Promise.all([supabase.from("student_goals").select("weekly_weight_change").eq("user_id", studentId).maybeSingle(), supabase.from("body_weights").select("id,recorded_on,weight_kg").eq("user_id", studentId).order("recorded_on")]).then(([g, w]) => {
      if (off) return;
      setRate(Number(g.data?.weekly_weight_change ?? 0));
      setEntries((w.data ?? []).map(e => ({ ...e, weight_kg: Number(e.weight_kg) })));
    });
    return () => { off = true; };
  }, [studentId]);
  const saveRate = async (value: number) => {
    setRate(value); setBusy(true);
    const r = await supabase.from("student_goals").upsert({ user_id: studentId, weekly_weight_change: value, updated_at: new Date().toISOString() });
    setBusy(false); setStatus(r.error ? `Não foi possível salvar a meta. ${r.error.message}` : "Meta salva.");
  };
  const addWeight = async () => {
    const v = Number(weight.replace(",", "."));
    if (!(v > 20 && v < 400)) { setStatus("Informe um peso válido em kg."); return; }
    setBusy(true);
    const r = await supabase.from("body_weights").insert({ weight_kg: v, recorded_on: day }).select("id,recorded_on,weight_kg").single();
    setBusy(false);
    if (r.error) { setStatus(`Não foi possível registrar. ${r.error.message}`); return; }
    setEntries([...entries, { ...r.data, weight_kg: Number(r.data.weight_kg) }]); setWeight(""); setStatus("Peso registrado.");
  };
  const remove = async (id: string) => {
    if (!confirm("Excluir este registro de peso?")) return;
    const r = await supabase.from("body_weights").delete().eq("id", id);
    if (!r.error) setEntries(entries.filter(e => e.id !== id));
  };
  const points = weightProjection(entries, rate).map(p => ({ ...p, label: new Date(`${p.date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) }));
  const latest = points.at(-1);
  const cardio = cardioGoal ? cardioWeekProgress(history, cardioGoal) : undefined;
  const axis = { fill: "var(--muted-foreground)", fontSize: 11 };
  return <section className="space-y-5">
    <div className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
      <h3 className="font-semibold">Meta de peso</h3>
      {admin ? <label className="mt-2 block text-xs text-muted-foreground">Ganho ou perda por semana
        <select aria-label="Meta de peso por semana" disabled={busy} className="field mt-1 h-11 w-full" value={rate} onChange={e => void saveRate(Number(e.target.value))}>{RATES.map(r => <option key={r} value={r}>{rateLabel(r)}</option>)}</select></label>
        : <p className="mt-1 text-sm">{rateLabel(rate)}</p>}
    </div>
    <div className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
      <h3 className="font-semibold">Peso corporal</h3>
      {own && writable && <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <label className="text-xs text-muted-foreground">Peso (kg)<input aria-label="Peso corporal" inputMode="decimal" className="field mt-1 h-11 w-full" placeholder="0" value={weight} onChange={e => /^\d{0,3}([.,]\d{0,2})?$/.test(e.target.value) && setWeight(e.target.value)}/></label>
        <label className="text-xs text-muted-foreground">Data<input type="date" aria-label="Data do peso" className="field mt-1 h-11 w-full" value={day} max={localDateKey(new Date())} onChange={e => setDay(e.target.value || localDateKey(new Date()))}/></label>
        <Button className="h-11" disabled={busy || !weight} onClick={() => void addWeight()}>Registrar</Button>
      </div>}
      {points.length ? <>
        <div className="mt-4 h-60 w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="label" tick={axis}/><YAxis domain={["auto", "auto"]} tick={axis}/>
          <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}/><Legend wrapperStyle={{ fontSize: 12 }}/>
          <Line type="monotone" dataKey="weight" name="Peso (kg)" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }}/>
          <Line type="monotone" dataKey="expected" name="Meta (kg)" stroke="var(--foreground)" strokeDasharray="5 4" strokeWidth={2} dot={false}/>
        </LineChart></ResponsiveContainer></div>
        {latest && points.length > 1 && <p className={`mt-2 text-sm font-semibold ${latest.onTrack ? "text-foreground" : "text-accent"}`}>{latest.onTrack ? "Dentro do esperado" : "Fora do esperado"} · atual {String(latest.weight).replace(".", ",")} kg, meta {String(latest.expected).replace(".", ",")} kg</p>}
        <ul className="mt-3 divide-y divide-border text-sm">{[...entries].sort((a, b) => b.recorded_on.localeCompare(a.recorded_on)).map(e => <li key={e.id} className="flex items-center justify-between py-2"><span>{new Date(`${e.recorded_on}T12:00:00`).toLocaleDateString("pt-BR")} · {String(e.weight_kg).replace(".", ",")} kg</span>{(admin || (own && writable)) && <Button variant="ghost" size="icon" aria-label="Excluir peso" onClick={() => void remove(e.id)}><Trash2 size={16}/></Button>}</li>)}</ul>
      </> : <p className="mt-3 text-sm text-muted-foreground">Nenhum peso registrado ainda.</p>}
    </div>
    {admin && !own && <AiCoach studentId={studentId}/>}
    {status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
  </section>;
}
