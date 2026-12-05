/** Client helpers for wger.de exercise demos (CC-licensed media). */

export const WGER_API = "https://wger.de/api/v2";
export const WGER_SOURCE = "https://wger.de";
const INDEX_KEY = "wger-exercise-index-v1";
const INDEX_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PT = 7;
const EN = 2;

export type WgerIndexEntry = { id: number; names: string[] };

export type WgerDemo = {
  id: number;
  name: string;
  description: string;
  videoUrl: string | null;
  imageUrl: string | null;
  licenseName: string;
  licenseUrl: string;
  author: string;
  sourceUrl: string;
};

type TranslationRow = { name?: unknown; exercise?: unknown; language?: unknown };
type LicenseRow = { short_name?: unknown; full_name?: unknown; url?: unknown };
type MediaRow = { video?: unknown; image?: unknown; is_main?: unknown };
type InfoRow = {
  id?: unknown;
  license?: LicenseRow | null;
  license_author?: unknown;
  images?: MediaRow[] | null;
  videos?: MediaRow[] | null;
  translations?: Array<{
    name?: unknown;
    description?: unknown;
    language?: unknown;
    license_author?: unknown;
  }> | null;
};

export function normalizeExerciseName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Higher is better. Exact normalized match wins; token overlap breaks ties. */
export function scoreExerciseName(query: string, candidate: string): number {
  const q = normalizeExerciseName(query);
  const c = normalizeExerciseName(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1000;
  if (c.startsWith(q) || q.startsWith(c)) return 850 - Math.abs(c.length - q.length);
  if (c.includes(q)) return 700 - Math.min(120, c.length - q.length);
  if (q.includes(c) && c.length >= 6) return 650 - Math.min(120, q.length - c.length);
  const qTokens = q.split(" ").filter(Boolean);
  const cTokens = new Set(c.split(" ").filter(Boolean));
  if (!qTokens.length) return 0;
  const hit = qTokens.filter(t => cTokens.has(t)).length;
  if (!hit) return 0;
  const ratio = hit / qTokens.length;
  if (ratio < 0.5) return Math.round(ratio * 200);
  return Math.round(500 + ratio * 200 + hit * 10);
}

export function pickBestExerciseId(query: string, index: WgerIndexEntry[], limit = 5): number[] {
  const ranked = index
    .map(entry => ({ id: entry.id, score: Math.max(0, ...entry.names.map(name => scoreExerciseName(query, name))) }))
    .filter(row => row.score > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id);
  const ids: number[] = [];
  for (const row of ranked) {
    if (!ids.includes(row.id)) ids.push(row.id);
    if (ids.length >= limit) break;
  }
  return ids;
}

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ol|ul|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mergeIndex(rows: TranslationRow[]): WgerIndexEntry[] {
  const map = new Map<number, Set<string>>();
  for (const row of rows) {
    const id = Number(row.exercise);
    const name = text(row.name);
    if (!Number.isFinite(id) || id <= 0 || !name) continue;
    const set = map.get(id) ?? new Set<string>();
    set.add(name);
    map.set(id, set);
  }
  return [...map.entries()].map(([id, names]) => ({ id, names: [...names] }));
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`wger ${response.status}`);
  return response.json() as Promise<T>;
}

async function fetchAllTranslations(language: number): Promise<TranslationRow[]> {
  const out: TranslationRow[] = [];
  let next: string | null = `${WGER_API}/exercise-translation/?language=${language}&limit=200`;
  while (next) {
    const page = await fetchJson<{ next?: string | null; results?: TranslationRow[] }>(next);
    out.push(...(page.results ?? []));
    next = page.next ?? null;
  }
  return out;
}

export async function loadWgerIndex(storage?: Pick<Storage, "getItem" | "setItem"> | null): Promise<WgerIndexEntry[]> {
  try {
    const raw = storage?.getItem(INDEX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { fetchedAt?: unknown; entries?: WgerIndexEntry[] };
      if (
        typeof parsed.fetchedAt === "number" &&
        Date.now() - parsed.fetchedAt < INDEX_TTL_MS &&
        Array.isArray(parsed.entries) &&
        parsed.entries.length > 0
      ) {
        return parsed.entries;
      }
    }
  } catch { /* cache inválido */ }

  const [pt, en] = await Promise.all([fetchAllTranslations(PT), fetchAllTranslations(EN)]);
  const entries = mergeIndex([...pt, ...en]);
  try {
    storage?.setItem(INDEX_KEY, JSON.stringify({ fetchedAt: Date.now(), entries }));
  } catch { /* storage cheio / indisponível */ }
  return entries;
}

export function demoFromExerciseInfo(info: InfoRow): WgerDemo | null {
  const id = Number(info.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const translations = Array.isArray(info.translations) ? info.translations : [];
  const preferred = translations.find(t => t.language === PT) ?? translations.find(t => t.language === EN) ?? translations[0];
  const name = text(preferred?.name);
  if (!name) return null;
  const videos = Array.isArray(info.videos) ? info.videos : [];
  const images = Array.isArray(info.images) ? info.images : [];
  const mainVideo = videos.find(v => v.is_main) ?? videos[0];
  const mainImage = images.find(i => i.is_main) ?? images[0];
  const videoUrl = text(mainVideo?.video) || null;
  const imageUrl = text(mainImage?.image) || null;
  if (!videoUrl && !imageUrl) return null;
  const license = info.license ?? {};
  return {
    id,
    name,
    description: stripHtml(text(preferred?.description)),
    videoUrl,
    imageUrl,
    licenseName: text(license.short_name) || text(license.full_name) || "CC-BY-SA",
    licenseUrl: text(license.url) || "https://creativecommons.org/licenses/by-sa/3.0/",
    author: text(info.license_author) || text(preferred?.license_author) || "wger",
    sourceUrl: `${WGER_SOURCE}/exercise/${id}/view`,
  };
}

export async function findExerciseDemo(
  exerciseName: string,
  options?: { storage?: Pick<Storage, "getItem" | "setItem"> | null; fetchInfo?: (id: number) => Promise<InfoRow> },
): Promise<WgerDemo | null> {
  const query = exerciseName.trim();
  if (!query) return null;
  const index = await loadWgerIndex(options?.storage ?? (typeof localStorage === "undefined" ? null : localStorage));
  const ids = pickBestExerciseId(query, index);
  const fetchInfo = options?.fetchInfo ?? ((id: number) => fetchJson<InfoRow>(`${WGER_API}/exerciseinfo/${id}/`));
  for (const id of ids) {
    try {
      const demo = demoFromExerciseInfo(await fetchInfo(id));
      if (demo) return demo;
    } catch { /* tenta o próximo candidato */ }
  }
  return null;
}
