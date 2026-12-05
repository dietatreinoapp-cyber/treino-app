export type Exercise = { id: string; name: string; group: string; sets: number; reps: number; rir: string; note: string; targets?: string[]; guidance?: string; alternative?: { name: string; group: string } | undefined; biset?: string | undefined };
export type Day = { id: string; weekday: string; title: string; focus: string; exercises: Exercise[]; cardioOnly?: boolean; cardioGuidance?: string; label?: string; subtitle?: string };
export type SetLog = { load: string; reps: string; note?: string };
export function newSetLog(): SetLog { return { load: "", reps: "" }; }
/** Set load/reps accept only whole numbers >= 1 (empty while typing or skipped). */
export function isWholeSetValue(value: string): boolean { return /^([1-9]\d{0,3})?$/.test(value); }
export type ExerciseLog = { exerciseId: string; name: string; group: string; sets: SetLog[]; rir: string; note: string; substitute?: { name: string; group: string }; originalName?: string; useAlternative?: boolean; alternative?: boolean };
export type CardioInterval = { minutes: number; speed: string };
export type CardioPart = { type: string; minutes: number; distanceKm?: number };
export type Cardio = { type: string; minutes: number; distanceKm?: number; note?: string; startedAt?: string | undefined; durationSeconds?: number; intervals?: CardioInterval[] | undefined; combined?: CardioPart[] | undefined; baseMinutes?: number; baseDistanceKm?: number };
/** New cardio records use manual minutes, ignoring legacy stopwatch state. */
/** Minutes of the main modality: sum of interval blocks when interval mode is on. */
export function cardioBaseMinutes(cardio: Cardio): number {
  return cardio.intervals ? cardio.intervals.reduce((t, b) => t + (Number(b.minutes) || 0), 0) : Number(cardio.minutes) || 0;
}
export function recordedCardio(cardio: Cardio): Cardio | undefined {
  const parts = (cardio.combined ?? []).filter(p => (Number(p.minutes) || 0) > 0 || (Number(p.distanceKm) || 0) > 0);
  const intervals = cardio.intervals?.filter(b => (Number(b.minutes) || 0) > 0);
  const baseMinutes = cardioBaseMinutes({ ...cardio, ...(cardio.intervals ? { intervals: intervals ?? [] } : {}) });
  const baseDistance = Number(cardio.distanceKm) || 0;
  const minutes = baseMinutes + parts.reduce((t, p) => t + (Number(p.minutes) || 0), 0);
  const distance = Math.round((baseDistance + parts.reduce((t, p) => t + (Number(p.distanceKm) || 0), 0)) * 100) / 100;
  const extras = { ...(intervals?.length ? { intervals } : {}), ...(parts.length ? { combined: parts.map(p => ({ type: p.type.trim() || "Cardio", minutes: Number(p.minutes) || 0, ...(Number(p.distanceKm) > 0 ? { distanceKm: Number(p.distanceKm) } : {}) })) } : {}) };
  const hasExtras = Object.keys(extras).length > 0;
  const result = recordedSimple({ ...cardio, minutes, distanceKm: distance });
  return result && hasExtras ? { ...result, ...extras, baseMinutes, ...(baseDistance > 0 ? { baseDistanceKm: baseDistance } : {}) } : result;
}
function recordedSimple(cardio: Cardio): Cardio | undefined {
  const minutes = Number(cardio.minutes);
  const distance = Number(cardio.distanceKm);
  const validMinutes = Number.isFinite(minutes) && minutes > 0;
  const validDistance = Number.isFinite(distance) && distance > 0;
  if (!validMinutes && !validDistance) return undefined;
  const note = cardio.note?.trim();
  return { type: cardio.type.trim() || "Cardio", minutes: validMinutes ? minutes : 0, ...(validDistance ? { distanceKm: distance } : {}), ...(note ? { note } : {}) };
}
/** Fixed account-less owner for trainer workout templates ("Banco de dados de treinos"). */
export const TEMPLATE_BANK_ID = "00000000-0000-4000-8000-0000000000b1";
export const TEMPLATE_BANK_NAME = "Banco de dados de treinos";
export type Session = { id: string; dayId: string; date: string; logs: ExerciseLog[]; sheetId?: string; sheetName?: string; startedAt?: string; durationSeconds?: number; cardio?: Cardio; note?: string };

/** Cardio minutes and sessions recorded in the 7 days ending at `now`. */
export function weeklyCardio(history: Session[], now = new Date()) {
  const from = now.getTime() - 7 * 86400000;
  const recent = history.filter(s => s.cardio && (s.cardio.minutes > 0 || (s.cardio.distanceKm ?? 0) > 0) && Date.parse(s.date) > from && Date.parse(s.date) <= now.getTime());
  return { minutes: recent.reduce((t, s) => t + (s.cardio?.minutes ?? 0), 0), distanceKm: Math.round(recent.reduce((t, s) => t + (s.cardio?.distanceKm ?? 0), 0) * 100) / 100, sessions: recent.length };
}
export type WorkoutDraft = ExerciseLog[] | { logs: ExerciseLog[]; startedAt: string; cardio?: Cardio; note?: string };
export function draftNote(draft: WorkoutDraft | undefined): string { return Array.isArray(draft) ? "" : draft?.note ?? ""; }
/** Valid YYYY-MM-DD from URL `date`, or null when missing/invalid. */
export function parseWorkoutDateParam(search: string): string | null {
  const raw = new URLSearchParams(search).get("date");
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    if (y && m && d) {
      const parsed = new Date(y, m - 1, d);
      if (parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d) return raw;
    }
  }
  return null;
}

export function workoutDateFromSearch(search: string): string {
  return parseWorkoutDateParam(search) ?? localDateKey(new Date());
}

type SheetDayPick = { id: string; active?: boolean; plan: Day[] };

/** Sheet and workout day to show for a calendar date (history on that day, else rotation). */
export function sheetAndDayForDate(sheets: SheetDayPick[], history: Session[], dateKey: string): { sheetId: string; dayId: string } | null {
  if (!sheets.length) return null;
  const onDate = [...history].filter(s => localDateKey(s.date) === dateKey).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (onDate?.dayId) {
    const sheet =
      sheets.find(s => s.id === onDate.sheetId)
      ?? sheets.find(s => s.active)
      ?? sheets[0];
    if (sheet?.plan.some(d => d.id === onDate.dayId)) return { sheetId: sheet.id, dayId: onDate.dayId };
  }
  const sheet = sheets.find(s => s.active) ?? sheets[0];
  if (!sheet) return null;
  const priorHistory = history.filter(s => {
    const sid = s.sheetId ?? sheet.id;
    return sid === sheet.id && localDateKey(s.date) < dateKey && sheet.plan.some(d => d.id === s.dayId);
  });
  const dayId = nextWorkoutDay(sheet.plan, priorHistory, sheet.id) ?? sheet.plan[0]?.id;
  return dayId ? { sheetId: sheet.id, dayId } : null;
}

/** Day after the most recent session of this sheet (wraps around); first day when none. */
export function nextWorkoutDay(plan: Day[], history: Session[], sheetId: string): string | undefined {
  const last = [...history].filter(s => s.sheetId === sheetId && plan.some(d => d.id === s.dayId)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return plan[0]?.id;
  const index = plan.findIndex(d => d.id === last.dayId);
  return plan[(index + 1) % plan.length]?.id;
}
/** A sheet is expired once its end date (YYYY-MM-DD) is before today. */
export function sheetExpired(endsOn: string | null | undefined, today = localDateKey(new Date())): boolean { return Boolean(endsOn) && (endsOn as string) < today; }

export const MUSCLE_GROUPS = ["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Quadríceps", "Posteriores", "Glúteos", "Panturrilha", "Abdômen"] as const;
const muscleKey = (value: string) => value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
export function normalizeMuscleGroup(value: string): string {
  const key = muscleKey(value);
  const aliases: Record<string, string> = {gluteo:"Glúteos", panturrilhas:"Panturrilha", abdominal:"Abdômen", abdominais:"Abdômen", abdomen:"Abdômen", "posterior de coxa":"Posteriores", "posteriores de coxa":"Posteriores"};
  return MUSCLE_GROUPS.find(group => muscleKey(group) === key) ?? aliases[key] ?? key.replace(/^./, letter => letter.toLocaleUpperCase("pt-BR"));
}
export function draftLogs(draft: WorkoutDraft | undefined): ExerciseLog[] | undefined { return Array.isArray(draft) ? draft : draft?.logs; }
export function draftStartedAt(draft: WorkoutDraft | undefined): string | undefined { return Array.isArray(draft) ? undefined : draft?.startedAt; }
export function draftCardio(draft: WorkoutDraft | undefined): Cardio | undefined { return Array.isArray(draft) ? undefined : draft?.cardio; }
export const MAX_WORKOUT_SECONDS = 3600;
export function elapsedWorkoutSeconds(startedAt: string, now: string): number {
  const seconds = Math.floor((Date.parse(now) - Date.parse(startedAt)) / 1000);
  return Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
}
export function workoutDuration(startedAt: string, finishedAt: string): number {
  return Math.min(MAX_WORKOUT_SECONDS, elapsedWorkoutSeconds(startedAt, finishedAt));
}
export function formatDuration(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(value / 3600)).padStart(2,"0")}:${String(Math.floor(value / 60) % 60).padStart(2,"0")}:${String(value % 60).padStart(2,"0")}`;
}

let n = 0;
const id = () => `${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newId = id;

const ex = (name: string, group: string, reps: number, note: string, sets = 3): Exercise => ({ id: id(), name, group, sets, reps, rir: "RIR 1-2", note });

export const defaultPlan = (): Day[] => [
  { id: "A", weekday: "Segunda", title: "Treino A", focus: "Empurrar · Peito e Ombros", exercises: [
    ex("Supino reto", "Peito", 10, "Cadência controlada na descida"),
    ex("Supino inclinado", "Peito", 10, "Banco em 30-45°"),
    ex("Desenvolvimento para ombros", "Ombros", 10, "Proteger articulação dos ombros"),
    ex("Abdominal rolinho", "Abdômen", 12, "Foco na estabilização do core"),
  ]},
  { id: "B", weekday: "Terça", title: "Treino B", focus: "Puxar · Costas", exercises: [
    ex("Remada curvada", "Costas", 10, "Manter coluna neutra e firme"),
    ex("Puxada frontal", "Costas", 10, "Puxada até a altura do peito"),
    ex("Abdominal declinado", "Abdômen", 15, "Movimento controlado sem impulso"),
  ]},
  { id: "C", weekday: "Quarta", title: "Treino C", focus: "Pernas · Livre e Multiarticular", exercises: [
    ex("Agachamento livre", "Quadríceps", 10, "Amplitude confortável, sem dor nos joelhos"),
    ex("Leg press 45°", "Quadríceps", 10, "Empurrar com pés bem apoiados"),
    ex("Stiff", "Posteriores", 10, "Coluna preservada, foco no quadril"),
    ex("Abdominal infra", "Abdômen", 12, "Elevação de pernas/quadril"),
  ]},
  { id: "D", weekday: "Quinta", title: "Treino D", focus: "Superior · Peito, Costas e Ombros", exercises: [
    ex("Supino inclinado", "Peito", 10, "Estímulo complementar de peito"),
    ex("Puxada frontal", "Costas", 10, "Trabalho de dorsais sem carga lombar"),
    ex("Desenvolvimento para ombros", "Ombros", 10, "Movimento ritmado e estável"),
  ]},
  { id: "E", weekday: "Sexta", title: "Treino E", focus: "Inferior · Máquinas e Segurança Articular", exercises: [
    ex("Hack squat", "Quadríceps", 10, "Suporte total nas costas para a coluna"),
    ex("Leg press 45°", "Quadríceps", 10, "Foco em quadríceps com segurança"),
    ex("Stiff", "Posteriores", 10, "Alongamento controlado de posteriores"),
    ex("Abdominal rolinho", "Abdômen", 12, "Fortalecimento do core"),
  ]},
];

export const VOLUME_TARGET = 10;

export function repetitionTargets(exercise: Exercise): string[] {
  return Array.from({ length: exercise.sets }, (_, i) => exercise.targets?.[i] ?? String(exercise.reps));
}

export function prescription(exercise: Exercise): string {
  const groups: { target: string; count: number }[] = [];
  for (const target of repetitionTargets(exercise)) {
    const previous = groups.at(-1);
    if (previous?.target === target) previous.count++;
    else groups.push({ target, count: 1 });
  }
  return groups.map(({ count, target }) => `${count}x${target}`).join(" + ");
}

export function canEditStructure(role: string | undefined): boolean { return role === "admin"; }

export function canRecordWorkout(own: boolean, accessActive: boolean, sheetActive: boolean): boolean {
  return own && accessActive && sheetActive;
}

export function appendWorkoutDay(plan: Day[]): Day[] {
  let index = 0;
  const labelAt = (value: number) => value < 26 ? String.fromCharCode(65 + value) : `T${value + 1}`;
  while (plan.some(day => day.id === labelAt(index))) index++;
  const label = labelAt(index);
  return [...plan, {id: label, weekday: "Livre", title: `Treino ${label}`, focus: "Novo treino", exercises: []}];
}

/** Copy a day (exercises with fresh IDs) as a new day at the end with the next free letter. */
export function duplicateWorkoutDay(plan: Day[], dayId: string): Day[] {
  const source = plan.find(d => d.id === dayId);
  if (!source) return plan;
  const added = appendWorkoutDay(plan).at(-1)!;
  const { label: _l, ...rest } = source;
  return [...plan, { ...rest, id: added.id, title: `Treino ${added.id}`, exercises: duplicatePlan([source])[0]?.exercises ?? [] }];
}

export function removeWorkoutDay(plan: Day[], dayId: string): Day[] {
  return plan.length > 1 ? plan.filter(day => day.id !== dayId) : plan;
}

const dayLabel = (value: number) => value < 26 ? String.fromCharCode(65 + value) : `T${value + 1}`;
/** Move a day up/down; content follows the new position and IDs are relabeled A, B, C… (only this sheet's plan is touched). */
export function moveWorkoutDay(plan: Day[], dayId: string, direction: -1 | 1): Day[] {
  const index = plan.findIndex(day => day.id === dayId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= plan.length) return plan;
  const next = [...plan];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next.map((day, i) => ({ ...day, id: dayLabel(i) }));
}

/** Copy only prescriptions, never a student's performance or session data. */
export function duplicatePlan(plan: Day[]): Day[] {
  return plan.map(day => {
    const bisetMap = new Map<string, string>();
    const mapped = day.exercises.map(exercise => {
      const biset = exercise.biset ? (bisetMap.get(exercise.biset) ?? (() => { const next = newId(); bisetMap.set(exercise.biset!, next); return next; })()) : undefined;
      return {
        ...exercise, id: newId(), ...(exercise.targets ? {targets: [...exercise.targets]} : {}), ...(biset ? {biset} : {}),
      };
    });
    return {...day, exercises: normalizeBisets(mapped)};
  });
}

/** Ensure biset IDs only remain on valid adjacent pairs (never lone or 3+ consecutive items). */
export function normalizeBisets(exercises: Exercise[]): Exercise[] {
  const out = exercises.map(e => { const { biset: _b, ...rest } = e; return rest as Exercise; });
  let i = 0;
  while (i < exercises.length) {
    const cur = exercises[i]?.biset?.trim();
    const next = exercises[i + 1]?.biset?.trim();
    if (cur && next && cur === next) {
      out[i] = { ...out[i]!, biset: cur };
      out[i + 1] = { ...out[i + 1]!, biset: cur };
      i += 2;
    } else {
      i += 1;
    }
  }
  return out;
}

/** Link or unlink exercises[index] and exercises[index + 1] as a bi-set pair. */
export function toggleBisetWithNext(exercises: Exercise[], index: number): Exercise[] {
  const a = exercises[index];
  const b = exercises[index + 1];
  if (!a || !b) return exercises;
  const linked = Boolean(a.biset && a.biset === b.biset);
  const next = exercises.map(e => ({ ...e }));
  if (linked) {
    delete next[index]!.biset;
    delete next[index + 1]!.biset;
  } else {
    const groupId = newId();
    next[index] = { ...next[index]!, biset: groupId };
    next[index + 1] = { ...next[index + 1]!, biset: groupId };
  }
  return normalizeBisets(next);
}

/** Display slot labels (01, 02A, 02B, 03...) and bi-set position for each exercise in a day. */
export function exerciseSlots(exercises: Exercise[]): { label: string; bisetRole: "first" | "second" | null }[] {
  const result: { label: string; bisetRole: "first" | "second" | null }[] = [];
  let num = 1;
  let i = 0;
  while (i < exercises.length) {
    const cur = exercises[i]?.biset?.trim();
    const next = exercises[i + 1]?.biset?.trim();
    const padded = String(num).padStart(2, "0");
    if (cur && next && cur === next) {
      result.push({ label: `${padded}A`, bisetRole: "first" });
      result.push({ label: `${padded}B`, bisetRole: "second" });
      i += 2;
    } else {
      result.push({ label: padded, bisetRole: null });
      i += 1;
    }
    num += 1;
  }
  return result;
}

export function localDateKey(date: string | Date): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function weeklyVolume(plan: Day[]) {
  const m = new Map<string, { sets: number; days: Set<string> }>();
  for (const d of plan) for (const e of d.exercises) {
    const group = normalizeMuscleGroup(e.group);
    const g = m.get(group) ?? { sets: 0, days: new Set() };
    g.sets += e.sets; g.days.add(d.id); m.set(group, g);
  }
  return [...m.entries()].map(([group, v]) => ({ group, sets: v.sets, freq: v.days.size }));
}

/** Latest performance for the exact normalized exercise name, never a sheet slot. */
export function lastLog(history: Session[], name: string): ExerciseLog | undefined {
  const key = exerciseKey(name);
  if (!key) return undefined;
  for (const s of [...history].sort((a, b) => b.date.localeCompare(a.date)))
    for (const l of s.logs ?? []) if (exerciseKey(l.name) === key && l.sets.some(x => x.load || Number(x.reps) > 0)) return l;
  return undefined;
}

/** Suggest progression: if every set hit target reps and RIR >= 2, add 2.5 kg to top load. */
export function suggestion(last: ExerciseLog | undefined, targetReps: number): string | null {
  if (!last) return null;
  const done = last.sets.filter((s) => s.load);
  if (!done.length) return null;
  const top = Math.max(...done.map((s) => parseLoad(s.load)));
  const allReps = done.every((s) => (parseInt(s.reps) || 0) >= targetReps);
  const rir = parseInt(last.rir);
  if (allReps && !isNaN(rir) && rir >= 2) return `Subir para ${top + 2.5} kg`;
  return `Manter ${top} kg`;
}

export function volumeLoad(logs: ExerciseLog[]) {
  return logs.reduce((t, l) => t + l.sets.reduce((a, s) => a + parseLoad(s.load) * (parseInt(s.reps) || 0), 0), 0);
}

export const guidelines = [
  ["Repetições de Reserva (RIR 1-2)", "Pare a série sentindo que ainda faria 1 ou 2 repetições com técnica perfeita. Não é preciso ir à falha para hipertrofiar."],
  ["Progressão de cargas", "Siga a orientação de carga do treinador e compare suas séries com o registro anterior, mantendo excelente domínio do movimento."],
  ["Intervalo de descanso", "1,5 a 3 minutos entre séries pesadas (agachamento, supino, leg press) para recuperação completa."],
  ["Lombar e joelhos", "Intercalar treino livre (quarta) com máquinas guiadas (sexta) garante 48h+ de recuperação estrutural."],
  ["Aquecimento específico", "1 a 2 séries com 50% da carga do dia antes do primeiro exercício pesado de cada grupo."],
];
export type LibraryExercise = { id?: string; name: string; muscle_group: string };
/** Exercises in a plan whose names are not yet in the library (case/space-insensitive, first occurrence wins). */
export function newLibraryExercises(plan: Day[], library: LibraryExercise[]): LibraryExercise[] {
  const key = (v: string) => v.trim().toLowerCase();
  const seen = new Set(library.map(e => key(e.name)));
  const out: LibraryExercise[] = [];
  for (const day of plan) for (const ex of day.exercises.flatMap(e => e.alternative?.name.trim() ? [e, e.alternative] : [e])) {
    const k = key(ex.name);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push({ name: ex.name.trim(), muscle_group: normalizeMuscleGroup(ex.group) });
  }
  return out;
}

/** True only for database-issued sheet IDs; temporary local IDs must be inserted, never updated. */
export function isPersistedSheetId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

const exerciseKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
/** Exercise names actually performed (any filled set) in the given muscle group, across all sheets. */
export function performedExercises(history: Session[], group: string): string[] {
  const names = new Map<string, string>();
  for (const s of [...history].sort((a, b) => b.date.localeCompare(a.date)))
    for (const l of s.logs ?? [])
      if (normalizeMuscleGroup(l.group) === group && l.sets.some(x => parseLoad(x.load) > 0 || Number(x.reps) > 0) && !names.has(exerciseKey(l.name))) names.set(exerciseKey(l.name), l.name.trim().replace(/\s+/g, " "));
  return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
/** One point per session: heaviest set's load and the most reps done in that session, oldest first. */
export function exerciseProgress(history: Session[], name: string): { date: string; kg: number; reps: number }[] {
  const key = exerciseKey(name);
  return [...history].sort((a, b) => a.date.localeCompare(b.date)).flatMap(s => {
    const sets = (s.logs ?? []).filter(l => exerciseKey(l.name) === key).flatMap(l => l.sets);
    const kg = Math.max(0, ...sets.map(x => parseLoad(x.load)));
    const reps = Math.max(0, ...sets.map(x => Number(x.reps) || 0));
    return kg || reps ? [{ date: s.date, kg, reps }] : [];
  });
}

/** Heaviest load ever lifted for an exercise (any sheet), with the most reps done at that load. */
export function personalRecord(history: Session[], name: string): { kg: number; reps: number } | undefined {
  const key = exerciseKey(name);
  let best: { kg: number; reps: number } | undefined;
  for (const s of history) for (const l of s.logs ?? []) if (exerciseKey(l.name) === key) for (const x of l.sets) {
    const kg = parseLoad(x.load), reps = Number(x.reps) || 0;
    if (kg > 0 && (!best || kg > best.kg || (kg === best.kg && reps > best.reps))) best = { kg, reps };
  }
  return best;
}

/** Load (kg) accepts decimals with comma or dot, e.g. 12,5 or 22.5. */
export function isLoadValue(value: string): boolean { return /^(\d{1,4}([.,]\d{0,2})?)?$/.test(value); }
export function parseLoad(value: string | undefined): number { return parseFloat((value ?? "").replace(",", ".")) || 0; }

/** Apply a momentary substitution to a log: the session records the substitute, the sheet stays untouched. */
export function applySubstitution(log: ExerciseLog, exercise?: Exercise): ExerciseLog {
  const alt = exercise?.alternative;
  if (log.useAlternative && alt?.name.trim()) { const { substitute: _s, useAlternative: _u, ...rest } = log; return { ...rest, name: alt.name.trim(), group: normalizeMuscleGroup(alt.group || log.group), originalName: log.name, alternative: true }; }
  if (log.useAlternative) { const { useAlternative: _u, ...rest } = log; log = rest; }
  const sub = log.substitute;
  if (!sub?.name.trim()) { const { substitute: _s, ...rest } = log; return rest; }
  const { substitute: _s, ...rest } = log;
  return { ...rest, name: sub.name.trim(), group: normalizeMuscleGroup(sub.group), originalName: log.name };
}

/** Session date for a chosen calendar day (YYYY-MM-DD): today keeps the real time, other days use noon. */
export function sessionDate(day: string, now = new Date()): string {
  if (!day || day === localDateKey(now)) return now.toISOString();
  return new Date(`${day}T12:00:00`).toISOString();
}

/** Sessions this week (Mon–Sun) and month, and whether the pace meets the planned weekly days. */
export function trainingFrequency(history: Session[], plannedPerWeek: number, now = new Date()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const days = (from: Date) => new Set(history.filter(s => { const t = Date.parse(s.date); return t >= from.getTime() && t <= now.getTime(); }).map(s => localDateKey(s.date))).size;
  const week = days(start), month = days(monthStart);
  const elapsed = Math.floor((now.getTime() - start.getTime()) / 86400000) + 1;
  const expected = Math.floor(plannedPerWeek * elapsed / 7);
  return { week, month, planned: plannedPerWeek, onTrack: plannedPerWeek === 0 || week >= expected };
}

/** One point per cardio session, oldest first. */
export function cardioProgress(history: Session[], type?: string): { date: string; minutes: number; km: number; type: string }[] {
  return [...history].filter(s => s.cardio && (s.cardio.minutes > 0 || (s.cardio.distanceKm ?? 0) > 0)).sort((a, b) => a.date.localeCompare(b.date)).map(s => ({ date: s.date, minutes: s.cardio?.minutes ?? 0, km: s.cardio?.distanceKm ?? 0, type: s.cardio?.type.trim() || "Cardio" })).filter(p => !type || p.type === type);
}

/** "outubro de 2026" → "Outubro de 2026": capitalize only the month. */
export function monthTitle(date: Date): string {
  const text = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

export const CARDIO_TYPES = ["Esteira", "Corrida na esteira", "Esteira inclinada", "Caminhada na rua", "Corrida na rua", "Elíptico", "Simulador de escada", "Natação", "Bike ergométrica", "Hiit na bike ergométrica", "Jump", "Futebol", "Vôlei", "Aula de dança", "Lutas"] as const;
/** Cardio modalities recorded in history, alphabetical. */
export function performedCardioTypes(history: Session[]): string[] {
  return [...new Set(cardioProgress(history).map(p => p.type))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
/** Current week of a sheet's validity (1-based) and total weeks; undefined without both dates. */
export function sheetWeek(startsOn: string | null | undefined, endsOn: string | null | undefined, now = new Date()): { week: number; total: number } | undefined {
  if (!startsOn || !endsOn) return undefined;
  const start = Date.parse(`${startsOn}T00:00:00`), end = Date.parse(`${endsOn}T00:00:00`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return undefined;
  const total = Math.max(1, Math.ceil((end - start + 86400000) / (7 * 86400000)));
  const week = Math.min(total, Math.max(1, Math.floor((now.getTime() - start) / (7 * 86400000)) + 1));
  return { week, total };
}
/** A student is inactive after 7 full days without any recorded session (or with none at all). */
export function studentInactive(history: Session[], now = new Date()): boolean {
  const last = Math.max(0, ...history.map(s => Date.parse(s.date)).filter(Number.isFinite));
  return !last || now.getTime() - last >= 7 * 86400000;
}

/** Cardio minutes recorded in the current week (Mon–Sun) versus a weekly goal. */
/** Sets performed per muscle group in a Mon–Sun week (0 = current, -1 = previous). */
export function setsDoneByGroup(history: Session[], weekOffset = 0, now = new Date()): Map<string, number> {
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + weekOffset * 7);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const out = new Map<string, number>();
  for (const s of history) {
    const t = Date.parse(s.date);
    if (!(t >= start.getTime() && t < end.getTime())) continue;
    for (const l of s.logs ?? []) {
      const n = l.sets.filter(x => x.load && Number(x.reps) > 0).length;
      if (n) { const g = normalizeMuscleGroup(l.group); out.set(g, (out.get(g) ?? 0) + n); }
    }
  }
  return out;
}
/** Most recent occurrence time (ms) of a notice at or before now; undefined when not started. */
export function noticeOccurrence(startsAt: string, repeat: string, now = new Date()): number | undefined {
  const start = new Date(startsAt);
  if (!(start.getTime() <= now.getTime())) return undefined;
  if (repeat === "daily" || repeat === "weekly") {
    const step = (repeat === "daily" ? 1 : 7) * 86400000;
    return start.getTime() + Math.floor((now.getTime() - start.getTime()) / step) * step;
  }
  if (repeat === "monthly") {
    const d = new Date(start);
    let months = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
    d.setMonth(start.getMonth() + months);
    if (d.getTime() > now.getTime()) { months--; d.setTime(start.getTime()); d.setMonth(start.getMonth() + months); }
    return d.getTime();
  }
  return start.getTime();
}
export function cardioWeekProgress(history: Session[], goal: number, now = new Date()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const done = history.filter(s => { const t = Date.parse(s.date); return t >= start.getTime() && t <= now.getTime(); }).reduce((t, s) => {
    const c = s.cardio;
    if (!c) return t;
    // Saved sessions keep the summed total in minutes (baseMinutes marks it); raw edited ones need the extras summed here.
    const extras = c.baseMinutes == null ? (c.combined ?? []).reduce((x, p) => x + (Number(p.minutes) || 0), 0) : 0;
    return t + (Number(c.minutes) || 0) + extras;
  }, 0);
  return { goal, done, remaining: Math.max(0, goal - done) };
}
export type BodyWeight = { recorded_on: string; weight_kg: number };
/** Weight entries with the trainer's projected weight (first entry + weekly rate × weeks elapsed). */
export function weightProjection(entries: BodyWeight[], weeklyRate: number) {
  const sorted = [...entries].sort((a, b) => a.recorded_on.localeCompare(b.recorded_on));
  const first = sorted[0];
  if (!first) return [];
  const t0 = Date.parse(`${first.recorded_on}T00:00:00`);
  return sorted.map(e => {
    const weeks = (Date.parse(`${e.recorded_on}T00:00:00`) - t0) / (7 * 86400000);
    const expected = Math.round((Number(first.weight_kg) + weeklyRate * weeks) * 10) / 10;
    const weight = Number(e.weight_kg);
    const onTrack = weeklyRate === 0 ? Math.abs(weight - expected) <= 1 : weeklyRate < 0 ? weight <= expected + 0.5 : weight >= expected - 0.5;
    return { date: e.recorded_on, weight, expected, onTrack };
  });
}

/** Resolve the selected movement, including alternatives and a still-unnamed substitute. */
export function selectedExerciseName(exercise: Exercise, selection?: ExerciseLog): string {
  if (selection?.useAlternative && exercise.alternative?.name.trim()) return exercise.alternative.name;
  return selection?.substitute ? selection.substitute.name : exercise.name;
}

/** Latest log exclusively for the selected movement, across all sheets and days. */
export function lastExerciseLog(history: Session[], exercise: Exercise, selection?: ExerciseLog): ExerciseLog | undefined {
  return lastLog(history, selectedExerciseName(exercise, selection));
}

/** Load progression across the student's last sessions: each point is the mean top-load ratio vs the first time each exercise appears in the window. */
export function loadTrend(history: Session[], window = 8): { points: number[]; status: "up" | "flat" | "down" | "none" } {
  const recent = [...history].filter(s => s.logs?.length).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(-window);
  const base = new Map<string, number>();
  const points: number[] = [];
  for (const s of recent) {
    const ratios: number[] = [];
    for (const l of s.logs) {
      const top = Math.max(0, ...l.sets.map(x => parseLoad(x.load)));
      if (top <= 0) continue;
      const key = exerciseKey(l.name);
      const b = base.get(key);
      if (b === undefined) { base.set(key, top); ratios.push(1); } else ratios.push(top / b);
    }
    if (ratios.length) points.push(ratios.reduce((t, r) => t + r, 0) / ratios.length);
  }
  if (points.length < 2) return { points, status: "none" };
  const last = points[points.length - 1] ?? 1;
  return { points, status: last >= 1.02 ? "up" : last <= 0.98 ? "down" : "flat" };
}
