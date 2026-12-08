import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TrainerManagement, type Student } from "./TrainerManagement";
import { defaultPlan } from "@/lib/workout";

const { rpc, range, changeAccess } = vi.hoisted(() => ({rpc: vi.fn(), range: vi.fn(),changeAccess:vi.fn()}));
vi.mock("@tanstack/react-start",() => ({useServerFn:(fn:unknown) => fn}));
vi.mock("@/lib/student-access.functions",() => ({changeStudentAccess:changeAccess,removeStudent:vi.fn()}));
vi.mock("@/lib/sheet-generator.functions",() => ({generateSheetFromText:vi.fn()}));
vi.mock("@/integrations/supabase/client", () => {
  const empty = async () => ({ data: [] as unknown[], error: null });
  const chain = () => {
    const q = {
      select: () => q,
      eq: () => q,
      or: () => q,
      in: () => q,
      not: () => q,
      order: () => q,
      range,
      then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => empty().then(resolve),
    };
    return q;
  };
  return { supabase: {
    rpc,
    from: (table: string) => table === "pending_training_sheets"
      ? { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) }
      : chain(),
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    removeChannel: async () => {},
  } };
});
const students: Student[] = [
  {email:"one@example.test",nickname:"Aluno Um",user_id:"one",registered:true,active:true},
  {email:"two@example.test",nickname:"Aluno Dois",user_id:"two",registered:true,active:true},
  {email:"new@example.test",nickname:"Novo Aluno",user_id:null,registered:false,active:true},
];
afterEach(() => {cleanup();vi.resetAllMocks();});

it("blocks only the selected student's email", async () => {
  changeAccess.mockResolvedValue({ok:true});
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<TrainerManagement view="alunos" students={students} trainerId="trainer" onRefresh={refresh} onStudent={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Mais ações one@example.test"}));
  fireEvent.click(screen.getByRole("menuitem",{name:"Bloquear one@example.test"}));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(changeAccess).toHaveBeenCalledExactlyOnceWith({data:{email:"one@example.test",enabled:false}});
  expect(students[1]?.active).toBe(true);
});

it("saves a nickname without changing the student's active status", async () => {
  rpc.mockResolvedValue({data:null,error:null});
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<TrainerManagement view="alunos" students={students} trainerId="trainer" onRefresh={refresh} onStudent={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Mais ações one@example.test"}));
  fireEvent.click(screen.getByRole("menuitem",{name:"Editar nome"}));
  fireEvent.change(screen.getByLabelText("Nome de one@example.test"),{target:{value:"Jorge"}});
  fireEvent.click(screen.getByRole("button",{name:"Salvar nome"}));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(rpc).toHaveBeenCalledExactlyOnceWith("manage_student_access",{student_email:"one@example.test",student_nickname:"Jorge"});
});

it("assigns prescriptions to a new email without requiring an auth account", async () => {
  const source = defaultPlan();
  range.mockResolvedValue({data:[{id:"sheet",student_id:"one",name:"Treino salvo",plan:source,active:true,created_at:"",updated_at:""}],error:null});
  rpc.mockResolvedValue({data:false,error:null});
  const onStudent = vi.fn();
  render(<TrainerManagement view="biblioteca" students={students} trainerId="trainer" onRefresh={async () => {}} onStudent={onStudent}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Mais ações Treino salvo"}));
  fireEvent.click(screen.getByRole("menuitem",{name:"Duplicar para aluno"}));
  fireEvent.change(screen.getByLabelText("Aluno de destino"),{target:{value:"new@example.test"}});
  fireEvent.click(screen.getByRole("button",{name:"Salvar cópia"}));
  await waitFor(() => expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls[0]?.[0]).toBe("assign_training_sheet");
  const payload = rpc.mock.calls[0]?.[1];
  expect(payload.student_email).toBe("new@example.test");
  expect(payload.sheet_plan).toHaveLength(5);
  expect(payload.sheet_plan[0].exercises[0].id).not.toBe(source[0]?.exercises[0]?.id);
  expect(onStudent).not.toHaveBeenCalled();
});