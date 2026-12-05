import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn(), maybeSingle: vi.fn(), eq: vi.fn(), from: vi.fn(), fetch: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ middleware: () => ({ handler: (h: Function) => (input?: { data?: unknown }) => h({ data: input?.data, context: { userId: "student", supabase: { auth: { getUser: state.getUser }, rpc: state.rpc, from: state.from } } }), inputValidator: (schema: { parse: (data: unknown) => unknown }) => ({ handler: (handler: Function) => (input: { data: unknown }) => handler({ data: schema.parse(input.data), context: { userId: "student", supabase: { auth: { getUser: state.getUser }, rpc: state.rpc, from: state.from } } }) }) }) }) }));
import { sendCompletedWorkout, syncNutritionHistory } from "./nutrition-webhook.functions";

beforeEach(() => {
  vi.stubEnv("NUTRITION_WEBHOOK_TOKEN", "test-only-credential");
  vi.stubGlobal("fetch", state.fetch);
  state.getUser.mockResolvedValue({ data: { user: { id: "student", email: "student@example.test" } }, error: null });
  state.rpc.mockResolvedValue({ data: false, error: null });
  state.from.mockReturnValue({ select: () => ({ eq: state.eq }) });
  state.eq.mockReturnValue({ maybeSingle: state.maybeSingle });
  state.maybeSingle.mockResolvedValue({ data: { history: [{ id: "workout-unique", date: "2026-10-25T01:30:00Z", durationSeconds: 3600, logs: [{}] }] }, error: null });
  state.fetch.mockResolvedValue(new Response(null, { status: 200 }));
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("posts the saved workout to nutrition with the authenticated email and 60 elapsed minutes", async () => {
  expect(await sendCompletedWorkout({ data: { sessionId: "workout-unique" } })).toEqual({ ok: true });
  expect(state.eq).toHaveBeenCalledWith("user_id", "student");
  const [url, request] = state.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://nutrition-hub-kit.lovable.app/api/public/workouts");
  expect(request.method).toBe("POST");
  expect(request.headers["Content-Type"]).toBe("application/json");
  expect(JSON.parse(request.body)).toEqual({ email: "student@example.test", activity: "Musculação", met: 6.0, minutes: 60, date: "2026-10-24", external_id: "workout-unique", details: { kind: "strength", title: "Treino", exercises: [{ name: "Exercício", group: "", sets: [] }] } });
});
it("does not send an unsaved or another student's workout", async () => {
  expect(await sendCompletedWorkout({ data: { sessionId: "not-saved" } })).toEqual({ ok: false });
  expect(state.fetch).not.toHaveBeenCalled();
});
it("does not invent strength activity for a cardio-only completion", async () => {
  state.maybeSingle.mockResolvedValue({ data: { history: [{ id: "cardio", date: "2026-10-24T12:00:00Z", durationSeconds: 3600, logs: [] }] }, error: null });
  expect(await sendCompletedWorkout({ data: { sessionId: "cardio" } })).toEqual({ ok: false });
  expect(state.fetch).not.toHaveBeenCalled();
});
it("keeps provider failures separate from workout saving", async () => {
  state.fetch.mockRejectedValue(new Error("offline"));
  expect(await sendCompletedWorkout({ data: { sessionId: "workout-unique" } })).toEqual({ ok: false });
  state.fetch.mockResolvedValue(new Response(null, { status: 503 }));
  expect(await sendCompletedWorkout({ data: { sessionId: "workout-unique" } })).toEqual({ ok: false });
});
it("rejects an account mismatch before reading history", async () => {
  state.getUser.mockResolvedValue({ data: { user: { id: "other", email: "other@example.test" } }, error: null });
  await expect(sendCompletedWorkout({ data: { sessionId: "workout-unique" } })).rejects.toThrow("Authenticated student required");
  expect(state.eq).not.toHaveBeenCalled();
  expect(state.fetch).not.toHaveBeenCalled();
});
it("does not send when the database read fails", async () => {
  state.maybeSingle.mockResolvedValue({ data: null, error: { message: "offline" } });
  expect(await sendCompletedWorkout({ data: { sessionId: "workout-unique" } })).toEqual({ ok: false });
  expect(state.fetch).not.toHaveBeenCalled();
});

it("sends saved cardio-only walking with its actual minutes and MET", async () => {
  state.maybeSingle.mockResolvedValue({data:{history:[{id:"walk",date:"2026-10-24T12:00:00Z",durationSeconds:3600,logs:[],cardio:{type:"Caminhada na rua",minutes:25}}]},error:null});
  expect(await sendCompletedWorkout({data:{sessionId:"walk"}})).toEqual({ok:true});
  expect(JSON.parse(state.fetch.mock.calls[0]?.[1].body)).toEqual({email:"student@example.test",activity:"Caminhada na rua",minutes:25,met:3.3,date:"2026-10-24",external_id:"walk",details:{kind:"cardio",title:"Cardio (Caminhada na rua)",distance_km:null,pace:null}});
});

it("sends a mixed completion in one POST with separate strength and cardio records", async () => {
  state.maybeSingle.mockResolvedValue({data:{history:[{id:"mixed",date:"2026-10-24T12:00:00Z",durationSeconds:3600,logs:[{}],cardio:{type:"Caminhada na rua",minutes:20}}]},error:null});
  expect(await sendCompletedWorkout({data:{sessionId:"mixed"}})).toEqual({ok:true});
  expect(state.fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(state.fetch.mock.calls[0]?.[1].body)).toEqual({email:"student@example.test",sessions:[
    {activity:"Musculação",minutes:60,met:6,date:"2026-10-24",external_id:"mixed",details:{kind:"strength",title:"Treino",exercises:[{name:"Exercício",group:"",sets:[]}]}},
    {activity:"Caminhada na rua",minutes:20,met:3.3,date:"2026-10-24",external_id:"mixed-cardio",details:{kind:"cardio",title:"Cardio (Caminhada na rua)",distance_km:null,pace:null}},
  ]});
});

it("allows a trainer to resend an edited workout for a selected student", async () => {
  state.rpc.mockResolvedValue({ data: true, error: null });
  state.maybeSingle
    .mockResolvedValueOnce({ data: { email: "aluna@example.test" }, error: null })
    .mockResolvedValueOnce({ data: { history: [{ id: "edited-cardio", date: "2026-10-24T12:00:00Z", logs: [], cardio: { type: "Esteira", minutes: 45 } }] }, error: null });
  expect(await sendCompletedWorkout({ data: { sessionId: "edited-cardio", studentId: "other-student" } })).toEqual({ ok: true });
  expect(state.rpc).toHaveBeenCalledWith("is_trainer");
  expect(state.eq).toHaveBeenCalledWith("user_id", "other-student");
  expect(JSON.parse(state.fetch.mock.calls[0]?.[1].body)).toEqual({
    email: "aluna@example.test",
    activity: "Esteira",
    minutes: 45,
    met: 3.8,
    date: "2026-10-24",
    external_id: "edited-cardio",
    details: { kind: "cardio", title: "Cardio (Esteira)", distance_km: null, pace: null },
  });
});

it("rejects non-trainers trying to resend another student's workout", async () => {
  state.rpc.mockResolvedValue({ data: false, error: null });
  await expect(sendCompletedWorkout({ data: { sessionId: "edited-cardio", studentId: "other-student" } })).rejects.toThrow("Administrator required");
  expect(state.fetch).not.toHaveBeenCalled();
});

it("resends the whole history to nutrition with each exercise muscle group", async () => {
  state.maybeSingle.mockResolvedValue({ data: { history: [
    { id: "s1", date: "2026-10-24T12:00:00Z", durationSeconds: 1800, dayId: "A", sheetName: "Hipertrofia", logs: [{ name: "Agachamento livre", group: "Quadríceps", sets: [{ load: "100", reps: "8" }] }] },
    { id: "walk", date: "2026-10-24T12:00:00Z", logs: [], cardio: { type: "Caminhada na rua", minutes: 20 } },
  ] }, error: null });
  expect(await syncNutritionHistory()).toEqual({ ok: true, count: 2 });
  const [url, request] = state.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://nutrition-hub-kit.lovable.app/api/public/workouts");
  expect(JSON.parse(request.body)).toEqual({ email: "student@example.test", sessions: [
    { activity: "Musculação", minutes: 30, met: 6, date: "2026-10-24", external_id: "s1", details: { kind: "strength", title: "Treino A (Hipertrofia)", exercises: [{ name: "Agachamento livre", group: "Quadríceps", sets: [{ kg: 100, reps: 8 }] }] } },
    { activity: "Caminhada na rua", minutes: 20, met: 3.3, date: "2026-10-24", external_id: "walk", details: { kind: "cardio", title: "Cardio (Caminhada na rua)", distance_km: null, pace: null } },
  ]});
});