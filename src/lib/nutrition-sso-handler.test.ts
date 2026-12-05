import { webcrypto } from "node:crypto";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { handleNutritionSso } from "@/routes/api/public/nutrition-sso";

const state = vi.hoisted(() => ({ active: true, enrolled: true, role: "student", confirmed: true, used: new Set<string>(), generate: vi.fn(), rpc: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: (table: string) => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ error: null, data: table === "student_access" ? state.enrolled ? { active: state.active, user_id: "student-id" } : null : { role: state.role } }) };
    return query;
  },
  rpc: state.rpc,
  auth: { admin: {
    generateLink: state.generate,
  } },
} }));

async function request(nonce = "unique-fixture") {
  const payload = Buffer.from(JSON.stringify({ email: "student@example.test", exp: Math.floor(Date.now() / 1000) + 120, nonce })).toString("base64url");
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode("test-only-sso-key"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Buffer.from(await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))).toString("base64url");
  return new Request("https://workout.example.test/api/public/nutrition-sso", { method: "POST", body: JSON.stringify({ token: `${payload}.${signature}` }) });
}
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("NUTRITION_WEBHOOK_TOKEN", "test-only-sso-key");
  state.active = true; state.enrolled = true; state.confirmed = true; state.role = "student"; state.used.clear();
  state.generate.mockReset().mockImplementation(async () => ({ error: null, data: { user: { id: "student-id", email: "student@example.test", email_confirmed_at: state.confirmed ? "2026-01-01" : null }, properties: { hashed_token: "fixture-otp", action_link: "not-returned" } } }));
  state.rpc.mockReset().mockImplementation(async (_name: string, args: { sso_nonce: string }) => {
    const duplicate = state.used.has(args.sso_nonce); state.used.add(args.sso_nonce);
    return { error: null, data: !duplicate };
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it("returns only the OTP hash for an existing allowed student", async () => {
  const response = await handleNutritionSso(await request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ hashed_token: "fixture-otp" });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(state.generate).toHaveBeenCalledWith({ type: "magiclink", email: "student@example.test" });
});
it("refuses an unenrolled email without creating an account", async () => {
  state.enrolled = false;
  expect((await handleNutritionSso(await request())).status).toBe(403);
  expect(state.generate).toHaveBeenCalledWith({ type: "magiclink", email: "student@example.test" });
});
it("refuses blocked students", async () => {
  state.active = false;
  expect((await handleNutritionSso(await request())).status).toBe(403);
});
it("allows a confirmed trainer without a student_access enrollment", async () => {
  state.role = "admin";
  state.enrolled = false;
  state.active = false;
  const response = await handleNutritionSso(await request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ hashed_token: "fixture-otp" });
  expect(state.generate).toHaveBeenCalledWith({ type: "magiclink", email: "student@example.test" });
});
it("does not confirm unverified accounts through SSO", async () => {
  state.confirmed = false;
  expect((await handleNutritionSso(await request())).status).toBe(403);
});
it("refuses an already-consumed nonce", async () => {
  expect((await handleNutritionSso(await request())).status).toBe(200);
  expect((await handleNutritionSso(await request())).status).toBe(403);
  expect(state.generate).toHaveBeenCalledTimes(1);
});
it("fails closed if nonce persistence fails", async () => {
  state.rpc.mockResolvedValue({ error: { message: "Unavailable" }, data: null });
  expect((await handleNutritionSso(await request())).status).toBe(403);
  expect(state.generate).not.toHaveBeenCalled();
});
it("rejects invalid tokens before any privileged call", async () => {
  const response = await handleNutritionSso(new Request("https://workout.example.test", { method: "POST", body: '{"token":"invalid"}' }));
  expect(response.status).toBe(403);
  expect(state.rpc).not.toHaveBeenCalled();
  expect(state.generate).not.toHaveBeenCalled();
});