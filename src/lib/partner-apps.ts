// App de nutrição aberto em nova aba / como ancestral do embed.
const DEFAULT_NUTRITION_DIARY_URL = "https://dietaetreino.app.br";

function resolveNutritionDiaryUrl(): string {
  const raw =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_NUTRITION_DIARY_URL"]) ||
    (typeof process !== "undefined" ? process.env["NUTRITION_DIARY_URL"] || process.env["VITE_NUTRITION_DIARY_URL"] : undefined);
  return String(raw ?? DEFAULT_NUTRITION_DIARY_URL).trim().replace(/\/+$/, "") || DEFAULT_NUTRITION_DIARY_URL;
}

export const NUTRITION_DIARY_URL = resolveNutritionDiaryUrl();
export const NUTRITION_WORKOUTS_WEBHOOK_URL = `${NUTRITION_DIARY_URL}/api/public/workouts`;

/** URL do app de nutrição (prioriza o parâmetro parent= do embed SSO). */
export function nutritionDiaryUrlFromBrowser(): string {
  if (typeof window === "undefined") return NUTRITION_DIARY_URL;
  const parent = new URLSearchParams(window.location.search).get("parent")?.trim();
  if (!parent) return NUTRITION_DIARY_URL;
  try {
    const url = new URL(parent);
    if (url.protocol !== "https:" && url.protocol !== "http:") return NUTRITION_DIARY_URL;
    if (url.protocol === "http:" && !/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return NUTRITION_DIARY_URL;
    return `${url.origin}`;
  } catch {
    return NUTRITION_DIARY_URL;
  }
}