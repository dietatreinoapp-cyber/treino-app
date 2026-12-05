import { expect, it } from "vitest";
import { initialWorkoutTheme, workoutThemeFromUrl } from "./theme";

it("starts in light mode without a saved preference", () => {
  expect(initialWorkoutTheme(null)).toBe("light");
});
it("preserves the user's explicit dark-mode choice", () => {
  expect(initialWorkoutTheme("dark")).toBe("dark");
  expect(initialWorkoutTheme("light")).toBe("light");
});
it("applies the theme requested in the URL over the saved choice", () => {
  expect(workoutThemeFromUrl("dark", "light")).toBe("dark");
  expect(workoutThemeFromUrl("light", "dark")).toBe("light");
});
it("ignores an unknown or missing URL theme and keeps the saved choice", () => {
  expect(workoutThemeFromUrl("blue", "dark")).toBe("dark");
  expect(workoutThemeFromUrl(null, "dark")).toBe("dark");
  expect(workoutThemeFromUrl(null, null)).toBe("light");
});