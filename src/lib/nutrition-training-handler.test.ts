import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { handleNutritionTraining } from "@/routes/api/public/nutrition-training";

type UpdateChain = {
  eq: (col: string, val: string | boolean) => UpdateChain;
  neq: (col: string, val: string | boolean) => UpdateChain;
  then: (resolve: (v: unknown) => void) => void;
};

const state = vi.hoisted(() => ({
  role: "admin",
  confirmed: true,
  used: new Set<string>(),
  exercises: [
    { id: "e1", name: "Agachamento livre", muscle_group: "Quadríceps" },
    { id: "e2", name: "Supino reto", muscle_group: "Peito" },
  ],
  students: [{ email: "aluno@example.test", user_id: "student-1", trainer_id: "trainer-1" }],
  sheets: [
    {
      id: "sheet-1",
      name: "Ficha 1",
      student_id: "student-1",
      trainer_id: "trainer-1",
      starts_on: "2026-11-01",
      ends_on: "2026-12-01",
      active: true,
      created_at: "2026-11-01T10:00:00Z",
      plan: [{ id: "A", label: "A", title: "Treino A", focus: "Peito", exercises: [{ id: "x1", name: "Supino" }] }],
    },
  ],
  deactivated: [] as { patch: Record<string, unknown>; filters: Record<string, string> }[],
  inserted: null as Record<string, unknown> | null,
  order: [] as string[],
  insertFails: false,
  deactivateFails: false,
  generate: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: state.rpc,
    auth: { admin: { generateLink: state.generate } },
    from: (table: string) => {
      if (table === "user_roles") {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ error: null, data: state.role ? { role: state.role } : null }) };
        return q;
      }
      if (table === "exercise_library") {
        const q = { select: () => q, order: async () => ({ error: null, data: state.exercises }) };
        return q;
      }
      if (table === "student_access") {
        let emailFilter: string | null = null;
        let trainerFilter: string | null = null;
        const q = {
          select: () => q,
          eq: (col: string, val: string) => {
            if (col === "email") emailFilter = val;
            if (col === "trainer_id") trainerFilter = val;
            return q;
          },
          maybeSingle: async () => ({ error: null, data: state.students.find(s => s.email === emailFilter) ?? null }),
          insert: () => ({ error: null }),
          update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
          then: (resolve: (v: unknown) => void) => resolve({
            error: null,
            data: state.students.filter(s => !trainerFilter || s.trainer_id === trainerFilter),
          }),
        };
        return q;
      }
      if (table === "training_sheets") {
        let studentFilter: string | null = null;
        const q = {
          select: () => q,
          order: () => q,
          or: () => q,
          eq: (col: string, val: string) => { if (col === "student_id") studentFilter = val; return q; },
          update: (patch: Record<string, unknown>) => {
            const filters: Record<string, string> = {};
            const chain: UpdateChain = {
              eq: (col, val) => { filters[col] = String(val); return chain; },
              neq: (col, val) => { filters[`!${col}`] = String(val); return chain; },
              then: (resolve) => {
                state.order.push("deactivate");
                state.deactivated.push({ patch, filters });
                resolve({ error: state.deactivateFails ? { message: "update failed" } : null });
              },
            };
            return chain;
          },
          insert: (row: Record<string, unknown>) => {
            state.inserted = row;
            state.order.push("insert");
            return {
              select: () => ({
                single: async () => state.insertFails
                  ? { error: { message: "insert failed" }, data: null }
                  : {
                      error: null,
                      data: { id: "new-sheet-id", name: row["name"], active: row["active"], starts_on: row["starts_on"], ends_on: row["ends_on"], created_at: "2026-11-27T19:50:00Z" },
                    },
              }),
            };
          },
          then: (resolve: (v: unknown) => void) => resolve({
            error: null,
            data: studentFilter ? state.sheets.filter(s => s.student_id === studentFilter) : state.sheets,
          }),
        };
        return q;
      }
      throw new Error(`Unexpected table ${table}`);
    },
  },
}));

async function makeToken(email = "trainer@example.test", nonce = `n-${Math.random()}`) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + 120, nonce })).toString("base64url");
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode("test-secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = Buffer.from(await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))).toString("base64url");
  return `${payload}.${sig}`;
}

async function post(body: Record<string, unknown>, email = "trainer@example.test") {
  const token = await makeToken(email);
  return handleNutritionTraining(new Request("https://workout.example.test/api/public/nutrition-training", {
    method: "POST",
    body: JSON.stringify({ token, ...body }),
  }));
}

const sheetBody = {
  action: "save_sheet",
  name: "Hipertrofia Nova",
  student_email: "aluno@example.test",
  starts_on: "2026-12-01",
  ends_on: "2027-01-01",
  cardio_goal_minutes: 120,
  guidelines: [{ title: "RIR", description: "Manter RIR 1-2" }],
  active: true,
  days: [
    {
      title: "Treino A",
      focus: "Superior",
      exercises: [
        { name: "Supino reto", group: "peito", sets: 4, reps: 10, rir: "1-2", note: "Controlado", biset: "b1" },
        { name: "Crucifixo", group: "peito", sets: 4, reps: 12, rir: "1", note: "", biset: "b1" },
      ],
    },
  ],
};

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("NUTRITION_WEBHOOK_TOKEN", "test-secret");
  state.role = "admin";
  state.confirmed = true;
  state.used.clear();
  state.deactivated = [];
  state.inserted = null;
  state.order = [];
  state.insertFails = false;
  state.deactivateFails = false;
  state.generate.mockReset().mockImplementation(async ({ email }: { email: string }) => ({
    error: null,
    data: { user: { id: email === "trainer@example.test" ? "trainer-1" : "student-1", email, email_confirmed_at: state.confirmed ? "2026-01-01" : null } },
  }));
  state.rpc.mockReset().mockImplementation(async (_name: string, args: { sso_nonce: string }) => {
    const dup = state.used.has(args.sso_nonce);
    state.used.add(args.sso_nonce);
    return { error: null, data: !dup };
  });
});

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("rejects non-admin callers with 403", async () => {
  state.role = "student";
  const res = await post({ action: "list_exercises" });
  expect(res.status).toBe(403);
});

it("lists exercises in alphabetical order for authorized trainer", async () => {
  const res = await post({ action: "list_exercises" });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ exercises: state.exercises });
});

it("lists sheets with optional student_email filter and days summary", async () => {
  const res = await post({ action: "list_sheets", student_email: "aluno@example.test" });
  expect(res.status).toBe(200);
  const data = await res.json();
  expect(data.sheets).toHaveLength(1);
  expect(data.sheets[0]).toMatchObject({
    id: "sheet-1",
    name: "Ficha 1",
    student_email: "aluno@example.test",
    active: true,
    days_summary: [{ id: "A", label: "A", title: "Treino A", focus: "Peito", exercises_count: 1, cardio_only: false }],
  });
});

it("saves a new active sheet, deactivates previous active sheet, and returns id", async () => {
  const res = await post(sheetBody);
  expect(res.status).toBe(200);
  const json = await res.json();
  expect(json).toMatchObject({ ok: true, id: "new-sheet-id", sheet: { name: "Hipertrofia Nova", student_email: "aluno@example.test", active: true } });
  expect(state.inserted?.["student_id"]).toBe("student-1");
  expect(state.inserted?.["trainer_id"]).toBe("trainer-1");
  expect(state.inserted?.["guidelines"]).toEqual([["RIR", "Manter RIR 1-2"]]);
  const plan = state.inserted?.["plan"] as { exercises: { biset?: string }[] }[];
  expect(plan[0]?.exercises[0]?.biset).toBeTruthy();
  expect(plan[0]?.exercises[0]?.biset).toBe(plan[0]?.exercises[1]?.biset);
});

it("inserts the new sheet before deactivating the previous one, excluding the new id", async () => {
  const res = await post(sheetBody);
  expect(res.status).toBe(200);
  expect(state.order).toEqual(["insert", "deactivate"]);
  expect(state.deactivated).toHaveLength(1);
  expect(state.deactivated[0]).toMatchObject({
    patch: { active: false },
    filters: { student_id: "student-1", trainer_id: "trainer-1", active: "true", "!id": "new-sheet-id" },
  });
});

it("does not deactivate any sheet when the new sheet is saved as inactive", async () => {
  const res = await post({ ...sheetBody, active: false });
  expect(res.status).toBe(200);
  expect(state.order).toEqual(["insert"]);
  expect(state.deactivated).toEqual([]);
});

it("returns the error and leaves existing sheets untouched when the insert fails", async () => {
  state.insertFails = true;
  const res = await post(sheetBody);
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "Failed to save sheet" });
  expect(state.order).toEqual(["insert"]);
  expect(state.deactivated).toEqual([]);
});

it("still reports the saved sheet when deactivating the previous one fails", async () => {
  state.deactivateFails = true;
  const res = await post(sheetBody);
  expect(res.status).toBe(200);
  const json = await res.json();
  expect(json).toMatchObject({ ok: true, id: "new-sheet-id", warning: "Failed to deactivate previous sheet" });
  expect(state.order).toEqual(["insert", "deactivate"]);
});
