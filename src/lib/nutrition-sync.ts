// Builds the full-history payload sent to the nutrition app (pure, testable).
export type NutritionSessionDetails = {
  kind?: "cardio" | "strength";
  title?: string;
  distance_km?: number | null;
  pace?: string | null;
  exercises?: Array<{
    name: string;
    group?: string;
    sets: Array<{ kg?: number | null; reps?: number | null }>;
  }>;
};
export type NutritionSession = {
  activity: string;
  minutes: number;
  date: string;
  met: number;
  external_id: string;
  details?: NutritionSessionDetails;
};

const CARDIO_MET: [RegExp, number][] = [
  [/hiit.*bike|hiit.*bicicleta/i, 10.0],
  [/corrida na esteira/i, 11.0],
  [/esteira inclinada/i, 8.0],
  [/caminhada|caminhar|walk/i, 3.3],
  [/corrida|correr|run/i, 5.0],
  [/luta|boxe|muay|jiu|jud[oô]|karat|taekwondo|mma|kickboxing/i, 5.3],
  [/esteira/i, 3.8],
  [/bike|bicicleta|ciclismo|spinning/i, 3.8],
  [/el[ií]ptico|transport/i, 4.5],
  [/escada|stair/i, 10.0],
  [/nata[cç][aã]o|swim/i, 8.0],
  [/jump/i, 10.0],
  [/futebol/i, 7.0],
  [/v[oô]lei/i, 3.0],
  [/dan[cç]a/i, 3.0],
];
export function cardioMet(type: string): number {
  return CARDIO_MET.find(([re]) => re.test(type))?.[1] ?? 6.0;
}

const saoPauloDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

type Raw = { id?: unknown; date?: unknown; durationSeconds?: unknown; logs?: unknown; cardio?: unknown; dayId?: unknown; sheetName?: unknown };
type RawCardio = { type?: unknown; minutes?: unknown; durationSeconds?: unknown; baseMinutes?: unknown; combined?: unknown; intervals?: unknown; distanceKm?: unknown };
type RawSet = { load?: unknown; reps?: unknown };
type RawLog = { name?: unknown; group?: unknown; sets?: unknown };
const positive = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const activityName = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : "Cardio";
const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : "";

// Pace from minutes over distance: "6:00/km", or "1:30/100m" for swimming.
const formatPace = (minutes: number, distanceKm: number, type: string): string | null => {
  if (minutes <= 0 || distanceKm <= 0) return null;
  const swim = /nata[cç][aã]o|swim/i.test(type);
  const units = swim ? distanceKm * 10 : distanceKm;
  const totalSeconds = (minutes * 60) / units;
  const m = Math.floor(totalSeconds / 60);
  const s = Math.round(totalSeconds % 60);
  return `${m}:${String(s).padStart(2, "0")}/${swim ? "100m" : "km"}`;
};

// Only sets with a recorded load or reps cross the boundary.
const buildExercises = (logs: unknown): NonNullable<NutritionSessionDetails["exercises"]> => {
  const out: NonNullable<NutritionSessionDetails["exercises"]> = [];
  if (!Array.isArray(logs)) return out;
  for (const log of logs) {
    if (!log || typeof log !== "object" || Array.isArray(log)) continue;
    const l = log as RawLog;
    const sets = (Array.isArray(l.sets) ? l.sets : []).flatMap((set: unknown) => {
      if (!set || typeof set !== "object" || Array.isArray(set)) return [];
      const raw = set as RawSet;
      const hasLoad = raw.load != null && String(raw.load).trim() !== "";
      const hasReps = raw.reps != null && String(raw.reps).trim() !== "";
      if (!hasLoad && !hasReps) return [];
      const kg = hasLoad ? Number(raw.load) : NaN;
      const reps = hasReps ? Number(raw.reps) : NaN;
      return [{ kg: Number.isFinite(kg) ? kg : null, reps: Number.isFinite(reps) ? reps : null }];
    });
    out.push({ name: text(l.name) || "Exercício", group: text(l.group), sets });
  }
  return out;
};

const strengthDetails = (s: Raw): NutritionSessionDetails => {
  const dayId = text(s.dayId);
  const sheetName = text(s.sheetName);
  const title = dayId ? (sheetName ? `Treino ${dayId} (${sheetName})` : `Treino ${dayId}`) : "Treino";
  return { kind: "strength", title, exercises: buildExercises(s.logs) };
};

const cardioDetails = (activity: string, minutes: number, distanceKm: unknown): NutritionSessionDetails => {
  const distance = positive(distanceKm) || null;
  return {
    kind: "cardio",
    title: `Cardio (${activity})`,
    distance_km: distance,
    pace: distance ? formatPace(minutes, distance, activity) : null,
  };
};

export function buildNutritionSessions(history: unknown[]): NutritionSession[] {
  const out: NutritionSession[] = [];
  for (const item of history) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const s = item as Raw;
    if (typeof s.id !== "string" || !s.id || s.id.length > 128 || typeof s.date !== "string" || Number.isNaN(Date.parse(s.date))) continue;
    const date = saoPauloDate(s.date);
    const strength = Array.isArray(s.logs) && s.logs.length > 0;
    const seconds = Number(s.durationSeconds);
    const cardio = s.cardio && typeof s.cardio === "object" && !Array.isArray(s.cardio) ? s.cardio as RawCardio : undefined;
    if (strength && Number.isFinite(seconds) && seconds > 0) {
      const minutes = Math.max(1, Math.round(seconds / 60));
      out.push({ activity: "Musculação", minutes, date, met: 6.0, external_id: s.id, details: strengthDetails(s) });
    }
    if (!cardio) continue;
    const combined = Array.isArray(cardio.combined) ? cardio.combined : [];
    const extraMinutes = combined.reduce((sum: number, part: unknown) => sum + (part && typeof part === "object" ? positive((part as RawCardio).minutes) : 0), 0);
    // Persisted cardio.minutes is the total; baseMinutes/intervals retain the main modality.
    const baseMinutes = Array.isArray(cardio.intervals)
      ? cardio.intervals.reduce((sum: number, block: unknown) => sum + (block && typeof block === "object" ? positive((block as RawCardio).minutes) : 0), 0)
      : cardio.baseMinutes != null ? positive(cardio.baseMinutes)
      : combined.length ? Math.max(0, positive(cardio.minutes) - extraMinutes)
      : positive(cardio.minutes) || positive(cardio.durationSeconds) / 60;
    const appendCardio = (activity: string, minutes: number, external_id: string, details: NutritionSessionDetails) => {
      if (minutes > 0) out.push({ activity, minutes: Math.max(1, Math.round(minutes)), date, met: cardioMet(activity), external_id, details });
    };
    const mainActivity = activityName(cardio.type);
    appendCardio(mainActivity, baseMinutes, strength ? `${s.id}-cardio` : s.id, cardioDetails(mainActivity, baseMinutes, cardio.distanceKm));
    combined.forEach((part: unknown, index: number) => {
      if (!part || typeof part !== "object" || Array.isArray(part)) return;
      const p = part as RawCardio;
      const activity = activityName(p.type);
      appendCardio(activity, positive(p.minutes), `${s.id}-cardio-${index + 1}`, cardioDetails(activity, positive(p.minutes), p.distanceKm));
    });
  }
  return out;
}
