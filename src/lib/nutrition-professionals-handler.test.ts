import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { handleNutritionProfessionals } from "@/routes/api/public/nutrition-professionals";

const state = vi.hoisted(() => ({
  upsert: vi.fn(),
  delete: vi.fn(),
  generate: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: state.from,
    auth: { admin: { generateLink: state.generate } },
  },
}));

function buildRequest(body: object, token = "test-only-credential") {
  return new Request("https://workout.example.test/api/public/nutrition-professionals", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("NUTRITION_WEBHOOK_TOKEN", "test-only-credential");
  state.upsert.mockReset().mockResolvedValue({ error: null });
  state.delete.mockReset().mockResolvedValue({ error: null });
  state.generate.mockReset().mockResolvedValue({
    error: null,
    data: { user: { id: "trainer-id", email: "coach@example.test", email_confirmed_at: "2026-01-01" } },
  });
  state.from.mockReset().mockImplementation((table: string) => {
    if (table === "approved_trainers") return { upsert: state.upsert };
    if (table === "user_roles") return { upsert: state.upsert, delete: () => ({ eq: state.delete }) };
    if (table === "student_access") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ error: null, data: { email: "coach@example.test" } }),
          }),
        }),
      };
    }
    throw new Error(`unexpected table ${table}`);
  });
});
afterEach(() => { vi.unstubAllEnvs(); });

it("upserts approved trainer and grants admin to an existing user", async () => {
  const response = await handleNutritionProfessionals(buildRequest({ email: "coach@example.test", active: true }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, synced: true });
  expect(state.upsert).toHaveBeenCalledWith({
    email: "coach@example.test",
    full_name: null,
    active: true,
  });
  expect(state.upsert).toHaveBeenCalledWith({ user_id: "trainer-id", role: "admin" });
});

it("demotes an inactive trainer with student enrollment to student", async () => {
  const response = await handleNutritionProfessionals(buildRequest({ email: "coach@example.test", active: false }));
  expect(response.status).toBe(200);
  expect(state.upsert).toHaveBeenCalledWith({ user_id: "trainer-id", role: "student" });
});

it("refuses to deactivate platform owners", async () => {
  const response = await handleNutritionProfessionals(buildRequest({ email: "jlgoulart@gmail.com", active: false }));
  expect(response.status).toBe(403);
  expect(state.upsert).not.toHaveBeenCalled();
});

it("rejects invalid bearer tokens before privileged calls", async () => {
  const response = await handleNutritionProfessionals(buildRequest({ email: "coach@example.test", active: true }, "wrong"));
  expect(response.status).toBe(403);
  expect(state.from).not.toHaveBeenCalled();
});

it("returns unavailable when webhook secret is missing", async () => {
  vi.unstubAllEnvs();
  const response = await handleNutritionProfessionals(buildRequest({ email: "coach@example.test", active: true }));
  expect(response.status).toBe(503);
});