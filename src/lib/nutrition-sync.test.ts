import { expect, it } from "vitest";
import { buildNutritionSessions, cardioMet } from "./nutrition-sync";

it("maps strength and cardio sessions, skipping ones without duration", () => {
  const out = buildNutritionSessions([
    { id: "a", date: "2026-10-25T01:30:00Z", durationSeconds: 3600, logs: [{}] },
    { id: "b", date: "2026-10-24T12:00:00Z", logs: [], cardio: { type: "Corrida", minutes: 30 } },
    { id: "c", date: "2026-10-24T12:00:00Z", logs: [{}] },
  ]);
  expect(out).toEqual([
    { activity: "Musculação", minutes: 60, date: "2026-10-24", met: 6.0, external_id: "a", details: { kind: "strength", title: "Treino", exercises: [{ name: "Exercício", group: "", sets: [] }] } },
    { activity: "Corrida", minutes: 30, date: "2026-10-24", met: 5.0, external_id: "b", details: { kind: "cardio", title: "Cardio (Corrida)", distance_km: null, pace: null } },
  ]);
});

it.each([
  ["Caminhada na rua", 3.3], ["Corrida na esteira", 11.0],
  ["Esteira inclinada", 8.0], ["Corrida na rua", 5.0], ["Esteira", 3.8],
  ["Elíptico", 4.5], ["Escada", 10.0], ["Simulador de escada", 10.0],
  ["Natação", 8.0], ["Bike", 3.8], ["Bike ergométrica", 3.8],
  ["HIIT Bike", 10.0], ["Hiit na bike ergométrica", 10.0], ["Jump", 10.0],
  ["Futebol", 7.0], ["Vôlei", 3.0], ["Dança", 3.0], ["Aula de dança", 3.0],
  ["Lutas", 5.3],
])("uses the requested MET for %s", (activity, met) => {
  expect(cardioMet(String(activity))).toBe(met);
});

it("sends strength and walking separately with their own duration and stable IDs", () => {
  expect(buildNutritionSessions([{ id: "mixed", date: "2026-10-25T01:30:00Z", durationSeconds: 3600, logs: [{}], cardio: {type: "Caminhada na rua", minutes: 20} }])).toEqual([
    { activity: "Musculação", minutes: 60, date: "2026-10-24", met: 6.0, external_id: "mixed", details: { kind: "strength", title: "Treino", exercises: [{ name: "Exercício", group: "", sets: [] }] } },
    { activity: "Caminhada na rua", minutes: 20, date: "2026-10-24", met: 3.3, external_id: "mixed-cardio", details: { kind: "cardio", title: "Cardio (Caminhada na rua)", distance_km: null, pace: null } },
  ]);
});

it("does not turn cardio-only elapsed time into strength", () => {
  expect(buildNutritionSessions([{ id: "walk", date: "2026-10-24T12:00:00Z", durationSeconds: 3600, logs: [], cardio: {type: "Caminhada na rua", minutes: 25} }])).toEqual([
    { activity: "Caminhada na rua", minutes: 25, date: "2026-10-24", met: 3.3, external_id: "walk", details: { kind: "cardio", title: "Cardio (Caminhada na rua)", distance_km: null, pace: null } },
  ]);
});

it("splits stored combined cardio without duplicating total minutes", () => {
  const sessions = buildNutritionSessions([{id:"combined",date:"2026-10-24T12:00:00Z",logs:[],cardio:{type:"Esteira",minutes:35,baseMinutes:20,combined:[{type:"Bike",minutes:15}]}}]);
  expect(sessions.map(s => [s.activity,s.minutes,s.met,s.external_id])).toEqual([["Esteira",20,3.8,"combined"],["Bike",15,3.8,"combined-cardio-1"]]);
});

it("uses interval minutes for the main modality and ignores zero-duration activities", () => {
  const sessions = buildNutritionSessions([{id:"interval",date:"2026-10-24T12:00:00Z",logs:[],cardio:{type:"HIIT Bike",minutes:30,intervals:[{minutes:10},{minutes:5}],combined:[{type:"Jump",minutes:15},{type:"Dança",minutes:0}]}}]);
  expect(sessions.map(s => [s.activity,s.minutes,s.met])).toEqual([["HIIT Bike",15,10],["Jump",15,10]]);
  expect(buildNutritionSessions([{id:"zero",date:"2026-10-24T12:00:00Z",durationSeconds:0,logs:[{}],cardio:{type:"Bike",minutes:0}}])).toEqual([]);
});

it("describes strength sessions with the sheet title and only the filled sets", () => {
  const [session] = buildNutritionSessions([{
    id: "s1", date: "2026-10-24T12:00:00Z", durationSeconds: 1800, dayId: "A", sheetName: "Hipertrofia",
    logs: [
      { name: "Agachamento livre", group: "Quadríceps", sets: [{ load: "100", reps: "8" }, { load: "", reps: "" }, { load: "105", reps: "6" }] },
      { name: "Leg press", group: "Quadríceps", sets: [{ load: "200", reps: "" }] },
    ],
  }]);
  expect(session?.details).toEqual({
    kind: "strength",
    title: "Treino A (Hipertrofia)",
    exercises: [
      { name: "Agachamento livre", group: "Quadríceps", sets: [{ kg: 100, reps: 8 }, { kg: 105, reps: 6 }] },
      { name: "Leg press", group: "Quadríceps", sets: [{ kg: 200, reps: null }] },
    ],
  });
});

it("sends the muscle group recorded in the log, trimmed, and an empty group when the record has none", () => {
  const [session] = buildNutritionSessions([{
    id: "g1", date: "2026-10-24T12:00:00Z", durationSeconds: 600,
    logs: [
      { name: "Cadeira flexora", group: "  Posteriores  ", sets: [{ load: "60", reps: "10" }] },
      { name: "Panturrilha em pé", sets: [{ load: "40", reps: "12" }] },
    ],
  }]);
  expect(session?.details?.exercises).toEqual([
    { name: "Cadeira flexora", group: "Posteriores", sets: [{ kg: 60, reps: 10 }] },
    { name: "Panturrilha em pé", group: "", sets: [{ kg: 40, reps: 12 }] },
  ]);
});

it("titles strength sessions without a sheet name and reports cardio distance and pace", () => {
  const [strength, run] = buildNutritionSessions([
    { id: "s2", date: "2026-10-24T12:00:00Z", durationSeconds: 1800, dayId: "B", logs: [{ name: "Remada", group: "Costas", sets: [{ load: "40", reps: "12" }] }] },
    { id: "run", date: "2026-10-24T12:00:00Z", logs: [], cardio: { type: "Corrida na rua", minutes: 30, distanceKm: 5 } },
  ]);
  expect(strength?.details?.title).toBe("Treino B");
  expect(run?.details).toEqual({ kind: "cardio", title: "Cardio (Corrida na rua)", distance_km: 5, pace: "6:00/km" });
});

it("reports swimming pace per 100 meters", () => {
  const [swim] = buildNutritionSessions([{ id: "swim", date: "2026-10-24T12:00:00Z", logs: [], cardio: { type: "Natação", minutes: 30, distanceKm: 2 } }]);
  expect(swim?.details).toEqual({ kind: "cardio", title: "Cardio (Natação)", distance_km: 2, pace: "1:30/100m" });
});
