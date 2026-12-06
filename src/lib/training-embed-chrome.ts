import { nutritionDiaryUrlFromBrowser } from "@/lib/partner-apps";

export const TRAINING_EMBED_CHROME_SOURCE = "ccg-training-embed-chrome" as const;

export type TrainingEmbedChromeMessage = {
  source: typeof TRAINING_EMBED_CHROME_SOURCE;
  workoutActive: boolean;
};

/** Notifies the nutrition embed host to hide chrome while the student is training. */
export function postTrainingEmbedChromeToParent(workoutActive: boolean): void {
  if (typeof window === "undefined" || window.parent === window) return;
  const targetOrigin = nutritionDiaryUrlFromBrowser();
  if (!targetOrigin) return;
  const message: TrainingEmbedChromeMessage = { source: TRAINING_EMBED_CHROME_SOURCE, workoutActive };
  window.parent.postMessage(message, targetOrigin);
}