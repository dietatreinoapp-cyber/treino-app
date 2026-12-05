import { StrictMode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthGate } from "./AuthGate";
const state = vi.hoisted(() => ({ verify: vi.fn(), getUser: vi.fn(), fetch: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }), getUser: state.getUser, verifyOtp: state.verify },
  rpc: async () => ({ error: null, data: true }),
} }));
vi.mock("./BrandSignature", () => ({ BrandSignature: () => null }));
beforeEach(() => {
  window.history.replaceState({}, "", "/?embed=1#sso=fixture-token");
  state.fetch.mockReset().mockResolvedValue({ ok: true, json: async () => ({ hashed_token: "fixture-otp" }) });
  state.verify.mockReset().mockResolvedValue({ error: null, data: { user: { id: "student-id" }, session: {} } });
  state.getUser.mockReset().mockResolvedValue({ data: { user: null } });
  vi.stubGlobal("fetch", state.fetch);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });
it("clears the URL token and exchanges it only once, even in strict mode", async () => {
  render(<StrictMode><AuthGate>{user => <p>Ficha {user.id}</p>}</AuthGate></StrictMode>);
  expect(window.location.hash).toBe("");
  expect(window.location.search).toBe("?embed=1");
  expect(await screen.findByText("Ficha student-id")).toBeVisible();
  expect(state.fetch).toHaveBeenCalledTimes(1);
  expect(state.verify).toHaveBeenCalledWith({ token_hash: "fixture-otp", type: "magiclink" });
  expect(state.getUser).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Continuar com Google" })).not.toBeInTheDocument();
});
it("does not render a previous session or Google login when SSO is refused", async () => {
  state.fetch.mockResolvedValue({ ok: false });
  render(<AuthGate>{user => <p>Ficha {user.id}</p>}</AuthGate>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Você ainda não tem cadastro no app de treino. Fale com seu treinador.");
  expect(state.verify).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Continuar com Google" })).not.toBeInTheDocument();
});
it("preserves normal login when there is no SSO token", async () => {
  window.history.replaceState({}, "", "/");
  render(<AuthGate>{() => <p>Ficha</p>}</AuthGate>);
  await waitFor(() => expect(screen.getByRole("button", { name: "Continuar com Google" })).toBeVisible());
  expect(state.fetch).not.toHaveBeenCalled();
});