import { describe, it, expect } from "vitest";
import { newSetLog } from "./workout";
import { lastExerciseLog, lastLog, type Exercise, type ExerciseLog, type Session } from "./workout";
import { recordedCardio, MUSCLE_GROUPS, normalizeMuscleGroup, draftLogs, draftStartedAt, draftCardio, workoutDuration, elapsedWorkoutSeconds, formatDuration, appendWorkoutDay, removeWorkoutDay, suggestion, weeklyVolume, defaultPlan, canEditStructure, canRecordWorkout, duplicatePlan, prescription, repetitionTargets, volumeLoad, CARDIO_TYPES } from "./workout";

const log = (rir: string, reps = "10") => ({ exerciseId: "x", name: "x", group: "g", rir, note: "", sets: [{ load: "40", reps }, { load: "40", reps }] });
describe("exercise-specific previous performance", () => {
  const exercise: Exercise = {id:"slot-last",name:"Cadeira extensora",group:"Quadríceps",sets:1,reps:12,rir:"",note:""};
  const entry = (exerciseId: string, name: string, load: string, reps: string): ExerciseLog => ({exerciseId,name,group:"Quadríceps",rir:"",note:"",sets:[{load,reps}]});
  const session = (date: string, dayId: string, logs: ExerciseLog[]): Session => ({id:date,date,dayId,sheetId:date,logs});
  const history = [
    session("2026-11-23T10:00:00Z","A",[entry("first","Leg press","200","8"),entry("slot-last","Agachamento livre","100","6")]),
    session("2026-11-20T10:00:00Z","B",[entry("other-slot","Cadeira extensora","45","12"),entry("last-b","Stiff","80","10")]),
  ];
  it("does not reuse squat performance after replacing it with leg extension in the same slot", () => {
    expect(lastExerciseLog(history.slice(0,1),exercise)).toBeUndefined();
  });
  it("finds leg extension across other sheets, workout letters and exercise positions", () => {
    expect(lastExerciseLog(history,exercise)?.sets).toEqual([{load:"45",reps:"12"}]);
  });
  it("returns the newest matching exercise even when an older entry has the current slot ID", () => {
    const older=session("2026-11-10T10:00:00Z","A",[entry("slot-last","Cadeira extensora","30","10")]);
    expect(lastExerciseLog([older,...history],exercise)?.sets).toEqual([{load:"45",reps:"12"}]);
  });
  it("keeps previous performance empty for a never-performed exercise", () => {
    expect(lastExerciseLog(history,{...exercise,name:"Afundo"})).toBeUndefined();
  });
  it("normalizes letter case and repeated spaces without merging different movements", () => {
    expect(lastLog(history,"  CADEIRA   EXTENSORA  ")?.sets).toEqual([{load:"45",reps:"12"}]);
    expect(lastLog(history,"Cadeira flexora")).toBeUndefined();
    expect(lastLog(history," ")).toBeUndefined();
  });
  it("retains repetition-only history and skips newer empty logs", () => {
    const h=[session("2026-11-23T10:00:00Z","A",[entry("slot-last","Cadeira extensora","","")]),session("2026-11-20T10:00:00Z","B",[entry("other","Cadeira extensora","","15")])];
    expect(lastExerciseLog(h,exercise)?.sets).toEqual([{load:"",reps:"15"}]);
  });
});
it("initializes performed repetitions at 0 for each new set", () => {
  expect(newSetLog()).toEqual({load:"",reps:""});
  const first=newSetLog();
  first.reps="8";
  expect(newSetLog().reps).toBe("");
});
it("offers Lutas as a cardio modality", () => {
  expect(CARDIO_TYPES).toContain("Lutas");
});

it("records manually entered cardio minutes without legacy stopwatch overrides", () => {
  expect(recordedCardio({type:"Esteira",minutes:20,note:"Ritmo leve",startedAt:"2026-10-08T16:00:00Z",durationSeconds:90})).toEqual({type:"Esteira",minutes:20,note:"Ritmo leve"});
  expect(recordedCardio({type:"Esteira",minutes:0,durationSeconds:120})).toBeUndefined();
});

it("includes glutes and calves in the standardized muscle groups", () => {
  expect(MUSCLE_GROUPS).toContain("Glúteos");
  expect(MUSCLE_GROUPS).toContain("Panturrilha");
});
it("merges case, accent, whitespace and plural muscle variants into one volume row", () => {
  const plan=defaultPlan().slice(0,2).map((day,i) => ({...day,exercises:[{...day.exercises[0],id:"x",name:"x",reps:10,rir:"",note:"",group:i ? " gluteos " : "Glúteos",sets:i ? 4 : 3}]}));
  expect(weeklyVolume(plan)).toEqual([{group:"Glúteos",sets:7,freq:2}]);
  expect(normalizeMuscleGroup(" PANTURRILHAS ")).toBe("Panturrilha");
  expect(normalizeMuscleGroup("quadriceps")).toBe("Quadríceps");
});
it("records workout duration from start to finish including time across a reload", () => {
  expect(workoutDuration("2026-10-08T16:00:00Z","2026-10-08T16:23:45Z")).toBe(1425);
  expect(formatDuration(1425)).toBe("00:23:45");
  expect(workoutDuration("2026-10-08T16:00:00Z","2026-10-08T16:59:59Z")).toBe(3599);
});
it("counts at most 60 minutes when the student forgets to finish", () => {
  expect(workoutDuration("2026-10-08T16:00:00Z","2026-10-08T17:02:03Z")).toBe(3600);
  expect(workoutDuration("2026-10-08T16:00:00Z","2026-10-08T21:00:00Z")).toBe(3600);
});
it("keeps the on-screen timer counting past 60 minutes", () => {
  expect(elapsedWorkoutSeconds("2026-10-08T16:00:00Z","2026-10-08T17:15:00Z")).toBe(4500);
});
it("preserves legacy draft logs and restores the starting time of new drafts", () => {
  const logs=[log("")];
  expect(draftLogs(logs)).toEqual(logs);
  expect(draftStartedAt(logs)).toBeUndefined();
  const draft={logs,startedAt:"2026-10-08T16:00:00Z"};
  expect(draftLogs(draft)).toEqual(logs);
  expect(draftStartedAt(draft)).toBe("2026-10-08T16:00:00Z");
});
it("carries cardio with its observation through draft helpers", () => {
  expect(draftCardio([log("")])).toBeUndefined();
  expect(draftCardio(undefined)).toBeUndefined();
  expect(draftCardio({logs:[log("")],startedAt:"2026-10-08T16:00:00Z",cardio:{type:"Esteira",minutes:20,note:"Ritmo leve"}})).toEqual({type:"Esteira",minutes:20,note:"Ritmo leve"});
});

it("supports more than five workouts with unique identifiers", () => {
  const original = defaultPlan();
  const expanded = appendWorkoutDay(appendWorkoutDay(original));
  expect(expanded).toHaveLength(7);
  expect(expanded.map(day => day.id)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
  expect(original).toHaveLength(5);
});

it("allows fewer than five workouts without removing the final day", () => {
  const reduced = removeWorkoutDay(removeWorkoutDay(defaultPlan(), "E"), "D");
  expect(reduced.map(day => day.id)).toEqual(["A", "B", "C"]);
  const only = reduced.slice(0, 1);
  expect(removeWorkoutDay(only, "A")).toHaveLength(1);
  expect(appendWorkoutDay(reduced).map(day => day.id)).toEqual(["A", "B", "C", "D"]);
});

describe("progressão", () => {
  it("sobe 2,5 kg com todas reps e RIR 2", () => expect(suggestion(log("2"), 10)).toBe("Subir para 42.5 kg"));
  it("mantém com RIR 1", () => expect(suggestion(log("1"), 10)).toBe("Manter 40 kg"));
  it("mantém se faltou repetição", () => expect(suggestion(log("2", "8"), 10)).toBe("Manter 40 kg"));
});

it("volume semanal de quadríceps da planilha = 12", () => {
  expect(weeklyVolume(defaultPlan()).find((g) => g.group === "Quadríceps")?.sets).toBe(12);
});

it("only the trainer role may edit workout structure", () => {
  expect(canEditStructure("admin")).toBe(true);
  expect(canEditStructure("student")).toBe(false);
  expect(canEditStructure(undefined)).toBe(false);
  expect(canEditStructure("CaioCorrea")).toBe(false);
});

it("supports different repetition ranges for each set", () => {
  const exercise = { id: "x", name: "Remada", group: "Costas", sets: 3, reps: 12, rir: "", note: "", targets: ["12", "12", "5-9"] };
  expect(prescription(exercise)).toBe("2x12 + 1x5-9");
  expect(repetitionTargets(exercise)).toEqual(["12", "12", "5-9"]);
});

it("preserves total load volume of the performed workout", () => {
  expect(volumeLoad([{ ...log(""), sets: [{load: "50", reps: "8"}, {load: "50", reps: "8"}, {load: "40", reps: "10"}] }])).toBe(1200);
});

it("allows clearing a repetition target before entering any number", () => {
  const exercise = defaultPlan()[0]?.exercises[0];
  if (!exercise) throw new Error("Missing default exercise");
  expect(repetitionTargets({...exercise, targets: [""]})[0]).toBe("");
  for (const reps of ["1", "3", "5", "8", "12"]) {
    expect(repetitionTargets({...exercise, targets: [reps]})[0]).toBe(reps);
  }
});

it("blocked students cannot record even on an active sheet", () => {
  expect(canRecordWorkout(true, false, true)).toBe(false);
  expect(canRecordWorkout(true, true, true)).toBe(true);
});

it("students cannot record another student's sheet or an inactive sheet", () => {
  expect(canRecordWorkout(false, true, true)).toBe(false);
  expect(canRecordWorkout(true, true, false)).toBe(false);
});

it("duplicates prescriptions with independent IDs and arrays, without modifying the source", () => {
  const source = defaultPlan();
  const exercise = source[0]?.exercises[0];
  if (!exercise) throw new Error("Missing default exercise");
  exercise.targets = ["12", "8", "5"];
  const copy = duplicatePlan(source);
  const copied = copy[0]?.exercises[0];
  expect(copied?.name).toBe(exercise.name);
  expect(copied?.targets).toEqual(["12", "8", "5"]);
  expect(copied?.id).not.toBe(exercise.id);
  if (!copied?.targets) throw new Error("Missing copied targets");
  copied.targets[0] = "1";
  expect(exercise.targets[0]).toBe("12");
});

import { recordedCardio as rc, weeklyCardio as wc } from "./workout";
it("records cardio with distance only and sums weekly distance", () => {
  expect(rc({type:"Corrida",minutes:0,distanceKm:5})).toEqual({type:"Corrida",minutes:0,distanceKm:5});
  const now=new Date("2026-10-09T12:00:00Z");
  expect(wc([{id:"1",dayId:"A",date:"2026-10-08T12:00:00Z",logs:[],cardio:{type:"Bike",minutes:30,distanceKm:10.5}}],now)).toEqual({minutes:30,distanceKm:10.5,sessions:1});
});

import { isWholeSetValue } from "./workout";
it("accepts only whole numbers of at least 1 for load and reps", () => {
  for (const ok of ["","1","12","250"]) expect(isWholeSetValue(ok)).toBe(true);
  for (const bad of ["0","-5","2.5","2,5","abc","05"]) expect(isWholeSetValue(bad)).toBe(false);
});

import { nextWorkoutDay, parseWorkoutDateParam, sheetAndDayForDate, sheetExpired } from "./workout";
it("suggests the next workout after the last one done on the sheet, wrapping around", () => {
  const plan=defaultPlan();
  const s=(dayId:string,date:string) => ({id:dayId+date,dayId,date,logs:[],sheetId:"s1"});
  expect(nextWorkoutDay(plan,[],"s1")).toBe("A");
  expect(nextWorkoutDay(plan,[s("A","2026-10-08T10:00:00Z")],"s1")).toBe("B");
  expect(nextWorkoutDay(plan,[s("A","2026-10-08T10:00:00Z"),s("E","2026-10-09T10:00:00Z")],"s1")).toBe("A");
  expect(nextWorkoutDay(plan,[{...s("C","2026-10-09T10:00:00Z"),sheetId:"other"}],"s1")).toBe("A");
});
it("marks a sheet expired only after its end date", () => {
  expect(sheetExpired("2026-10-08","2026-10-09")).toBe(true);
  expect(sheetExpired("2026-10-09","2026-10-09")).toBe(false);
  expect(sheetExpired(null,"2026-10-09")).toBe(false);
});

it("parses a valid workout date from the query string", () => {
  expect(parseWorkoutDateParam("?date=2026-11-20")).toBe("2026-11-20");
  expect(parseWorkoutDateParam("?date=2026-02-30")).toBe(null);
  expect(parseWorkoutDateParam("")).toBe(null);
});

it("resolves sheet and day from history on the requested date", () => {
  const plan = defaultPlan();
  const sheets = [{ id: "s1", active: true, plan }];
  const history = [{ id: "1", dayId: "B", date: "2026-11-20T15:00:00Z", logs: [], sheetId: "s1" }];
  expect(sheetAndDayForDate(sheets, history, "2026-11-20")).toEqual({ sheetId: "s1", dayId: "B" });
});

it("suggests the next rotation day when there is no session on that date", () => {
  const plan = defaultPlan();
  const sheets = [{ id: "s1", active: true, plan }];
  const history = [{ id: "1", dayId: "A", date: "2026-11-18T10:00:00Z", logs: [], sheetId: "s1" }];
  expect(sheetAndDayForDate(sheets, history, "2026-11-20")).toEqual({ sheetId: "s1", dayId: "B" });
});

import { isPersistedSheetId } from "./workout";
describe("isPersistedSheetId", () => {
  it("treats temporary local ids as unsaved sheets", () => {
    expect(isPersistedSheetId("mv1nnf3k0o8p4")).toBe(false);
    expect(isPersistedSheetId("00000000-0000-4000-8000-0000000000b1")).toBe(true);
  });
});

import { performedExercises, exerciseProgress } from "./workout";
describe("progression", () => {
  const h = [
    { id: "1", dayId: "A", date: "2026-01-01T10:00:00Z", sheetId: "old", logs: [{ exerciseId: "a", name: "Supino reto", group: "peito", rir: "", note: "", sets: [{ load: "40", reps: "10" }, { load: "45", reps: "8" }] }] },
    { id: "2", dayId: "A", date: "2026-02-01T10:00:00Z", sheetId: "new", logs: [{ exerciseId: "b", name: "supino  reto", group: "Peito", rir: "", note: "", sets: [{ load: "50", reps: "12" }] }, { exerciseId: "c", name: "Crucifixo", group: "Peito", rir: "", note: "", sets: [{ load: "", reps: "0" }] }] },
  ];
  it("lists only performed exercises of the group across all sheets", () => {
    expect(performedExercises(h, "Peito")).toEqual(["supino reto"]);
    expect(performedExercises(h, "Costas")).toEqual([]);
  });
  it("tracks max kg and reps per session over time", () => {
    expect(exerciseProgress(h, "Supino reto")).toEqual([{ date: "2026-01-01T10:00:00Z", kg: 45, reps: 10 }, { date: "2026-02-01T10:00:00Z", kg: 50, reps: 12 }]);
  });
});

import { moveWorkoutDay } from "./workout";
describe("moveWorkoutDay", () => {
  const plan = [
    { id: "A", weekday: "", title: "Treino A", focus: "", exercises: [{ id: "e1", name: "Supino", group: "Peito", sets: 3, reps: 10, rir: "", note: "" }] },
    { id: "B", weekday: "", title: "Treino B", focus: "", exercises: [{ id: "e2", name: "Remada", group: "Costas", sets: 3, reps: 10, rir: "", note: "" }] },
    { id: "C", weekday: "", title: "Treino C", focus: "", exercises: [{ id: "e3", name: "Agachamento", group: "Quadríceps", sets: 3, reps: 10, rir: "", note: "" }] },
  ];
  it("moves a day up and relabels ids so content follows the new position", () => {
    const next = moveWorkoutDay(plan, "C", -1);
    expect(next.map(d => d.id)).toEqual(["A", "B", "C"]);
    expect(next[1]!.exercises[0]!.name).toBe("Agachamento");
    expect(next[2]!.exercises[0]!.name).toBe("Remada");
  });
  it("moves the first day down, making its content the new B", () => {
    const next = moveWorkoutDay(plan, "A", 1);
    expect(next.map(d => d.id)).toEqual(["A", "B", "C"]);
    expect(next[0]!.exercises[0]!.name).toBe("Remada");
    expect(next[1]!.exercises[0]!.name).toBe("Supino");
  });
  it("does nothing at the edges or for unknown ids", () => {
    expect(moveWorkoutDay(plan, "A", -1)).toBe(plan);
    expect(moveWorkoutDay(plan, "C", 1)).toBe(plan);
    expect(moveWorkoutDay(plan, "Z", 1)).toBe(plan);
  });
});

import { isLoadValue, parseLoad, applySubstitution, sessionDate, trainingFrequency, monthTitle } from "./workout";
describe("october 2026 updates", () => {
  it("accepts decimal loads with comma or dot", () => {
    expect(isLoadValue("12.5")).toBe(true); expect(isLoadValue("22,5")).toBe(true); expect(isLoadValue("abc")).toBe(false);
    expect(parseLoad("12,5")).toBe(12.5);
  });
  it("records the substitute only in the session", () => {
    const l = applySubstitution({ exerciseId: "1", name: "Supino reto", group: "Peito", sets: [], rir: "", note: "", substitute: { name: "Crucifixo", group: "Peito" } });
    expect(l.name).toBe("Crucifixo"); expect(l.originalName).toBe("Supino reto"); expect(l.substitute).toBeUndefined();
  });
  it("uses the chosen date for retroactive sessions", () => {
    const now = new Date("2026-10-10T15:00:00");
    expect(sessionDate("2026-10-08", now)).toBe(new Date("2026-10-08T12:00:00").toISOString());
    expect(sessionDate("2026-10-10", now)).toBe(now.toISOString());
  });
  it("flags frequency below plan", () => {
    const now = new Date("2026-10-11T20:00:00"); // Sunday
    expect(trainingFrequency([{ id: "a", dayId: "A", date: new Date("2026-10-06T10:00:00").toISOString(), logs: [] }], 5, now)).toMatchObject({ week: 1, onTrack: false });
  });
  it("writes the month preposition in lowercase", () => { expect(monthTitle(new Date(2026, 9, 1))).toBe("Outubro de 2026"); });
});

import { sheetWeek, studentInactive, cardioProgress as cp2 } from "./workout";
describe("trainer status rules", () => {
  it("marks inactive after 7 days without workouts", () => {
    const now = new Date("2026-10-20T12:00:00Z");
    expect(studentInactive([{ id: "1", dayId: "A", date: "2026-10-13T11:00:00Z", logs: [] }], now)).toBe(true);
    expect(studentInactive([{ id: "1", dayId: "A", date: "2026-10-15T12:00:00Z", logs: [] }], now)).toBe(false);
  });
  it("computes sheet week X/Y", () => {
    expect(sheetWeek("2026-10-01", "2026-10-28", new Date("2026-10-09T12:00:00"))).toEqual({ week: 2, total: 4 });
  });
  it("filters cardio progress by modality", () => {
    const h = [{ id: "1", dayId: "A", date: "2026-10-01", logs: [], cardio: { type: "Natação", minutes: 30 } }, { id: "2", dayId: "A", date: "2026-10-02", logs: [], cardio: { type: "Jump", minutes: 20 } }];
    expect(cp2(h, "Jump").map(p => p.minutes)).toEqual([20]);
  });
});

import { cardioWeekProgress, weightProjection } from "./workout";
describe("profile goals", () => {
  it("counts weekly cardio minutes and remaining to goal", () => {
    const now = new Date("2026-10-14T12:00:00");
    const h = [{ id: "1", dayId: "A", date: new Date("2026-10-13T10:00:00").toISOString(), logs: [], cardio: { type: "Jump", minutes: 40 } }, { id: "2", dayId: "A", date: new Date("2026-10-11T10:00:00").toISOString(), logs: [], cardio: { type: "Jump", minutes: 99 } }];
    expect(cardioWeekProgress(h, 150, now)).toEqual({ goal: 150, done: 40, remaining: 110 });
  });
  it("sums extra combined cardio into the weekly volume", () => {
    const now = new Date("2026-10-14T12:00:00");
    const raw = { id: "1", dayId: "A", date: new Date("2026-10-13T10:00:00").toISOString(), logs: [], cardio: { type: "Esteira", minutes: 30, combined: [{ type: "Natação", minutes: 25 }] } };
    const saved = { id: "2", dayId: "A", date: new Date("2026-10-13T11:00:00").toISOString(), logs: [], cardio: { type: "Esteira", minutes: 55, baseMinutes: 30, combined: [{ type: "Natação", minutes: 25 }] } };
    expect(cardioWeekProgress([raw], 150, now).done).toBe(55);
    expect(cardioWeekProgress([saved], 150, now).done).toBe(55);
  });
  it("projects weight by weekly rate", () => {
    const p = weightProjection([{ recorded_on: "2026-10-01", weight_kg: 80 }, { recorded_on: "2026-10-15", weight_kg: 79.5 }], -0.5);
    expect(p[1]).toMatchObject({ expected: 79, onTrack: true });
  });
});
import { duplicateWorkoutDay as dupDay } from "./workout";
it("duplicates training C into a new D with the same exercises and fresh IDs", () => {
  const plan = ["A","B","C"].map(id => ({id, weekday:"", title:"", focus:id, exercises:[{id:`e${id}`,name:`Ex ${id}`,group:"Peito",sets:3,reps:10,rir:"",note:""}]}));
  const out = dupDay(plan, "C");
  expect(out.map(d => d.id)).toEqual(["A","B","C","D"]);
  expect(out[3]!.exercises[0]!.name).toBe("Ex C");
  expect(out[3]!.exercises[0]!.id).not.toBe("eC");
});
import { recordedCardio as rcCombo, setsDoneByGroup as sdg, noticeOccurrence as occ } from "./workout";
it("sums combined cardio and interval blocks into the session total", () => {
  const c = rcCombo({type:"Esteira",minutes:0,distanceKm:2,intervals:[{minutes:5,speed:"10"},{minutes:3,speed:"14"}],combined:[{type:"Bike",minutes:10,distanceKm:4}]});
  expect(c?.minutes).toBe(18);
  expect(c?.distanceKm).toBe(6);
});
it("counts sets done per group for previous and current week", () => {
  const now = new Date("2026-10-14T12:00:00");
  const log = (d:string) => ({id:d,dayId:"A",date:new Date(d).toISOString(),logs:[{exerciseId:"x",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"40",reps:"10"},{load:"40",reps:"8"},{load:"",reps:""}]}]});
  const h = [log("2026-10-13T10:00:00"), log("2026-10-07T10:00:00")];
  expect(sdg(h,0,now).get("Peito")).toBe(2);
  expect(sdg(h,-1,now).get("Peito")).toBe(2);
});
it("weekly notice reappears each week and future notices stay hidden", () => {
  const start = "2026-10-01T09:00:00Z";
  expect(occ(start,"weekly",new Date("2026-10-16T10:00:00Z"))).toBe(Date.parse("2026-10-15T09:00:00Z"));
  expect(occ("2026-12-01T09:00:00Z","none",new Date("2026-10-16T10:00:00Z"))).toBeUndefined();
});

import { personalRecord } from "./workout";
it("PR is the heaviest load ever with its reps", () => {
  const h = [{ date: "2026-01-01", logs: [{ name: "Supino", group: "Peito", sets: [{ load: "100", reps: "8" }, { load: "90", reps: "12" }] }] }, { date: "2026-02-01", logs: [{ name: "supino ", group: "Peito", sets: [{ load: "95", reps: "10" }] }] }] as any;
  expect(personalRecord(h, "Supino")).toEqual({ kg: 100, reps: 8 });
  expect(personalRecord(h, "Remada")).toBeUndefined();
});

import { loadTrend as _loadTrend } from "./workout";
describe("loadTrend", () => {
  const mk = (date: string, kg: string) => ({ id: date, dayId: "a", date, logs: [{ name: "Supino", sets: [{ load: kg, reps: "8" }] }] }) as never;
  it("detecta progressão de carga", () => { expect(_loadTrend([mk("2026-01-01", "50"), mk("2026-01-08", "55")]).status).toBe("up"); });
  it("detecta estagnação", () => { expect(_loadTrend([mk("2026-01-01", "50"), mk("2026-01-08", "50")]).status).toBe("flat"); });
  it("sem histórico suficiente", () => { expect(_loadTrend([mk("2026-01-01", "50")]).status).toBe("none"); });
});

import { exerciseSlots, normalizeBisets, toggleBisetWithNext } from "./workout";
describe("bi-set helpers", () => {
  const base = (): Exercise[] => [
    { id: "1", name: "Supino", group: "Peito", sets: 3, reps: 10, rir: "", note: "" },
    { id: "2", name: "Crucifixo", group: "Peito", sets: 3, reps: 12, rir: "", note: "" },
    { id: "3", name: "Tríceps", group: "Tríceps", sets: 3, reps: 12, rir: "", note: "" },
  ];
  it("vincula, numera como 01A/01B e desvincula um par em bi-set", () => {
    const linked = toggleBisetWithNext(base(), 0);
    expect(linked[0]?.biset).toBeTruthy();
    expect(linked[0]?.biset).toBe(linked[1]?.biset);
    expect(linked[2]?.biset).toBeUndefined();
    expect(exerciseSlots(linked)).toEqual([
      { label: "01A", bisetRole: "first" },
      { label: "01B", bisetRole: "second" },
      { label: "02", bisetRole: null },
    ]);
    const unlinked = toggleBisetWithNext(linked, 0);
    expect(unlinked.every(e => !e.biset)).toBe(true);
  });
  it("remove bi-set órfão quando um exercício do par é excluído", () => {
    const linked = toggleBisetWithNext(base(), 0);
    const remaining = normalizeBisets(linked.filter(e => e.id !== "2"));
    expect(remaining[0]?.biset).toBeUndefined();
    expect(exerciseSlots(remaining)).toEqual([
      { label: "01", bisetRole: null },
      { label: "02", bisetRole: null },
    ]);
  });
});
