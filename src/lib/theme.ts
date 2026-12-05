export function initialWorkoutTheme(saved: string | null): "light" | "dark" {
  return saved === "dark" ? "dark" : "light";
}

export function workoutThemeFromUrl(urlTheme: string | null, saved: string | null): "light" | "dark" {
  return urlTheme === "dark" || urlTheme === "light" ? urlTheme : initialWorkoutTheme(saved);
}