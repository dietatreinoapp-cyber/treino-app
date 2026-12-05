import { describe, it, expect } from "vitest";
import { applySubstitution, lastExerciseLog, exerciseProgress, type Exercise, type ExerciseLog, type Session } from "./workout";
const ex: Exercise = { id: "e1", name: "Supino reto", group: "Peito", sets: 1, reps: 10, rir: "", note: "", alternative: { name: "Supino máquina", group: "Peito" } };
describe("2ª opção", () => {
  it("records the alternative when chosen", () => {
    const l = applySubstitution({ exerciseId: "e1", name: "Supino reto", group: "Peito", rir: "", note: "", sets: [{ load: "40", reps: "10" }], useAlternative: true }, ex);
    expect(l).toMatchObject({ name: "Supino máquina", originalName: "Supino reto", alternative: true });
    const h: Session[] = [{ id: "s", dayId: "A", date: "2026-10-01T10:00:00Z", logs: [l] }];
    expect(lastExerciseLog(h, ex)).toBeUndefined();
    expect(lastExerciseLog(h, ex, {...l,useAlternative:true})?.sets).toEqual([{load:"40",reps:"10"}]);
    expect(exerciseProgress(h, "Supino máquina")).toEqual([{ date: "2026-10-01T10:00:00Z", kg: 40, reps: 10 }]);
  });
  it("uses only the chosen substitute and never its original exercise or slot", () => {
    const selection: ExerciseLog={exerciseId:ex.id,name:ex.name,group:ex.group,rir:"",note:"",sets:[],substitute:{name:"Crucifixo",group:"Peito"}};
    const h: Session[]=[{id:"latest",dayId:"A",date:"2026-11-23T10:00:00Z",logs:[{...selection,name:"Supino reto",sets:[{load:"80",reps:"8"}]}]},{id:"older",dayId:"B",date:"2026-11-20T10:00:00Z",logs:[{...selection,exerciseId:"different-slot",name:"Crucifixo",sets:[{load:"20",reps:"12"}]}]}];
    expect(lastExerciseLog(h,ex,selection)?.sets).toEqual([{load:"20",reps:"12"}]);
    expect(lastExerciseLog(h,ex,{...selection,substitute:{name:"",group:"Peito"}})).toBeUndefined();
    expect(lastExerciseLog(h,ex,{...selection,substitute:{name:"Pullover",group:"Peito"}})).toBeUndefined();
  });
});
