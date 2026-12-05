import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { SessionEditor } from "@/components/SessionEditor";
import { Button } from "@/components/ui/button";
import { formatDuration, localDateKey, volumeLoad, weeklyVolume, weeklyCardio, setsDoneByGroup, monthTitle, MUSCLE_GROUPS, type Day, type Session } from "@/lib/workout";

export type Sheet = { id: string; student_id: string; name: string; plan: Day[]; active: boolean; starts_on?: string | null; ends_on?: string | null; guidelines?: string[][] | null; cardio_goal_minutes?: number | null; folder_id?: string | null };

export function HistoryCalendar({ history,admin=false,canDelete=admin,busy=false,onManage }: { history: Session[];admin?:boolean;canDelete?:boolean;busy?:boolean;onManage?:(session:Session,replacement:Session|null)=>Promise<boolean> }) {
  const [editing,setEditing]=useState("");
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(() => localDateKey(new Date()));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const dates = new Set(history.map(s => localDateKey(s.date)));
  const sessions = history.filter(s => localDateKey(s.date) === selected);
  return <section>
    <div className="flex items-center justify-between gap-3">
      <Button variant="secondary" size="icon" aria-label="Mês anterior" title="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></Button>
      <h2 className="font-display text-xl">{monthTitle(month)}</h2>
      <Button variant="secondary" size="icon" aria-label="Próximo mês" title="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></Button>
    </div>
    <div className="mt-4 grid grid-cols-7 gap-1">
      {["S", "T", "Q", "Q", "S", "S", "D"].map((d, i) => <div key={i} className="py-2 text-center text-xs text-muted-foreground">{d}</div>)}
      {Array.from({length: offset}, (_, i) => <div key={`blank${i}`} />)}
      {Array.from({length: days}, (_, i) => {
        const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
        const key = localDateKey(date);
        return <Button key={key} variant="workout" size="content" aria-label={date.toLocaleDateString("pt-BR")} aria-pressed={selected === key} onClick={() => setSelected(key)} className={`relative h-11 w-full flex-col rounded-md ${selected === key ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}>
          {i + 1}{dates.has(key) && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" />}
        </Button>;
      })}
    </div>
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="font-display text-xl">{new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", {day: "numeric", month: "long"})}</h3>
      {!sessions.length && <p className="py-8 text-sm text-muted-foreground">Nenhum treino registrado nesta data.</p>}
      <div className="mt-3 space-y-4">{sessions.map(s => <details key={s.id} open className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
        <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-3">
           <div className="min-w-0"><h3 className="font-display font-semibold">{s.logs.length ? `Treino ${s.dayId}` : "Cardio"}</h3><p className="break-words text-xs text-muted-foreground">{s.sheetName ?? "Ficha anterior"} · {new Date(s.date).toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"})}</p>{s.cardio && <p className="mt-1 text-xs text-muted-foreground">Cardio · {s.cardio.type} · {s.cardio.durationSeconds ? formatDuration(s.cardio.durationSeconds) : s.cardio.minutes ? `${s.cardio.minutes} min` : ""}{s.cardio.distanceKm ? `${s.cardio.minutes || s.cardio.durationSeconds ? " · " : ""}${s.cardio.distanceKm.toLocaleString("pt-BR")} km` : ""}{s.cardio.note ? ` — ${s.cardio.note}` : ""}</p>}{s.cardio?.intervals && <p className="text-xs text-muted-foreground">Intervalado: {s.cardio.intervals.map((b,k) => `B${k+1} ${b.minutes} min${b.speed ? ` @ ${b.speed} km/h` : ""}`).join(" · ")}</p>}{s.cardio?.combined && <p className="text-xs text-muted-foreground">Combinado: {s.cardio.combined.map(c => `${c.type} ${c.minutes} min${c.distanceKm ? ` · ${c.distanceKm} km` : ""}`).join(" + ")} (total somado)</p>}{s.note && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">Observações gerais · {s.note}</p>}{s.durationSeconds !== undefined && <p className="mt-1 text-xs font-semibold text-foreground">Tempo de treino · {formatDuration(s.durationSeconds)}</p>}</div>
          <div className="shrink-0 text-right"><p className="font-display text-xl">{volumeLoad(s.logs).toLocaleString("pt-BR")} kg</p><p className="text-xs text-muted-foreground">Volume total</p></div>
        </summary>
        {admin && onManage && <div className="mt-3 flex gap-2"><Button variant="secondary" size="icon" title="Editar registro" aria-label={`Editar registro ${s.id}`} disabled={busy} onClick={() => setEditing(s.id)}><Pencil size={16}/></Button>{canDelete && <Button variant="secondary" size="icon" title="Excluir registro" aria-label={`Excluir registro ${s.id}`} disabled={busy} onClick={() => {if(window.confirm("Excluir este registro do histórico? Esta ação não pode ser desfeita."))void onManage(s,null);}}><Trash2 size={16}/></Button>}</div>}
        {editing===s.id && admin && onManage ? <SessionEditor session={s} busy={busy} onSave={value => onManage(s,value)} onCancel={() => setEditing("")}/> : <ul className="mt-4 space-y-3">{s.logs.map(l => <li key={l.exerciseId} className="border-t border-border pt-3 text-sm"><p className="font-semibold">{l.name}{l.originalName ? <span className="ml-1 text-xs font-normal text-muted-foreground">({l.alternative ? `2ª opção de ${l.originalName}` : `substituiu ${l.originalName}`})</span> : null}</p><p className="mt-1 text-muted-foreground">{l.sets.map((x, i) => x.load ? `${i + 1}ª ${x.load}kg × ${x.reps || "—"}` : "").filter(Boolean).join(" · ") || "—"}</p>{l.sets.some(x => x.note) && <p className="mt-1 text-xs text-muted-foreground">{l.sets.map((x, i) => x.note ? `${i + 1}ª: ${x.note}` : "").filter(Boolean).join(" · ")}</p>}</li>)}</ul>}
      </details>)}</div>
    </div>
  </section>;
}

export function SheetVolume({ sheets, history = [] }: { sheets: Sheet[]; history?: Session[] }) {
  const [selected, setSelected] = useState(sheets.find(s => s.active)?.id ?? sheets[0]?.id ?? "");
  const sheet = sheets.find(s => s.id === selected) ?? sheets[0];
  if (!sheet) return <p className="text-muted-foreground">Nenhuma ficha disponível.</p>;
  const volume = new Map(weeklyVolume(sheet.plan).map(r => [r.group, r]));
  const rows = MUSCLE_GROUPS.map(group => volume.get(group) ?? {group, sets: 0, freq: 0}).sort((a, b) => b.sets - a.sets);
  const max = Math.max(1, ...rows.map(r => r.sets));
  const cardio = weeklyCardio(history);
  const prev = setsDoneByGroup(history, -1); const curr = setsDoneByGroup(history, 0);
  return <section>
    <label className="text-sm text-muted-foreground">Ficha de treino<select className="field mt-2 h-12 w-full" value={sheet.id} onChange={e => setSelected(e.target.value)}>{sheets.map(s => <option key={s.id} value={s.id}>{s.name}{s.active ? " · Atual" : " · Anterior"}</option>)}</select></label>
    <h2 className="font-display mt-6 text-2xl">Séries semanais por músculo</h2>
    <div className="mt-6 space-y-5">{rows.map(r => <div key={r.group}><div className="flex justify-between gap-2 text-sm"><span className="font-semibold">{r.group}</span><span className="text-muted-foreground">{r.sets ? `${r.sets} séries · ${r.freq}x/sem` : "0 séries"}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-accent" style={{width: `${r.sets / max * 100}%`}} /></div><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><p className="text-muted-foreground">Semana anterior: <span className="font-semibold text-foreground">{prev.get(r.group) ?? 0}/{r.sets}</span></p><p className="text-muted-foreground">Semana atual: <span className={`font-semibold ${(curr.get(r.group) ?? 0) >= r.sets && r.sets ? "text-success" : "text-foreground"}`}>{curr.get(r.group) ?? 0}/{r.sets}</span></p></div></div>)}</div>
    <h2 className="font-display mt-8 text-2xl">Cardio da semana</h2>
    <p className="mt-2 text-sm text-muted-foreground">Últimos 7 dias</p>
    <div className="mt-3 flex justify-between rounded-lg border border-border/60 bg-card p-4 shadow-sm"><span className="font-semibold">{cardio.minutes} min{cardio.distanceKm ? ` · ${cardio.distanceKm.toLocaleString("pt-BR")} km` : ""}</span><span className="text-muted-foreground">{cardio.sessions} {cardio.sessions === 1 ? "sessão" : "sessões"}</span></div>
  </section>;
}
