import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {WorkoutGuidelines} from "./WorkoutGuidelines";
import type {Sheet} from "./WorkoutReports";
const {update,eq}=vi.hoisted(() => ({update:vi.fn(),eq:vi.fn()}));
vi.mock("@/integrations/supabase/client",() => ({supabase:{from:() => ({update:(v:unknown) => {update(v);return {eq};}})}}));
afterEach(() => {cleanup();vi.clearAllMocks();});
const current:Sheet={id:"s2",student_id:"u",name:"HIPERTROFIA 2",plan:[],active:true,guidelines:[["Descanso","2 minutos"]]};
const old:Sheet={id:"s1",student_id:"u",name:"HIPERTROFIA 1",plan:[],active:false,guidelines:[["Cadência","Lenta"]]};
it("saves guidelines only on the selected sheet",async () => {
  eq.mockResolvedValue({error:null});const onChange=vi.fn();
  render(<WorkoutGuidelines admin sheet={current} sheets={[current,old]} onChange={onChange}/>);
  fireEvent.click(screen.getByRole("button",{name:"Editar diretrizes"}));
  fireEvent.change(await screen.findByLabelText("Orientação 1"),{target:{value:"3 minutos"}});
  fireEvent.click(screen.getByRole("button",{name:"Salvar diretrizes"}));
  await waitFor(() => expect(eq).toHaveBeenCalledWith("id","s2"));
  expect(update).toHaveBeenCalledWith(expect.objectContaining({guidelines:[["Descanso","3 minutos"]]}));
  expect(screen.getByText("HIPERTROFIA 1 · Anterior")).toBeTruthy();
});
it("does not expose guideline editing to students",() => {
  render(<WorkoutGuidelines admin={false} sheet={current} sheets={[current]} onChange={() => {}}/>);
  expect(screen.getByText("2 minutos")).toBeTruthy();
  expect(screen.queryByRole("button",{name:"Editar diretrizes"})).toBeNull();
});
