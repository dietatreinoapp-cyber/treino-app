import { useState } from "react";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ExerciseCard, restFinishedAlert } from "./WorkoutControls";
import type { Exercise, ExerciseLog } from "@/lib/workout";

afterEach(cleanup);

function Harness({edit}: {edit: boolean}) {
  const [ex,setEx] = useState<Exercise>({id:"x",name:"Supino",group:"Peito",sets:1,reps:10,rir:"",note:""});
  const [log,setLog] = useState<ExerciseLog>({exerciseId:"x",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"50",reps:"10"}]});
  return <ExerciseCard ex={ex} index={0} edit={edit} started log={log} last={undefined} onLog={setLog} onChange={patch => setEx(current => ({...current,...patch}))} onMove={() => {}} onRemove={() => {}}/>;
}

it("replaces a default repetition target with 1, 3, 5, 8 or 12 without injecting digits", () => {
  render(<Harness edit/>);
  const input=screen.getByLabelText("Meta série 1 exercício 1");
  for (const value of ["1","3","5","8","12"]) {
    fireEvent.change(input,{target:{value:""}});
    expect(input).toHaveValue("");
    fireEvent.change(input,{target:{value}});
    expect(input).toHaveValue(value);
  }
});

it("records performed repetitions below 10 unchanged", () => {
  render(<Harness edit={false}/>);
  const input=screen.getByLabelText("Repetições exercício 1 série 1");
  for (const value of ["1","3","5","8","12"]) {
    fireEvent.change(input,{target:{value}});
    expect(input).toHaveValue(value);
  }
});

it("lets the trainer clear and type the set count without resetting during entry", () => {
  render(<Harness edit/>);
  const input=screen.getByLabelText("Séries exercício 1");
  fireEvent.change(input,{target:{value:""}});
  expect(input).toHaveValue("");
  fireEvent.change(input,{target:{value:"5"}});
  expect(input).toHaveValue("5");
  expect(screen.getByLabelText("Meta série 5 exercício 1")).toBeInTheDocument();
});
it("lets trainers select glutes and calves as exercise groups", () => {
  render(<Harness edit/>);
  const select=screen.getByLabelText("Grupo muscular exercício 1");
  fireEvent.change(select,{target:{value:"Glúteos"}});
  expect(select).toHaveValue("Glúteos");
  fireEvent.change(select,{target:{value:"Panturrilha"}});
  expect(select).toHaveValue("Panturrilha");
});
it("shows 0 as the placeholder for load and repetitions before filling", () => {
  render(<Harness edit={false}/>);
  expect(screen.getByLabelText("Carga exercício 1 série 1")).toHaveAttribute("placeholder","0");
  expect(screen.getByLabelText("Repetições exercício 1 série 1")).toHaveAttribute("placeholder","0");
});
it("uses at least 16px text on per-set observations to avoid sticky iOS zoom", () => {
  render(<Harness edit={false}/>);
  expect(screen.getByLabelText("Observação exercício 1 série 1")).toHaveClass("text-base");
});
it("keeps set number and rep target on one line", () => {
  const { container } = render(<Harness edit={false}/>);
  const label = container.querySelector("div.bg-set-surface > p");
  expect(label?.textContent).toMatch(/Série 1 · .* reps/);
  expect(label).toHaveClass("whitespace-nowrap");
});
it("keeps the 2ª opção switchable without showing its hint line under the exercise name", () => {
  const ex: Exercise = {id:"x",name:"Supino",group:"Peito",sets:1,reps:10,rir:"",note:"",alternative:{name:"Remada baixa neutra",group:"Costas"}};
  const log: ExerciseLog = {exerciseId:"x",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"",reps:""}]};
  render(<ExerciseCard ex={ex} index={0} edit={false} started log={log} last={undefined} onLog={() => {}} onChange={() => {}} onMove={() => {}} onRemove={() => {}}/>);
  expect(screen.queryByText("2ª opção: Remada baixa neutra")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Fazer 2ª opção exercício 1")).toBeInTheDocument();
});

it("offers a demonstration button for the current exercise name", () => {
  render(<Harness edit={false}/>);
  expect(screen.getByLabelText("Ver demonstração de Supino")).toBeInTheDocument();
});

it("rest finish alert does not throw when audio is unavailable", () => {
  expect(() => restFinishedAlert()).not.toThrow();
});it("shows the name of the exercise done last time when it was a substitute", () => {
  const ex: Exercise = {id:"x",name:"Supino",group:"Peito",sets:1,reps:10,rir:"",note:""};
  const log: ExerciseLog = {exerciseId:"x",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"",reps:""}]};
  const last: ExerciseLog = {exerciseId:"x",name:"Crucifixo",originalName:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"20",reps:"12"}]};
  render(<ExerciseCard ex={ex} index={0} edit={false} started log={log} last={last} onLog={() => {}} onChange={() => {}} onMove={() => {}} onRemove={() => {}}/>);
  expect(screen.getByText("última vez (Crucifixo): 20 kg")).toBeInTheDocument();
  expect(screen.getByText("última vez (Crucifixo): 12 reps")).toBeInTheDocument();
});
it("shows plain last-time values when the main exercise was done", () => {
  const ex: Exercise = {id:"x",name:"Supino",group:"Peito",sets:1,reps:10,rir:"",note:""};
  const log: ExerciseLog = {exerciseId:"x",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"",reps:""}]};
  const last: ExerciseLog = {...log,sets:[{load:"50",reps:"8"}]};
  render(<ExerciseCard ex={ex} index={0} edit={false} started log={log} last={last} onLog={() => {}} onChange={() => {}} onMove={() => {}} onRemove={() => {}}/>);
  expect(screen.getByText("última vez: 50 kg")).toBeInTheDocument();
});

it("applies one repetition target to every set at once", () => {
  render(<Harness edit/>);
  fireEvent.change(screen.getByLabelText("Séries exercício 1"),{target:{value:"3"}});
  fireEvent.change(screen.getByLabelText("Repetição em massa exercício 1"),{target:{value:"10-12"}});
  fireEvent.click(screen.getByRole("button",{name:"Aplicar em todas"}));
  for (const n of [1,2,3]) expect(screen.getByLabelText(`Meta série ${n} exercício 1`)).toHaveValue("10-12");
});

it("renders bi-set numbering, badge, and execution hint", () => {
  const ex: Exercise = {id:"x",name:"Supino reto",group:"Peito",sets:1,reps:10,rir:"",note:"",biset:"b1"};
  const log: ExerciseLog = {exerciseId:"x",name:"Supino reto",group:"Peito",rir:"",note:"",sets:[{load:"",reps:""}]};
  render(<ExerciseCard ex={ex} index={0} slotLabel="01A" bisetRole="first" partnerName="Crucifixo" edit={false} started log={log} last={undefined} onLog={() => {}} onChange={() => {}} onMove={() => {}} onRemove={() => {}}/>);
  expect(screen.getByText("01A")).toBeInTheDocument();
  expect(screen.getByText("Bi-set")).toBeInTheDocument();
  expect(screen.getByText(/siga direto para/i)).toBeInTheDocument();
});
