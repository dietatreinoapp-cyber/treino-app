import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkoutOnboarding, workoutOnboardingKey } from "./WorkoutOnboarding";

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); });

it("opens on first access, navigates all seven steps and persists completion", async () => {
  const app = render(<WorkoutOnboarding userId="student-1" />);
  await screen.findByRole("dialog");
  expect(localStorage.getItem(workoutOnboardingKey("student-1"))).toBeNull();
  for (let step = 1; step <= 7; step++) {
    expect(screen.getByRole("button", { name: `Passo ${step}` })).toHaveAttribute("aria-current", "step");
    if (step < 7) fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
  }
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(screen.getByRole("button", { name: "Passo 6" })).toHaveAttribute("aria-current", "step");
  fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
  fireEvent.click(screen.getByRole("button", { name: "Começar" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(localStorage.getItem(workoutOnboardingKey("student-1"))).toBe("1");
  app.unmount();
  render(<WorkoutOnboarding userId="student-1" />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("allows skipping and replaying from step one at any time", async () => {
  render(<WorkoutOnboarding userId="student-1" />);
  await screen.findByRole("dialog");
  fireEvent.click(screen.getByRole("button", { name: "Passo 4" }));
  fireEvent.click(screen.getByRole("button", { name: "Pular" }));
  expect(localStorage.getItem(workoutOnboardingKey("student-1"))).toBe("1");
  fireEvent.click(screen.getByRole("button", { name: "Como usar o app" }));
  expect(screen.getByRole("button", { name: "Passo 1" })).toHaveAttribute("aria-current", "step");
  fireEvent.click(screen.getAllByRole("button", { name: "Pular" })[0]!);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("does not share first-access completion between students on one device", async () => {
  localStorage.setItem(workoutOnboardingKey("student-1"), "1");
  render(<WorkoutOnboarding userId="student-2" />);
  expect(await screen.findByRole("dialog")).toBeVisible();
  expect(localStorage.getItem(workoutOnboardingKey("student-2"))).toBeNull();
});

it("keeps the app UI mounted under the spotlight tour", async () => {
  const mountNotice = vi.fn();
  function Notice() { mountNotice(); return <div role="status">Notice</div>; }
  render(<WorkoutOnboarding userId="student-1"><Notice /></WorkoutOnboarding>);
  await screen.findByRole("dialog");
  expect(mountNotice).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Pular" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("can still be dismissed when device storage is unavailable", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  const app = render(<WorkoutOnboarding userId="student-storage-blocked" />);
  await screen.findByRole("dialog");
  fireEvent.click(screen.getByRole("button", { name: "Pular" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  app.unmount();
  render(<WorkoutOnboarding userId="student-storage-blocked" />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("does not auto-open in embedded mode, but still opens on click", async () => {
  render(<WorkoutOnboarding userId="student-embedded" embedded />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Como usar o app" }));
  expect(await screen.findByRole("dialog")).toBeVisible();
});