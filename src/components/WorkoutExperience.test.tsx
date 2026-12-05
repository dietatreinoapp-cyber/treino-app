import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WorkoutExperience } from "./WorkoutExperience";
import { workoutOnboardingKey } from "./WorkoutOnboarding";
import { defaultPlan } from "@/lib/workout";

const state = vi.hoisted(() => ({ role: "student", send: vi.fn(async () => ({ok:true})), save: vi.fn(), completion: false, references: false, dateDeepLink: false, directory: vi.fn(), selectedStudents: [] as string[] }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/nutrition-webhook.functions", () => ({ sendCompletedWorkout: state.send, syncNutritionHistory: async () => ({ok:true,count:0}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: async () => ({ data: true, error: null }),
  auth: { signOut: vi.fn() },
  from: (table: string) => {
    const plan = defaultPlan();
    const first=plan[0];
    const referencePlan=[{id:"A",weekday:"",title:"A",focus:"Pernas",exercises:[{id:"reused-slot",name:"Cadeira extensora",group:"Quadríceps",sets:1,reps:12,rir:"",note:""},{id:"new-slot",name:"Afundo",group:"Quadríceps",sets:1,reps:12,rir:"",note:""}]}];
    const history=state.references ? [{id:"recent",date:"2026-11-23T10:00:00Z",dayId:"A",logs:[{exerciseId:"reused-slot",name:"Agachamento livre",group:"Quadríceps",rir:"",note:"",sets:[{load:"100",reps:"6"}]}]},{id:"earlier",date:"2026-11-20T10:00:00Z",dayId:"B",logs:[{exerciseId:"different-slot",name:"Cadeira extensora",group:"Quadríceps",rir:"",note:"",sets:[{load:"45",reps:"12"}]}]}] : [];
    const sheetPlan = state.references ? (state.dateDeepLink ? plan : referencePlan) : state.completion && first ? [{...first,exercises:first.exercises.slice(0,1)}] : plan;
    const result = { error: null, data: table === "user_roles" ? { role: state.role } : table === "training_sheets" ? [{ id: "sheet", student_id: "user", name: "Minha ficha", active: true, plan: sheetPlan }] : table === "user_data" ? { history, drafts: {}, history_revision: 0 } : [] };
    const query = { select: () => query, eq: (column: string, value: string) => {if(table === "training_sheets" && column === "student_id")state.selectedStudents.push(value);return query;}, order: () => query, upsert: (value: unknown) => {state.save(value);return query;}, single: async () => ({data:{history_revision:0},error:null}), maybeSingle: async () => result, then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve) };
    return query;
  },
} }));
vi.mock("./TrainerManagement", () => ({ loadStudentDirectory: state.directory, TrainerManagement: () => null }));
vi.mock("./BrandSignature", () => ({ BrandSignature: () => null }));
vi.mock("./ThemeToggle", () => ({ ThemeToggle: () => <button type="button" aria-label="Modo escuro">Tema</button> }));
vi.mock("./StudentNotices", () => ({ NoticeModal: () => null }));
vi.mock("./StudentProfile", () => ({ StudentProfile: () => <div>Dados do perfil</div> }));
vi.mock("./WorkoutControls", async importOriginal => {
  const actual=await importOriginal<typeof import("./WorkoutControls")>();
  return { RestTimer: () => null, WorkoutTimer: () => null, ExerciseCard: (props: Parameters<typeof actual.ExerciseCard>[0]) => state.references ? <actual.ExerciseCard {...props}/> : props.started ? <button onClick={() => props.onLog({...props.log,sets:[{load:"40",reps:"10"}]})}>Registrar série</button> : null };
});
beforeEach(() => { localStorage.setItem(workoutOnboardingKey("user"), "1"); state.directory.mockResolvedValue([{ user_id: "user", email: "user@example.test", active: true, registered: true }, { user_id: "student-2", email: "student@example.test", active: true, registered: true }]); });
afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState({}, "", "/"); state.selectedStudents=[];state.directory.mockReset();state.role = "student"; state.completion=false;state.references=false;state.dateDeepLink=false;state.send.mockReset();state.send.mockResolvedValue({ok:true});state.save.mockClear(); });

it("shows only the selected exercise's prior load and reps and leaves a new exercise without references", async () => {
  state.references=true;
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  fireEvent.click(await screen.findByRole("button",{name:"Iniciar treino A"}));
  fireEvent.click(await screen.findByRole("button",{name:"Abrir exercício 1"}));
  const extension=screen.getByRole("button",{name:"Fechar exercício 1"}).closest("article");
  if(!extension)throw new Error("Missing leg extension card");
  expect(within(extension).getByText(/última vez: 45 kg/)).toBeVisible();
  expect(within(extension).getByText(/última vez: 12 reps/)).toBeVisible();
  expect(within(extension).queryByText(/100 kg/)).not.toBeInTheDocument();
  expect(within(extension).getByRole("textbox",{name:"Carga exercício 1 série 1"})).toHaveValue("");
  fireEvent.click(screen.getByRole("button",{name:"Abrir exercício 2"}));
  const newExercise=screen.getByRole("button",{name:"Fechar exercício 2"}).closest("article");
  if(!newExercise)throw new Error("Missing first-time exercise card");
  expect(within(newExercise).queryByText(/última vez:/)).not.toBeInTheDocument();
  expect(within(newExercise).getByRole("textbox",{name:"Repetições exercício 2 série 1"})).toHaveValue("");
});

it("opens a load progression chart from an expanded exercise card", async () => {
  state.references = true;
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  render(<WorkoutExperience userId="user" email="user@example.test" />);
  fireEvent.click(await screen.findByRole("button", { name: "Iniciar treino A" }));
  fireEvent.click(await screen.findByRole("button", { name: "Abrir exercício 1" }));
  const card = screen.getByRole("button", { name: "Fechar exercício 1" }).closest("article");
  if (!card) throw new Error("Missing exercise card");
  fireEvent.click(within(card).getByRole("button", { name: "Ver evolução da carga" }));
  expect(within(card).getByText(/Evolução da carga/)).toBeVisible();
  expect(within(card).getByRole("button", { name: "Fechar gráfico" })).toBeVisible();
});

it.each(["?email=STUDENT%40example.test", "?alunoId=student-2"])("opens the linked student's active training for a trainer: %s", async search => {
  state.role="admin";
  window.history.replaceState({}, "", `/${search}`);
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  await waitFor(() => expect(screen.getByRole("combobox", {name:"Aluno"})).toHaveValue("student-2"));
  expect(await screen.findByRole("button", {name:"Ficha de treino"})).toBeVisible();
  expect(state.selectedStudents).toEqual(["student-2"]);
  fireEvent.change(screen.getByRole("combobox", {name:"Aluno"}), {target:{value:"user"}});
  await waitFor(() => expect(state.selectedStudents).toEqual(["student-2", "user"]));
});

it("keeps the trainer's own training when the link has no matching student", async () => {
  state.role="admin";
  window.history.replaceState({}, "", "/?alunoId=unknown&email=unknown%40example.test");
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  await waitFor(() => expect(screen.getByRole("combobox", {name:"Aluno"})).toHaveValue("user"));
  expect(state.selectedStudents).toEqual(["user"]);
});

it("ignores student deep links for a logged-in student", async () => {
  window.history.replaceState({}, "", "/?alunoId=student-2");
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  await screen.findByRole("button", {name:"Ficha de treino"});
  expect(state.directory).not.toHaveBeenCalled();
  expect(state.selectedStudents).toEqual(["user"]);
});

it("automatically presents the tutorial after the student's workouts load", async () => {
  localStorage.removeItem(workoutOnboardingKey("user"));
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  expect(await screen.findByRole("dialog")).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name:"Pular"}));
  fireEvent.click(screen.getByRole("button", {name:"Como usar o app"}));
  expect(screen.getByRole("dialog")).toBeVisible();
});

it("opens students directly in Treino without a Perfil tab", async () => {
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  expect(await screen.findByRole("button", { name: "Ficha de treino" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Perfil" })).not.toBeInTheDocument();
});

it("hides the Perfil tab for trainers", async () => {
  state.role = "admin";
  localStorage.removeItem(workoutOnboardingKey("user"));
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  await screen.findByRole("button", { name: "Alunos" });
  expect(screen.queryByRole("button", { name: "Perfil" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Como usar o app" })).not.toBeInTheDocument();
});

it("sends a completion only after saving, not on a draft update", async () => {
  state.completion=true;
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  fireEvent.click(await screen.findByRole("button", {name:"Iniciar treino A"}));
  fireEvent.click(await screen.findByRole("button", {name:"Registrar série"}));
  expect(state.send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", {name:"Finalizar treino A"}));
  fireEvent.click(screen.getByRole("button", {name:/^Finalizar treino$/}));
  await waitFor(() => expect(state.send).toHaveBeenCalledTimes(1), {timeout:2000});
  const saved=state.save.mock.calls.find(([value]) => value.history.length > 0)?.[0];
  expect(saved.history).toHaveLength(1);
  expect(state.send).toHaveBeenCalledWith({data:{sessionId:saved.history[0].id}});
  expect(localStorage.getItem("nutrition-delivery:user")).toBe("[]");
});

it("retries a saved completion on reopening after nutrition delivery failed", async () => {
  state.completion=true;state.send.mockResolvedValue({ok:false});
  const app=render(<WorkoutExperience userId="user" email="user@example.test"/>);
  fireEvent.click(await screen.findByRole("button", {name:"Iniciar treino A"}));
  fireEvent.click(await screen.findByRole("button", {name:"Registrar série"}));
  fireEvent.click(screen.getByRole("button", {name:"Finalizar treino A"}));
  fireEvent.click(screen.getByRole("button", {name:/^Finalizar treino$/}));
  await waitFor(() => expect(state.send).toHaveBeenCalledTimes(1));
  const saved=state.save.mock.calls.find(([value]) => value.history.length > 0)?.[0];
  expect(JSON.parse(localStorage.getItem("nutrition-delivery:user") ?? "[]")).toEqual([saved.history[0].id]);
  app.unmount();state.send.mockResolvedValue({ok:true});
  render(<WorkoutExperience userId="user" email="user@example.test"/>);
  await waitFor(() => expect(state.send).toHaveBeenCalledTimes(2));
  expect(state.send).toHaveBeenLastCalledWith({data:{sessionId:saved.history[0].id}});
  await waitFor(() => expect(localStorage.getItem("nutrition-delivery:user")).toBe("[]"));
});

it("automatically delivers a cardio-only completion after it is saved", async () => {
  render(<WorkoutExperience userId="user" email="user@example.test" embedded/>);
  fireEvent.click(await screen.findByRole("button", {name:"Registrar apenas cardio"}));
  fireEvent.change(await screen.findByRole("combobox", {name:"Modalidade do cardio"}), {target:{value:"Caminhada na rua"}});
  fireEvent.change(screen.getByRole("textbox", {name:"Minutos de cardio"}), {target:{value:"25"}});
  expect(state.send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", {name:"Salvar cardio"}));
  await waitFor(() => expect(state.send).toHaveBeenCalledTimes(1));
  const saved=state.save.mock.calls.find(([value]) => value.history.length > 0)?.[0];
  expect(saved.history[0].logs).toEqual([]);
  expect(saved.history[0].cardio).toMatchObject({type:"Caminhada na rua",minutes:25});
  expect(state.send).toHaveBeenCalledWith({data:{sessionId:saved.history[0].id}});
});

it("keeps the embedded view fixed on the training sheet without tabs or trainer management", async () => {
  state.role="admin";
  render(<WorkoutExperience userId="user" email="user@example.test" embedded/>);
  expect(await screen.findByText("Minha ficha")).toBeVisible();
  expect(screen.queryByText("user@example.test")).not.toBeInTheDocument();
  expect(screen.queryByText("Treinador")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Modo (escuro|claro)/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", {name:"Ficha"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Desativar esta ficha"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Excluir ficha"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Definir como ficha atual"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Nova ficha"})).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", {name:"Abas do treino"})).not.toBeInTheDocument();
  expect(screen.queryByRole("navigation", {name:"Gestão do treinador"})).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", {name:"Aluno"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Progressão"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Histórico"})).not.toBeInTheDocument();
});

it("shows trainer assembly chrome when embedded with trainer mode", async () => {
  state.role = "admin";
  render(<WorkoutExperience userId="user" email="user@example.test" embedded trainer />);
  expect(await screen.findByText("Treinador")).toBeVisible();
  expect(screen.getByRole("navigation", { name: "Gestão do treinador" })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Aluno" })).toBeVisible();
  expect(await screen.findByRole("navigation", { name: "Abas do treino" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Desativar esta ficha" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Sair" })).not.toBeInTheDocument();
});

it("hides student chrome in embedded mode, opens the day from date and initializes workoutDate from URL", async () => {
  state.references = true;
  state.dateDeepLink = true;
  window.history.replaceState({}, "", "/?embed=1&date=2026-11-20");
  render(<WorkoutExperience userId="user" email="user@example.test" embedded/>);
  await screen.findByText("Minha ficha");
  expect(screen.queryByRole("button", { name: "Como usar o app" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Modo (escuro|claro)/ })).not.toBeInTheDocument();
  const dayB = defaultPlan().find(d => d.id === "B");
  expect(await screen.findByRole("heading", { level: 2, name: dayB?.focus ?? "B" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Iniciar treino B" }));
  expect(await screen.findByLabelText("Data do treino")).toHaveValue("2026-11-20");
  state.references = false;
});
