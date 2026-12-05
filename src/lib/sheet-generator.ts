import { newId, normalizeBisets, normalizeMuscleGroup, type Day, type Exercise } from "@/lib/workout";

export type GeneratedSheet = {
  name: string;
  days: Day[];
  guidelines: string[][];
  cardioGoalMinutes: number | null;
};

type RawExercise = {
  name?: unknown;
  group?: unknown;
  sets?: unknown;
  reps?: unknown;
  rir?: unknown;
  note?: unknown;
  guidance?: unknown;
  biset?: unknown;
};

type RawDay = {
  label?: unknown;
  title?: unknown;
  focus?: unknown;
  cardioOnly?: unknown;
  cardioGuidance?: unknown;
  exercises?: unknown;
};

type RawGuideline = {
  title?: unknown;
  description?: unknown;
};

type RawPayload = {
  name?: unknown;
  cardioGoalMinutes?: unknown;
  days?: unknown;
  guidelines?: unknown;
};

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? Math.round(value) : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanText(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function dayIdFor(index: number): string {
  return index < LETTERS.length ? LETTERS[index]! : `D${index + 1}`;
}

export function parseGeneratedSheetPayload(raw: unknown, fallbackName = "NOVA FICHA"): GeneratedSheet {
  const data = (raw && typeof raw === "object" ? raw : {}) as RawPayload;
  const rawDays = Array.isArray(data.days) ? (data.days as RawDay[]) : [];
  const days: Day[] = [];

  for (const item of rawDays) {
    if (!item || typeof item !== "object") continue;
    const id = dayIdFor(days.length);
    const label = cleanText(item.label, 24) || id;
    const title = cleanText(item.title, 80) || `Treino ${label}`;
    const focus = cleanText(item.focus, 120);
    const cardioOnly = item.cardioOnly === true;
    const cardioGuidance = cleanText(item.cardioGuidance, 300);
    const rawExercises = Array.isArray(item.exercises) ? (item.exercises as RawExercise[]) : [];

    const exercises: Exercise[] = [];
    const bisetIds = new Map<string, string>();
    for (const ex of rawExercises) {
      if (!ex || typeof ex !== "object") continue;
      const name = cleanText(ex.name, 120);
      if (!name) continue;
      const guidance = cleanText(ex.guidance, 300);
      const rawBiset = cleanText(ex.biset, 32);
      const biset = rawBiset ? (bisetIds.get(rawBiset) ?? (() => { const id = newId(); bisetIds.set(rawBiset, id); return id; })()) : undefined;
      exercises.push({
        id: newId(),
        name,
        group: normalizeMuscleGroup(cleanText(ex.group, 40) || "Peito"),
        sets: clampInt(ex.sets, 1, 12, 3),
        reps: clampInt(ex.reps, 1, 100, 10),
        rir: cleanText(ex.rir, 24),
        note: cleanText(ex.note, 240),
        ...(guidance ? { guidance } : {}),
        ...(biset ? { biset } : {}),
      });
    }

    if (!cardioOnly && exercises.length === 0) continue;

    days.push({
      id,
      label,
      weekday: `Dia ${days.length + 1}`,
      title,
      focus,
      exercises: cardioOnly ? [] : normalizeBisets(exercises),
      ...(cardioOnly ? { cardioOnly: true } : {}),
      ...(cardioGuidance ? { cardioGuidance } : {}),
    });
  }

  if (days.length === 0) {
    throw new Error("Não foi possível identificar dias ou exercícios válidos no texto informado.");
  }

  const rawGuidelines = Array.isArray(data.guidelines) ? (data.guidelines as RawGuideline[]) : [];
  const guidelines: string[][] = [];
  for (const g of rawGuidelines) {
    if (!g || typeof g !== "object") continue;
    const title = cleanText(g.title, 120);
    const description = cleanText(g.description, 1000);
    if (title || description) guidelines.push([title || "Diretriz", description]);
  }

  const cardioRaw = data.cardioGoalMinutes;
  const cardioNum = typeof cardioRaw === "number" ? Math.round(cardioRaw) : Number.parseInt(String(cardioRaw ?? ""), 10);
  const cardioGoalMinutes = Number.isFinite(cardioNum) && cardioNum > 0 && cardioNum <= 1500 ? cardioNum : null;

  const name = cleanText(data.name, 100) || fallbackName.trim().slice(0, 100) || "NOVA FICHA";
  return { name, days, guidelines, cardioGoalMinutes };
}