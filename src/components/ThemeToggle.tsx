import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { workoutThemeFromUrl } from "@/lib/theme";

export function ThemeToggle() {
  const [light, setLight] = useState(true);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("workout.theme"); } catch { /* Storage may be blocked in embedded iframes. */ }
    const urlTheme = new URLSearchParams(window.location.search).get("theme");
    const value = workoutThemeFromUrl(urlTheme, saved) === "light";
    setLight(value);
    document.documentElement.dataset["theme"] = value ? "light" : "dark";
  }, []);
  return <Button variant="ghost" size="icon" title={light ? "Modo escuro" : "Modo claro"} aria-label={light ? "Modo escuro" : "Modo claro"} onClick={() => {
    const next = !light;
    setLight(next);
    document.documentElement.dataset["theme"] = next ? "light" : "dark";
    try { localStorage.setItem("workout.theme", next ? "light" : "dark"); } catch { /* Theme toggle still works locally in restricted iframes. */ }
  }}>{light ? <Moon/> : <Sun/>}</Button>;
}