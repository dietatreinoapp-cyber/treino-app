import { describe, expect, it } from "vitest";
import { newLibraryExercises, type Day } from "./workout";
const day = (names: string[]): Day => ({ id: "A", weekday: "", title: "A", focus: "", exercises: names.map((name, i) => ({ id: String(i), name, group: "peito", sets: 3, reps: 8, rir: "", note: "" })) });
describe("newLibraryExercises", () => {
  it("returns only exercises missing from the library", () => {
    expect(newLibraryExercises([day(["Supino", " supino ", "Crucifixo", ""])], [{ name: "crucifixo", muscle_group: "Peito" }])).toEqual([{ name: "Supino", muscle_group: "Peito" }]);
  });
});
