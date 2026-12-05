import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ThemeToggle } from "./ThemeToggle";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  document.documentElement.removeAttribute("data-theme");
});

it("starts in the theme requested by the URL", () => {
  window.history.replaceState({}, "", "/?theme=dark");
  render(<ThemeToggle/>);
  expect(document.documentElement.dataset["theme"]).toBe("dark");
  expect(screen.getByRole("button", { name: "Modo claro" })).toBeVisible();
});

it("keeps the saved theme when the URL has none", () => {
  localStorage.setItem("workout.theme", "dark");
  render(<ThemeToggle/>);
  expect(document.documentElement.dataset["theme"]).toBe("dark");
});
