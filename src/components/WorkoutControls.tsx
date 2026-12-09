import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2, Pause, ChevronDown, Check, Link2, Unlink, TrendingUp, X } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ExerciseDemoButton } from "@/components/ExerciseDemo";
import { recoverIosInputZoomOnFocus, resetIosInputZoom } from "@/lib/ios-input-zoom";
import { MUSCLE_GROUPS, normalizeMuscleGroup, formatDuration, elapsedWorkoutSeconds, prescription, repetitionTargets, isWholeSetValue, isLoadValue, newSetLog, exerciseProgress, type Exercise, type ExerciseLog, type LibraryExercise, type Session } from "@/lib/workout";

export function ExerciseCard({ex, index, edit, started, log, last, pr, onLog, onChange, onRemove, onMove, library = [], defaultOpen = true, slotLabel, bisetRole = null, partnerName, canLinkNext = false, onToggleBiset, history = []}: {
  pr?: {kg: number; reps: number} | undefined; defaultOpen?: boolean; library?: LibraryExercise[]; ex: Exercise; index: number; edit: boolean; started: boolean; log: ExerciseLog; last: ExerciseLog | undefined;
  onLog: (l: ExerciseLog) => void; onChange: (p: Partial<Exercise>) => void; onRemove: () => void; onMove: (d: -1 | 1) => void;
  slotLabel?: string; bisetRole?: "first" | "second" | null; partnerName?: string | undefined; canLinkNext?: boolean; onToggleBiset?: () => void;
  history?: Session[];
}) {
  const targets = repetitionTargets(ex);
  const [setCount,setSetCount] = useState(String(ex.sets));
  const [open,setOpen] = useState(defaultOpen);
  const [prInfo,setPrInfo] = useState(false);
  const [bulk,setBulk] = useState("");
  const [chartOpen, setChartOpen] = useState(false);
  useEffect(() => {setSetCount(String(ex.sets));},[ex.sets]);
  useEffect(() => { if (!open) setChartOpen(false); }, [open]);
  const group = normalizeMuscleGroup(ex.group);
  const alt = ex.alternative?.name.trim() ? ex.alternative : undefined;
  const usingAlt = Boolean(alt && log.useAlternative);
  const demoName = log.substitute?.name.trim() || (usingAlt && alt ? alt.name : ex.name);
  const progressName = demoName || ex.name;
  const loadProgress = useMemo(
    () => exerciseProgress(history, progressName).map(p => ({ ...p, label: new Date(p.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) })),
    [history, progressName],
  );
  const done = log.sets.filter(x => x.load || x.reps).length;
  const label = slotLabel ?? String(index + 1).padStart(2, "0");
  const bisetCardClass = bisetRole === "first" ? "border-l-4 border-l-accent rounded-b-lg" : bisetRole === "second" ? "border-l-4 border-l-accent rounded-t-lg" : "";
  if (edit) return <article className={`exercise-card max-w-full min-w-0 overflow-x-hidden rounded-2xl border border-border/60 bg-exercise-surface p-4 shadow-sm ${bisetCardClass}`}>
    <div className="flex items-center gap-2"><Button variant="workout" size="content" type="button" aria-expanded={open} aria-label={`${open ? "Recolher" : "Expandir"} edição do exercício ${index+1}`} onClick={() => setOpen(o => !o)} className="flex min-w-0 flex-1 items-center gap-3 whitespace-normal rounded-none text-left"><span className="font-display shrink-0 text-xl text-accent">{label}</span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate font-semibold">{ex.name || "Sem nome"}</span>{bisetRole && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">Bi-set</span>}</span><span className="block text-xs text-muted-foreground">{ex.sets} séries • {targets.join(" / ")} reps</span></span><ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}/></Button>{!open && <><Button variant="ghost" size="icon" aria-label="Mover exercício para cima" title="Mover para cima" onClick={() => onMove(-1)}><ArrowUp size={16}/></Button><Button variant="ghost" size="icon" aria-label="Mover exercício para baixo" title="Mover para baixo" onClick={() => onMove(1)}><ArrowDown size={16}/></Button></>}</div>
    {open && <><div className="mt-3 grid grid-cols-2 gap-3">
      <label className="col-span-2 text-xs text-muted-foreground">Exercício<input aria-label={`Nome do exercício ${index + 1}`} className="field mt-1 h-12 w-full" list="exercise-library-options" placeholder="Digite ou selecione da biblioteca" value={ex.name} onChange={e => {const name=e.target.value;const found=library.find(item => item.name.trim().toLowerCase()===name.trim().toLowerCase());onChange(found?.muscle_group ? {name,group:found.muscle_group} : {name});}}/></label>
      <label className="text-xs text-muted-foreground">Grupo muscular<select aria-label={`Grupo muscular exercício ${index + 1}`} className="field mt-1 h-12 w-full" value={group} onChange={e => onChange({group: e.target.value})}>{!MUSCLE_GROUPS.some(value => value===group) && <option value={group}>{group || "Selecionar"}</option>}{MUSCLE_GROUPS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Séries<input type="text" inputMode="numeric" aria-label={`Séries exercício ${index + 1}`} className="field mt-1 h-12 w-full" value={setCount} onBlur={() => setSetCount(String(ex.sets))} onChange={e => {const value=e.target.value;if(!/^\d*$/.test(value))return;setSetCount(value);const count=Number(value);if(value && count>=1 && count<=10)onChange({sets:count});}}/></label>
      <div className="col-span-2 flex items-end gap-2"><label className="min-w-0 flex-1 text-xs text-muted-foreground">Mesma repetição em todas as séries<input aria-label={`Repetição em massa exercício ${index + 1}`} className="field mt-1 h-11 w-full" placeholder="Ex.: 10-12" value={bulk} onChange={e => setBulk(e.target.value)}/></label><Button type="button" variant="secondary" className="h-11" disabled={!bulk.trim()} onClick={() => {onChange({targets: targets.map(() => bulk.trim())});setBulk("");}}>Aplicar em todas</Button></div>
      {targets.map((t, i) => <label key={i} className="text-xs text-muted-foreground">Repetições · Série {i + 1}<input aria-label={`Meta série ${i + 1} exercício ${index + 1}`} className="field mt-1 h-12 w-full" placeholder="5-9" value={t} onChange={e => onChange({targets: targets.map((v,j) => j === i ? e.target.value : v)})}/></label>)}
      <label className="col-span-2 text-xs text-muted-foreground">2ª opção (opcional)<input aria-label={`2ª opção exercício ${index + 1}`} className="field mt-1 h-12 w-full" list="exercise-library-options" placeholder="Exercício alternativo" value={ex.alternative?.name ?? ""} onChange={e => {const name=e.target.value;const found=library.find(item => item.name.trim().toLowerCase()===name.trim().toLowerCase());onChange({alternative: name ? {name, group: found?.muscle_group || ex.alternative?.group || group} : undefined});}}/></label>
      {ex.alternative && <label className="col-span-2 text-xs text-muted-foreground">Grupo muscular da 2ª opção<select aria-label={`Grupo muscular 2ª opção ${index + 1}`} className="field mt-1 h-12 w-full" value={normalizeMuscleGroup(ex.alternative.group)} onChange={e => onChange({alternative: {name: ex.alternative?.name ?? "", group: e.target.value}})}>{MUSCLE_GROUPS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
      <label className="col-span-2 text-xs text-muted-foreground">Orientação técnica<textarea className="field mt-1 min-h-20 w-full" value={ex.note} onChange={e => onChange({note: e.target.value})}/></label>
      <label className="col-span-2 text-xs text-muted-foreground">Orientação de carga<input className="field mt-1 h-12 w-full" placeholder="Manter 50 kg" value={ex.guidance ?? ""} onChange={e => onChange({guidance: e.target.value})}/></label>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2"><Button variant="secondary" size="icon" aria-label="Mover exercício para cima" title="Mover para cima" onClick={() => onMove(-1)}><ArrowUp/></Button><Button variant="secondary" size="icon" aria-label="Mover exercício para baixo" title="Mover para baixo" onClick={() => onMove(1)}><ArrowDown/></Button>{onToggleBiset && (bisetRole ? <Button type="button" variant="secondary" className="h-10 gap-1.5 text-xs" onClick={onToggleBiset}><Unlink size={14}/>Desvincular bi-set</Button> : canLinkNext ? <Button type="button" variant="secondary" className="h-10 gap-1.5 text-xs" onClick={onToggleBiset}><Link2 size={14}/>Bi-set com próximo</Button> : null)}<Button variant="ghost" size="icon" className="ml-auto text-accent" aria-label="Remover exercício" title="Remover exercício" onClick={onRemove}><Trash2/></Button></div></>}
  </article>;
  return <article className={`exercise-card relative max-w-full min-w-0 overflow-x-hidden rounded-2xl border border-border/60 bg-exercise-surface p-4 shadow-sm ${bisetCardClass}`}>
    <div className="flex min-w-0 max-w-full items-start gap-1">
      <Button variant="workout" size="content" type="button" aria-expanded={open} aria-label={`${open ? "Fechar" : "Abrir"} exercício ${index+1}`} onClick={() => setOpen(o => !o)} className="flex min-w-0 flex-1 items-start gap-3 whitespace-normal rounded-none text-left"><span className="font-display shrink-0 text-2xl text-accent">{label}</span><div className="min-w-0 flex-1"><h3 className="font-display text-lg font-semibold leading-tight">{usingAlt && alt ? alt.name : ex.name}</h3><div className="mt-1 flex flex-wrap items-center gap-2"><span className="text-xs uppercase text-muted-foreground">{usingAlt && alt ? `${normalizeMuscleGroup(alt.group)} · 2ª opção de ${ex.name}` : ex.group}</span>{bisetRole && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">Bi-set</span>}</div>{!open && <p className="mt-1 text-sm font-semibold text-foreground">{prescription(ex)}</p>}</div>{done>0 && <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${done===log.sets.length ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`}>{done===log.sets.length ? <Check className="inline size-3"/> : null} {done}/{log.sets.length}</span>}<ChevronDown className={`mt-1 size-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}/></Button>
      {open && <Button type="button" variant="ghost" size="icon" className="mt-0.5 shrink-0 text-accent" aria-label={chartOpen ? "Fechar gráfico de carga" : "Ver evolução da carga"} aria-expanded={chartOpen} onClick={() => setChartOpen(v => !v)}><span aria-hidden className="text-base leading-none">📈</span><span className="sr-only"><TrendingUp className="size-4" /></span></Button>}
    </div>
    {pr && <div className="mt-2 pl-11 text-[11px] text-muted-foreground/70"><span className="inline-flex items-center gap-1">PR: {String(pr.kg).replace(".", ",")} kg para {pr.reps} reps<Button variant="workout" size="content" type="button" aria-label="O que é PR" aria-expanded={prInfo} onClick={() => setPrInfo(v => !v)} className="inline-flex size-4 items-center justify-center rounded-full border border-muted-foreground/40 font-serif text-[9px] italic leading-none">i</Button></span>{prInfo && <p role="status" className="mt-1 rounded-md border border-border/60 bg-card px-2 py-1 text-[11px] text-muted-foreground shadow-sm">Seu peso máximo histórico já realizado neste exercício.</p>}</div>}
    {open && <>
    {chartOpen && <div className="mt-3 rounded-xl border border-border/60 bg-card p-3 shadow-sm" data-tour="exercise-load-chart">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-display text-sm font-semibold text-foreground">Evolução da carga · {progressName}</p>
        <Button type="button" variant="ghost" size="icon" aria-label="Fechar gráfico" onClick={() => setChartOpen(false)}><X className="size-4" /></Button>
      </div>
      {loadProgress.length === 0 ? <p className="text-sm text-muted-foreground">Ainda sem registros deste exercício.</p> : <div className="h-48 min-w-0 max-w-full overflow-x-hidden"><ResponsiveContainer width="100%" height="100%"><LineChart data={loadProgress} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}/><YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} unit=" kg"/><Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }} formatter={(value) => [`${value} kg`, "Carga"]}/><Line type="monotone" dataKey="kg" name="Carga (kg)" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }}/></LineChart></ResponsiveContainer></div>}
    </div>}
    {bisetRole === "first" && <p className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-xs font-medium text-foreground">Bi-set: faça sem pausa e siga direto para <span className="font-semibold">{partnerName || "o próximo exercício"}</span>.</p>}
    {bisetRole === "second" && <p className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-xs font-medium text-foreground">Bi-set com <span className="font-semibold">{partnerName || "o exercício anterior"}</span>: inicie o descanso somente após concluir esta série.</p>}
    <p className="mt-4 inline-flex rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-foreground">{prescription(ex)}</p>
    {ex.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{ex.note}</p>}
    <ExerciseDemoButton exerciseName={demoName} />
    {started && alt && <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-foreground"><input type="checkbox" aria-label={`Fazer 2ª opção exercício ${index+1}`} checked={usingAlt} onChange={e => {const {useAlternative:_u,...rest}=log;onLog(e.target.checked ? {...rest,useAlternative:true,sets:log.sets.map(() => newSetLog())} : {...rest,sets:log.sets.map(() => newSetLog())});}}/>Fazer 2ª opção ({alt.name})</label>}
    {started && !usingAlt && <div className="mt-3"><label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" aria-label={`Substituição momentânea exercício ${index+1}`} checked={Boolean(log.substitute)} onChange={e => {if(e.target.checked)onLog({...log,substitute:{name:"",group}});else {const {substitute:_s,...rest}=log;onLog(rest);}}}/>Outro exercício (descreva)</label>
      {log.substitute && <div className="mt-2 space-y-1"><input aria-label={`Exercício substituto ${index+1}`} className="field h-11 w-full" autoComplete="off" placeholder="Outro exercício (descreva)" maxLength={200} value={log.substitute.name} onChange={e => onLog({...log,substitute:{group:log.substitute?.group ?? group,name:e.target.value}})}/><p className="text-[11px] text-muted-foreground">Vale só para hoje. A ficha do treinador não muda.</p></div>}</div>}
    {ex.guidance && <p className="mt-3 border-y border-border py-3 text-xs font-semibold leading-relaxed text-foreground">→ {ex.guidance}</p>}
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{log.sets.map((s,k) => <div key={k} className={`min-w-0 rounded-2xl border bg-set-surface p-3 ${s.load ? "border-accent/50" : "border-border/60"}`}>
      <p className="mb-3 truncate whitespace-nowrap text-xs text-muted-foreground"><span className="font-semibold text-foreground">Série {k+1}</span> · {targets[k]} reps</p>
      <label className="set-pill"><input aria-label={`Carga exercício ${index+1} série ${k+1}`} disabled={!started} inputMode="decimal" placeholder="0" value={s.load} onChange={e => {if(isLoadValue(e.target.value))onLog({...log,sets: log.sets.map((x,j) => j===k ? {...x,load: e.target.value} : x)});}}/><span className="shrink-0 text-xs text-muted-foreground">kg</span></label>
      {last?.sets[k]?.load ? <p className="text-[10px] text-muted-foreground">última vez{last.originalName ? ` (${last.name})` : ""}: {last.sets[k].load} kg</p> : null}
      <label className="set-pill mt-2"><input aria-label={`Repetições exercício ${index+1} série ${k+1}`} disabled={!started} inputMode="numeric" placeholder="0" value={s.reps} onChange={e => {if(isWholeSetValue(e.target.value))onLog({...log,sets: log.sets.map((x,j) => j===k ? {...x,reps: e.target.value} : x)});}}/><span className="shrink-0 text-xs text-muted-foreground">reps</span></label>
      {last?.sets[k]?.reps ? <p className="text-[10px] text-muted-foreground">última vez{last.originalName ? ` (${last.name})` : ""}: {last.sets[k].reps} reps</p> : null}
      <input aria-label={`Observação exercício ${index+1} série ${k+1}`} disabled={!started} className="mt-2 h-9 w-full border-t border-border pt-1 text-base disabled:opacity-50" placeholder="Observações" value={s.note ?? ""} onChange={e => onLog({...log,sets: log.sets.map((x,j) => j===k ? {...x,note: e.target.value} : x)})} onFocus={recoverIosInputZoomOnFocus} onBlur={resetIosInputZoom}/>
    </div>)}</div>
    </>}
  </article>;
}

export function WorkoutTimer({startedAt}: {startedAt:string}) {
  const [now,setNow]=useState(() => new Date().toISOString());
  useEffect(() => {const timer=setInterval(() => setNow(new Date().toISOString()),1000);return () => clearInterval(timer);},[]);
  const seconds=elapsedWorkoutSeconds(startedAt,now);
  return <div className="mt-4 flex items-center justify-between border-y border-border py-3"><span className="text-sm text-muted-foreground">Tempo de treino</span><output aria-label="Tempo de treino" className="font-display text-2xl tabular-nums">{formatDuration(seconds)}</output></div>;
}

let sharedAudioCtx: AudioContext | undefined;
const REST_KEY = "rest-timer";
let scheduled: OscillatorNode[] = [];

function audioContext() {
  try {
    const nav = navigator as Navigator & {audioSession?: {type: string}};
    // "ambient" mistura com Spotify/YouTube Music em vez de pausá-los
    if (nav.audioSession) nav.audioSession.type = "ambient";
    const Ctx = window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctx) return undefined;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") sharedAudioCtx = new Ctx();
    if (sharedAudioCtx.state !== "running") void sharedAudioCtx.resume().catch(() => {});
    return sharedAudioCtx;
  } catch { return undefined; }
}

export function unlockRestAudio() {
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  } catch { /* áudio indisponível */ }
}

function beep(frequency: number, startDelay: number, duration: number): OscillatorNode | undefined {
  try {
    const ctx = audioContext();
    if (!ctx) return undefined;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + startDelay;
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.175, t + 0.03);
    gain.gain.setValueAtTime(0.175, t + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 0;
    comp.ratio.value = 12;
    comp.attack.value = 0.001;
    comp.release.value = 0.1;
    const boost = ctx.createGain();
    boost.gain.value = 0.3;
    osc.connect(gain).connect(comp).connect(boost).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
    return osc;
  } catch { return undefined; }
}

function alertBeeps(delay: number) {
  return [beep(660, delay, 0.22), beep(660, delay + 0.3, 0.22), beep(880, delay + 0.6, 0.6)].filter((o): o is OscillatorNode => Boolean(o));
}

function cancelScheduled() {
  for (const o of scheduled) { try { o.stop(); } catch { /* já parado */ } }
  scheduled = [];
}

export function restFinishedAlert() {
  alertBeeps(0);
  navigator.vibrate?.([200, 100, 200]);
}

export function RestTimer({ embedded = false }: { embedded?: boolean }) {
  const [endsAt,setEndsAt] = useState(0);
  const [now,setNow] = useState(() => Date.now());
  const [preset,setPreset] = useState(90);
  const left = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(REST_KEY) ?? "null") as {endsAt:number;preset:number} | null;
      if (saved?.endsAt) {setPreset(saved.preset);setNow(Date.now());setEndsAt(saved.endsAt);}
    } catch { /* ignora */ }
  },[]);
  useEffect(() => {
    try { if (endsAt) localStorage.setItem(REST_KEY, JSON.stringify({endsAt,preset})); else localStorage.removeItem(REST_KEY); } catch { /* ignora */ }
  },[endsAt,preset]);
  useEffect(() => {
    if(!endsAt) return;
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {clearInterval(t);document.removeEventListener("visibilitychange", tick);window.removeEventListener("focus", tick);};
  },[endsAt]);
  useEffect(() => {
    if(!endsAt) return;
    let sentinel: {release: () => Promise<void>} | undefined;
    let cancelled = false;
    const acquire = () => {
      const nav = navigator as Navigator & {wakeLock?: {request: (type: "screen") => Promise<{release: () => Promise<void>}>}};
      nav.wakeLock?.request("screen").then(lock => {if(cancelled) void lock.release(); else sentinel = lock;}).catch(() => {});
    };
    acquire();
    const reacquire = () => {if(document.visibilityState === "visible") acquire();};
    document.addEventListener("visibilitychange", reacquire);
    return () => {cancelled = true;document.removeEventListener("visibilitychange", reacquire);void sentinel?.release().catch(() => {});};
  },[endsAt]);
  useEffect(() => {
    if(!endsAt || left>0) return;
    // Se os bips agendados já tocaram no horário, apenas vibra; senão (ex.: app reaberto) toca agora.
    const missed = Date.now() - endsAt > 2000 || !scheduled.length;
    scheduled = [];
    if (missed && Date.now() - endsAt < 60000) alertBeeps(0);
    navigator.vibrate?.([200, 100, 200]);
    setEndsAt(0);
  },[endsAt,left]);
  const start = (s:number) => {
    cancelScheduled();
    unlockRestAudio(); // destrava o áudio no toque; os bips tocam só ao zerar, sem segurar o canal de áudio durante a contagem
    setPreset(s);setNow(Date.now());setEndsAt(Date.now()+s*1000);
  };
  const pause = () => {cancelScheduled();setEndsAt(0);};
  const restInset = embedded ? "workout-embed-gutter" : "mx-auto max-w-3xl px-4";
  return <div className={`fixed bottom-0 border-t-2 border-accent bg-primary text-primary-foreground ${embedded ? "workout-embed-rest" : "inset-x-0 max-w-full overflow-x-hidden"}`}><div className={`grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-2 py-3 ${restInset}`}><div className="min-w-0"><p className="text-xs">Descanso</p><p className="font-display text-2xl tabular-nums">{left ? `${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}` : "Pausa"}</p></div><div className="flex min-w-0 flex-wrap justify-end gap-1">{[60,90,120,180].map(s => <Button variant="workout" size="content" key={s} onClick={() => start(s)} className={`h-11 min-w-10 rounded-md px-2 text-xs ${preset===s && left ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`}>{s<120 ? `${s}s` : `${s/60}min`}</Button>)}{left>0 && <Button variant="workout" size="content" aria-label="Pausar descanso" title="Pausar descanso" onClick={pause} className="h-11 w-9"><Pause/></Button>}</div></div></div>;
}
