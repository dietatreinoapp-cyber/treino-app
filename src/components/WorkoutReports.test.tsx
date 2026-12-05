import { cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { afterEach,expect,it,vi } from "vitest";
import { HistoryCalendar, SheetVolume } from "./WorkoutReports";
import type { Session } from "@/lib/workout";

afterEach(() => {cleanup();vi.restoreAllMocks();});
const session:Session={id:"session-one",dayId:"A",date:new Date().toISOString(),logs:[{exerciseId:"ex",name:"Supino",group:"Peito",sets:[{load:"40",reps:"8"}],rir:"",note:""}]};
it("lets an administrator edit only the selected student session",async () => {
  const manage=vi.fn().mockResolvedValue(true);
  render(<HistoryCalendar history={[session]} admin onManage={manage}/>);
  fireEvent.click(screen.getByRole("button",{name:"Editar registro session-one"}));
  fireEvent.change(screen.getByLabelText("Supino série 1 repetições"),{target:{value:"12"}});
  fireEvent.click(screen.getByRole("button",{name:"Salvar registro"}));
  await waitFor(() => expect(manage).toHaveBeenCalledWith(session,{...session,logs:[{...session.logs[0],sets:[{load:"40",reps:"12"}]}]}));
});
it("removes only a selected session after confirmation",async () => {
  vi.spyOn(window,"confirm").mockReturnValue(true);
  const manage=vi.fn().mockResolvedValue(true);
  render(<HistoryCalendar history={[session]} admin onManage={manage}/>);
  fireEvent.click(screen.getByRole("button",{name:"Excluir registro session-one"}));
  await waitFor(() => expect(manage).toHaveBeenCalledExactlyOnceWith(session,null));
});
it("does not expose history mutations to students",() => {
  const manage=vi.fn();render(<HistoryCalendar history={[session]} onManage={manage}/>);
  expect(screen.queryByRole("button",{name:"Editar registro session-one"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Excluir registro session-one"})).toBeNull();
});
it("lists every standardized muscle group once in the volume chart, including glutes and calves",() => {
  const sheet={id:"s1",student_id:"st",name:"HIPERTROFIA 1",plan:[{id:"A",weekday:"",title:"Treino A",focus:"Empurrar",exercises:[{id:"e1",name:"Supino",group:"Peito",sets:3,reps:10,rir:"",note:""}]}],active:true};
  render(<SheetVolume sheets={[sheet]}/>);
  expect(screen.getAllByText("Glúteos")).toHaveLength(1);
  expect(screen.getAllByText("Panturrilha")).toHaveLength(1);
  expect(screen.getAllByText("Peito")).toHaveLength(1);
  expect(screen.getAllByText("0 séries").length).toBeGreaterThanOrEqual(8);
});
it("shows set observations and cardio with its note in the history",() => {
  const detailed:Session={...session,cardio:{type:"Esteira",minutes:20,note:"Ritmo leve"},logs:[{exerciseId:"ex",name:"Supino",group:"Peito",rir:"",note:"",sets:[{load:"40",reps:"8",note:"Boa execução"}]}]};
  render(<HistoryCalendar history={[detailed]} />);
  expect(screen.getByText(/Boa execução/)).toBeInTheDocument();
  expect(screen.getByText(/Esteira · 20 min/)).toBeInTheDocument();
  expect(screen.getByText(/Ritmo leve/)).toBeInTheDocument();
});