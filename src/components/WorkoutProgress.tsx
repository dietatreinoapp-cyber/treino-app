import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MUSCLE_GROUPS, cardioProgress, performedCardioTypes, exerciseProgress, performedExercises, type Session } from "@/lib/workout";

const fmt = (d: string) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export function WorkoutProgress({ history }: { history: Session[] }) {
  const [mode, setMode] = useState<"forca" | "cardio">("forca");
  const [cardioType, setCardioType] = useState("");
  const cardioTypes = useMemo(() => performedCardioTypes(history), [history]);
  const cardio = useMemo(() => cardioType ? cardioProgress(history, cardioType).map(p => ({ ...p, label: fmt(p.date) })) : [], [history, cardioType]);
  const [group, setGroup] = useState("");
  const [exercise, setExercise] = useState("");
  const exercises = useMemo(() => group ? performedExercises(history, group) : [], [history, group]);
  const data = useMemo(() => exercise ? exerciseProgress(history, exercise).map(p => ({ ...p, label: fmt(p.date) })) : [], [history, exercise]);
  const axis = { fill: "var(--muted-foreground)", fontSize: 11 };
  const toggle = <div className="grid grid-cols-2 gap-2">{([["forca","Musculação"],["cardio","Cardio"]] as const).map(([k,l]) => <button key={k} type="button" aria-pressed={mode===k} onClick={() => setMode(k)} className={`h-11 rounded-md text-sm ${mode===k ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{l}</button>)}</div>;
  if (mode === "cardio") return <section className="space-y-4">{toggle}
    <p className="text-xs uppercase tracking-wide text-muted-foreground">Evolução do cardio em todas as fichas</p>
    {cardioTypes.length ? <label className="block text-xs text-muted-foreground">Modalidade
      <select aria-label="Modalidade de cardio" className="field mt-1 h-11 w-full" value={cardioType} onChange={e => setCardioType(e.target.value)}>
        <option value="">Selecione</option>{cardioTypes.map(t => <option key={t} value={t}>{t}</option>)}
      </select></label> : null}
    {!cardioTypes.length ? <p className="text-sm text-muted-foreground">Nenhum cardio registrado ainda.</p> : !cardioType ? null : cardio.length ? <div className="rounded-lg border border-border/60 bg-card p-3 shadow-sm"><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%">
      <LineChart data={cardio} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="label" tick={axis}/><YAxis yAxisId="min" tick={axis}/><YAxis yAxisId="km" orientation="right" tick={axis}/>
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}/><Legend wrapperStyle={{ fontSize: 12 }}/>
        <Line yAxisId="min" type="monotone" dataKey="minutes" name="Minutos" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }}/>
        <Line yAxisId="km" type="monotone" dataKey="km" name="Distância (km)" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3 }}/>
      </LineChart></ResponsiveContainer></div><p className="mt-2 text-xs text-muted-foreground">{cardio.length} {cardio.length === 1 ? "sessão" : "sessões"} de {cardioType}</p></div> : null}
  </section>;
  return <section className="space-y-4">{toggle}
    <p className="text-xs uppercase tracking-wide text-muted-foreground">Evolução de carga e repetições em todas as fichas</p>
    <label className="block text-xs text-muted-foreground">Grupamento muscular
      <select aria-label="Grupamento muscular" className="field mt-1 h-11 w-full" value={group} onChange={e => { setGroup(e.target.value); setExercise(""); }}>
        <option value="">Selecione</option>{MUSCLE_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
      </select></label>
    {group && (exercises.length ? <label className="block text-xs text-muted-foreground">Exercício
      <select aria-label="Exercício" className="field mt-1 h-11 w-full" value={exercise} onChange={e => setExercise(e.target.value)}>
        <option value="">Selecione</option>{exercises.map(n => <option key={n} value={n}>{n}</option>)}
      </select></label> : <p className="text-sm text-muted-foreground">Nenhum exercício de {group} registrado ainda.</p>)}
    {exercise && data.length > 0 && <div className="rounded-lg border border-border/60 bg-card p-3 shadow-sm">
      <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/>
          <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}/>
          <YAxis yAxisId="kg" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}/>
          <YAxis yAxisId="reps" orientation="right" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}/>
          <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}/>
          <Legend wrapperStyle={{ fontSize: 12 }}/>
          <Line yAxisId="kg" type="monotone" dataKey="kg" name="Carga (kg)" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }}/>
          <Line yAxisId="reps" type="monotone" dataKey="reps" name="Reps" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3 }}/>
        </LineChart>
      </ResponsiveContainer></div>
      <p className="mt-2 text-xs text-muted-foreground">{data.length} {data.length === 1 ? "treino" : "treinos"} · maior carga e maior número de repetições de cada treino</p>
    </div>}
  </section>;
}
