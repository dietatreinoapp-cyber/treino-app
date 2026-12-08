import { TEMPLATE_BANK_ID, TEMPLATE_BANK_NAME, MUSCLE_GROUPS, normalizeMuscleGroup } from "@/lib/workout";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { changeStudentAccess, removeStudent } from "@/lib/student-access.functions";
import { Copy, LockKeyhole, Search, UserPlus, UnlockKeyhole, Trash2, Pencil, FolderPlus, Folder, FolderInput, MoreVertical, Plus, LayoutTemplate, Megaphone, ChevronDown, TrendingUp, TrendingDown, Minus, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import type { Sheet } from "@/components/WorkoutReports";
import { loadTrend, duplicatePlan, sheetExpired, sheetWeek, studentInactive, trainingFrequency, type Day, type Session } from "@/lib/workout";
import { NoticeComposer } from "@/components/StudentNotices";
import { SheetGeneratorDialog } from "@/components/SheetGeneratorDialog";
import { trainerOwnedSheetsOrFilter } from "@/lib/trainer-scope";

export type Student = { email: string; user_id: string | null; active: boolean; registered: boolean; nickname: string };

export async function loadStudentDirectory(): Promise<Student[]> {
  const rows: Student[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await supabase.rpc("trainer_student_directory_v2").range(offset, offset + 499);
    if (result.error) throw result.error;
    rows.push(...(result.data ?? []));
    if ((result.data?.length ?? 0) < 500) return rows;
  }
}

export function TrainerManagement({view, students, trainerId, onRefresh, onStudent}: {
  view: "alunos" | "biblioteca"; students: Student[]; trainerId: string;
  onRefresh: () => Promise<void>; onStudent: (id: string, sheetId?: string) => void;
}) {
  const changeAccess=useServerFn(changeStudentAccess);
  const removeFn=useServerFn(removeStudent);
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [editingEmail, setEditingEmail] = useState("");
  const [editingName, setEditingName] = useState("");
  const [search, setSearch] = useState("");
  const [library, setLibrary] = useState<Sheet[]>([]);
  const [studentTab, setStudentTab] = useState<"ativos" | "inativos">("ativos");
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorTarget, setGeneratorTarget] = useState<string>(TEMPLATE_BANK_ID);
  const [folders, setFolders] = useState<{id:string;name:string}[]>([]);
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [renamingFolder, setRenamingFolder] = useState("");
  const [folderName, setFolderName] = useState("");
  const [editingSheet, setEditingSheet] = useState("");
  const [sheetName, setSheetName] = useState("");
  const [folderAction, setFolderAction] = useState<{id:string;mode:"move"|"copy"} | null>(null);
  const [sheetsOf, setSheetsOf] = useState<Student | null>(null);
  const [menuOf, setMenuOf] = useState("");
  const [libraryTab, setLibraryTab] = useState<"fichas" | "exercicios">("fichas");
  const [queued, setQueued] = useState<{id:string;student_email:string;name:string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [name, setName] = useState("");
  const [expired, setExpired] = useState<Set<string>>(new Set());
  const [frequency, setFrequency] = useState<Map<string, ReturnType<typeof trainingFrequency> & { sheetWeek?: { week: number; total: number }; inactive: boolean; trend: ReturnType<typeof loadTrend> }>>(new Map());
  const [adding, setAdding] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [studentMenu, setStudentMenu] = useState("");
  useEffect(() => {
    if (view !== "alunos") return;
    let cancelled = false;
    const rosterIds = students.map(s => s.user_id).filter((id): id is string => Boolean(id));
    const loadFrequency = () => void Promise.all([
      rosterIds.length
        ? supabase.from("user_data").select("user_id,history").in("user_id", rosterIds)
        : Promise.resolve({ data: [] as { user_id: string; history: unknown }[], error: null }),
      supabase.from("training_sheets").select("student_id,plan,starts_on,ends_on").eq("active", true).or(trainerOwnedSheetsOrFilter(trainerId)),
    ]).then(([data, sheets]) => {
      if (cancelled || data?.error || sheets?.error || !data?.data || !sheets?.data) return;
      const active = new Map(sheets.data.map(s => [s.student_id, s]));
      setFrequency(new Map(data.data.map(d => {const h=(d.history ?? []) as unknown as Session[];const sh=active.get(d.user_id);const wk=sheetWeek(sh?.starts_on,sh?.ends_on);return [d.user_id, {...trainingFrequency(h, sh ? (sh.plan as unknown as Day[]).length : 0), ...(wk ? {sheetWeek:wk} : {}), inactive: studentInactive(h), trend: loadTrend(h)}];})));
    }).catch(() => {});
    loadFrequency();
    const channel = supabase.channel(`trainer-frequency-${trainerId}`).on("postgres_changes", {event: "*", schema: "public", table: "user_data"}, loadFrequency).subscribe();
    const timer = window.setInterval(loadFrequency, 60000);
    return () => {cancelled = true; window.clearInterval(timer); void supabase.removeChannel(channel);};
  }, [view, students, trainerId]);
  useEffect(() => {
    if (view !== "alunos") return;
    let cancelled = false;
    void supabase.from("training_sheets").select("student_id,ends_on").eq("active", true).or(trainerOwnedSheetsOrFilter(trainerId)).not("ends_on", "is", null).then(result => {
      if (!cancelled && !result.error) setExpired(new Set(result.data.filter(r => sheetExpired(r.ends_on)).map(r => r.student_id)));
    });
    return () => {cancelled = true;};
  }, [view, students, trainerId]);
  useEffect(() => {
    if (view !== "biblioteca") return;
    let cancelled = false;
    setLoading(true); setFailed(false);
    (async () => {
      const f = await supabase.from("sheet_folders").select("id,name").eq("trainer_id", trainerId).order("name");
      if(!cancelled && !f?.error)setFolders(f?.data ?? []);
      const pending = await supabase.from("pending_training_sheets").select("id,student_email,name").eq("trainer_id", trainerId).order("created_at",{ascending:false});
      if(cancelled)return;
      if(pending.error){setMessage("Não foi possível carregar as fichas pendentes.");setFailed(true);setLoading(false);return;}
      setQueued(pending.data ?? []);
      const rows: Sheet[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await supabase.from("training_sheets").select("*").or(trainerOwnedSheetsOrFilter(trainerId)).order("created_at", {ascending: false}).order("id").range(offset, offset + 499);
        if (cancelled) return;
        if (result.error) {setMessage("Não foi possível carregar a biblioteca."); setFailed(true); setLoading(false); return;}
        rows.push(...(result.data ?? []).map(s => ({...s, plan: s.plan as unknown as Day[], guidelines: s.guidelines as string[][] | null})));
        if ((result.data?.length ?? 0) < 500) break;
      }
      if (!cancelled) {setLibrary(rows); setLoading(false);}
    })();
    return () => {cancelled = true;};
  }, [view, revision, trainerId]);
  const refresh = async () => {await onRefresh();};
  const register = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(""); setFailed(false);
    try {
      const result = await supabase.rpc("register_student", {student_email: email.trim().toLowerCase()});
      if (result.error) throw result.error;
      if (nickname.trim()) {
        const saved = await supabase.rpc("manage_student_access", {student_email: email.trim().toLowerCase(), student_nickname: nickname.trim()});
        if (saved.error) throw saved.error;
      }
      await refresh(); setEmail(""); setNickname(""); setAdding(false); setMessage("Aluno cadastrado. Você já pode atribuir uma ficha pela Biblioteca; ela será disponibilizada após a confirmação da conta. Nenhum e-mail foi enviado.");
    } catch {setMessage("Não foi possível cadastrar o e-mail. Tente novamente."); setFailed(true);}
    finally {setBusy(false);}
  };
  const toggle = async (student: Student) => {
    if (student.user_id === trainerId) return;
    setBusy(true); setMessage(""); setFailed(false);
    try {
      await changeAccess({data:{email:student.email,enabled:!student.active}});
      await refresh(); setMessage(student.active ? "Aluno bloqueado. Os registros anteriores foram preservados." : "Acesso do aluno ativado.");
    } catch {setMessage("Não foi possível alterar o acesso. Tente novamente."); setFailed(true);}
    finally {setBusy(false);}
  };
  const remove = async (student: Student) => {
    if (student.user_id === trainerId || !window.confirm(`Remover ${student.nickname || student.email}? O acesso será encerrado, mas fichas e histórico serão preservados.`)) return;
    setBusy(true); setMessage(""); setFailed(false);
    try { await removeFn({data:{email:student.email}}); await refresh(); setMessage("Aluno removido. Fichas e histórico foram preservados."); }
    catch {setMessage("Não foi possível remover o aluno. Tente novamente."); setFailed(true);}
    finally {setBusy(false);}
  };
  const saveNickname = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(""); setFailed(false);
    try {
      const result = await supabase.rpc("manage_student_access", {student_email: editingEmail, student_nickname: editingName});
      if (result.error) throw result.error;
      await refresh(); setEditingEmail(""); setMessage("Nome atualizado.");
    } catch {setMessage("Não foi possível salvar o nome."); setFailed(true);}
    finally {setBusy(false);}
  };
  const copy = async (event: React.FormEvent) => {
    event.preventDefault();
    const source = library.find(s => s.id === sourceId);
    const target = students.find(s => s.email === targetId);
    if (!source || !target || !name.trim()) return;
    setBusy(true); setMessage(""); setFailed(false);
    try {
      const result = await supabase.rpc("assign_training_sheet", {student_email: target.email, sheet_name: name.trim(), sheet_plan: duplicatePlan(source.plan) as unknown as Json, sheet_guidelines: (source.guidelines ?? null) as unknown as Json});
      if (result.error) throw result.error;
      setMessage(result.data ? "Ficha atribuída ao aluno. A primeira ficha fica ativa; cópias adicionais ficam salvas." : "Ficha preparada para este e-mail. Será liberada quando o aluno confirmar sua conta; nenhum e-mail foi enviado.");
      setSourceId(""); setRevision(r => r + 1);
      if (result.data && target.user_id) onStudent(target.user_id);
    } catch {setMessage("Não foi possível duplicar a ficha. Tente novamente."); setFailed(true);}
    finally {setBusy(false);}
  };
  const needle = search.trim().toLowerCase();
  const isInactive = (s: Student) => s.user_id !== trainerId && (!s.active || Boolean(s.user_id && frequency.get(s.user_id)?.inactive));
  const shownStudents = students.filter(s => `${s.email} ${s.nickname}`.toLowerCase().includes(needle)).filter(s => studentTab === "inativos" ? isInactive(s) : !isInactive(s))
    .sort((a, b) => studentTab === "ativos" ? (frequency.get(b.user_id ?? "")?.week ?? 0) - (frequency.get(a.user_id ?? "")?.week ?? 0) : 0);
  const run = async (fn: () => PromiseLike<{error: unknown}>, ok: string) => {
    setBusy(true); setFailed(false);
    const result = await fn(); setBusy(false);
    if (result.error) {setFailed(true); setMessage("Não foi possível concluir. Tente novamente."); return false;}
    setMessage(ok); setRevision(v => v + 1); return true;
  };
  const createFolder = () => run(() => supabase.from("sheet_folders").insert({name: "Nova pasta", trainer_id: trainerId}), "Pasta criada. Toque no lápis para renomear.");
  const saveFolder = async (e: FormEvent) => {e.preventDefault(); if (await run(() => supabase.from("sheet_folders").update({name: folderName.trim() || "Pasta"}).eq("id", renamingFolder), "Pasta renomeada.")) setRenamingFolder("");};
  const deleteFolder = (id: string) => {if (window.confirm("Excluir esta pasta? As fichas dentro dela não serão apagadas.")) {setFolderFilter("all"); void run(() => supabase.from("sheet_folders").delete().eq("id", id), "Pasta excluída. As fichas foram mantidas.");}};
  const saveSheetName = async (e: FormEvent) => {e.preventDefault(); if (!sheetName.trim()) return; if (await run(() => supabase.from("training_sheets").update({name: sheetName.trim(), updated_at: new Date().toISOString()}).eq("id", editingSheet), "Nome da ficha atualizado.")) setEditingSheet("");};
  const toFolder = async (s: Sheet, folder: string, mode: "move" | "copy") => {
    const folder_id = folder || null;
    const ok = mode === "move"
      ? await run(() => supabase.from("training_sheets").update({folder_id}).eq("id", s.id), "Ficha movida.")
      : await run(() => supabase.from("training_sheets").insert({student_id: s.student_id, trainer_id: trainerId, name: `${s.name} · Cópia`, plan: duplicatePlan(s.plan) as unknown as Json, active: false, guidelines: (s.guidelines ?? null) as unknown as Json, cardio_goal_minutes: s.cardio_goal_minutes ?? null, folder_id}), "Ficha copiada para a pasta.");
    if (ok) setFolderAction(null);
  };
  const deleteLibrarySheet=async (id:string,pending:boolean) => {
    if(!window.confirm("Excluir esta ficha de treino? O histórico será preservado."))return;
    setBusy(true);setFailed(false);
    const result=await supabase.from(pending ? "pending_training_sheets" : "training_sheets").delete().eq("id",id).select("id");
    setBusy(false);if(result.error || !result.data.length){setFailed(true);setMessage("Não foi possível excluir a ficha.");return;}
    setMessage("Ficha excluída. Histórico preservado.");setRevision(r => r+1);
  };
  return <section className="pt-6">
    <h1 className="font-display text-3xl">{view === "alunos" ? "Alunos" : "Biblioteca"}</h1>
    {view !== "alunos" && <nav aria-label="Biblioteca" className="mt-4 grid grid-cols-2 gap-2"><Button variant={libraryTab==="fichas" ? "default" : "secondary"} onClick={() => setLibraryTab("fichas")}>Fichas de treino</Button><Button variant={libraryTab==="exercicios" ? "default" : "secondary"} onClick={() => setLibraryTab("exercicios")}>Biblioteca de exercícios</Button></nav>}
    {message && <p role={failed ? "alert" : "status"} className="mt-4 text-sm text-accent">{message}</p>}
    {view !== "alunos" && libraryTab==="exercicios" ? <ExerciseLibrary/> : view === "alunos" && sheetsOf ? <StudentSheetList student={sheetsOf} sheets={library.filter(x => x.student_id===sheetsOf.user_id)} loading={loading} onBack={() => setSheetsOf(null)} onOpen={id => {if(sheetsOf.user_id)onStudent(sheetsOf.user_id,id);}} onNew={() => {if(sheetsOf.user_id)onStudent(sheetsOf.user_id);}} onGenerate={() => {setGeneratorTarget(sheetsOf.user_id || TEMPLATE_BANK_ID);setGeneratorOpen(true);}}/> : view === "alunos" ? <>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button className="h-12" onClick={() => setAdding(true)}><UserPlus/>Novo aluno</Button>
        <Button variant="secondary" className="h-12" aria-expanded={noticesOpen} onClick={() => setNoticesOpen(o => !o)}><Megaphone size={18}/>Avisos<ChevronDown size={16} className={`transition-transform ${noticesOpen ? "rotate-180" : ""}`}/></Button>
      </div>
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogHeader><DialogTitle className="font-display">Novo aluno</DialogTitle></DialogHeader>
        <form onSubmit={register} className="grid gap-3">
          <label className="block text-sm text-muted-foreground">Nome do aluno (Nickname)<input maxLength={100} aria-label="Nome do novo aluno" className="field mt-2 h-12 w-full" value={nickname} onChange={e => setNickname(e.target.value)}/></label>
          <label className="block text-sm text-muted-foreground">E-mail do novo aluno<input type="email" required maxLength={254} aria-label="E-mail do novo aluno" className="field mt-2 h-12 w-full" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email"/></label>
          <Button className="h-12 w-full" disabled={busy || !email.trim()}><UserPlus/>Cadastrar aluno</Button>
        </form>
      </DialogContent></Dialog>
      {noticesOpen && <div className="mt-3 rounded-lg border border-border/60 bg-card p-4 shadow-sm"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-accent"><Megaphone size={14}/>Mural de avisos</p><NoticeComposer students={students} trainerId={trainerId}/></div>}
      <label className="mt-5 flex items-center gap-2"><Search className="shrink-0 text-muted-foreground" size={18}/><input className="field h-11 w-full" aria-label="Buscar aluno" placeholder="Buscar nome ou e-mail" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <nav aria-label="Situação dos alunos" className="mt-4 grid grid-cols-2 gap-2"><Button variant={studentTab==="ativos" ? "default" : "secondary"} onClick={() => setStudentTab("ativos")}>Ativos ({students.filter(s => !isInactive(s)).length})</Button><Button variant={studentTab==="inativos" ? "default" : "secondary"} onClick={() => setStudentTab("inativos")}>Inativos ({students.filter(isInactive).length})</Button></nav>
      <p className="mt-3 text-xs text-muted-foreground">{studentTab==="ativos" ? "Ordenados por treinos feitos na semana" : "Alunos bloqueados ou sem treinar há 7 dias ou mais"}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{shownStudents.map(s => {
        const self=s.user_id === trainerId, f=s.user_id ? frequency.get(s.user_id) : undefined, isExpired=Boolean(s.user_id && expired.has(s.user_id));
        const badge=self ? {t:"Treinador",c:"bg-secondary text-secondary-foreground"} : !s.active ? {t:"Bloqueado",c:"bg-accent text-accent-foreground"} : !s.registered ? {t:"Aguardando",c:"bg-secondary text-secondary-foreground"} : isExpired ? {t:"Vencido",c:"bg-accent/15 text-accent"} : f?.sheetWeek && f.sheetWeek.total-f.sheetWeek.week<=1 ? {t:"Vencendo",c:"bg-accent/15 text-accent"} : f?.inactive ? {t:"Inativo",c:"bg-accent/15 text-accent"} : {t:"Ativo",c:"bg-success/15 text-success"};
        return <li key={s.email} className="relative flex flex-col rounded-lg border border-border/60 bg-card p-4 shadow-sm">
        <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><h2 className="font-display break-words text-xl leading-tight">{s.nickname || s.email}</h2>{s.nickname && <p className="mt-0.5 break-all text-xs text-muted-foreground">{s.email}</p>}</div>
          <span role="status" className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${badge.c}`}>{badge.t}</span>
          {!self && <Button variant="ghost" size="icon" className="-mr-2 -mt-1 shrink-0" disabled={busy} aria-label={`Mais ações ${s.email}`} aria-expanded={studentMenu===s.email} onClick={() => setStudentMenu(m => m===s.email ? "" : s.email)}><MoreVertical size={18}/></Button>}</div>
        {studentMenu===s.email && <div role="menu" className="absolute right-3 top-12 z-20 w-52 overflow-hidden rounded-lg border border-border/60 bg-popover p-1 text-popover-foreground shadow-lg">{[
          {label:"Editar nome",icon:<Pencil size={15}/>,act:() => {setEditingEmail(s.email);setEditingName(s.nickname);}},
          {label:s.active ? "Bloquear" : "Ativar",aria:`${s.active ? "Bloquear" : "Ativar"} ${s.email}`,icon:s.active ? <LockKeyhole size={15}/> : <UnlockKeyhole size={15}/>,act:() => toggle(s)},
          {label:"Remover",aria:`Remover ${s.email}`,icon:<Trash2 size={15}/>,act:() => remove(s),danger:true},
        ].map(item => <button key={item.label} type="button" role="menuitem" aria-label={item.aria} className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-secondary ${item.danger ? "text-accent" : ""}`} onClick={() => {setStudentMenu("");void item.act();}}>{item.icon}{item.label}</button>)}</div>}
        {!self && <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md bg-secondary/60 px-3 py-2"><p className="text-muted-foreground">Treinos na semana</p><p className="font-display text-lg">{f ? `${f.week}/${f.planned || "-"}` : "-"}</p>{f?.sheetWeek && <p className="text-muted-foreground">Semana {f.sheetWeek.week}/{f.sheetWeek.total}</p>}</div>
          <div className="rounded-md bg-secondary/60 px-3 py-2"><p className="text-muted-foreground">Progressão de carga</p><TrendView trend={f?.trend}/></div>
        </div>}
        {!s.registered && !self && <p className="mt-2 text-xs text-muted-foreground">Aguardando cadastro ou confirmação</p>}
        {isExpired && <p className="mt-2 text-xs font-semibold text-accent">Treino vencido · renove a ficha</p>}
        {editingEmail === s.email && <form className="mt-3 flex flex-wrap gap-2" onSubmit={saveNickname}><input aria-label={`Nome de ${s.email}`} maxLength={100} className="field min-w-0 flex-1" value={editingName} onChange={e => setEditingName(e.target.value)}/><Button disabled={busy}>Salvar nome</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setEditingEmail("")}>Cancelar</Button></form>}
        <div className="mt-auto pt-3">{s.user_id && s.registered && <Button className="w-full" disabled={busy} onClick={() => setSheetsOf(s)}>Ver fichas</Button>}</div>
      </li>;})}</ul>
      {!shownStudents.length && <p className="py-6 text-sm text-muted-foreground">Nenhum aluno encontrado.</p>}
    </> : <>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2"><Search className="shrink-0 text-muted-foreground" size={18}/><input className="field h-11 w-full" aria-label="Buscar treino salvo" placeholder="Buscar ficha ou aluno" value={search} onChange={e => setSearch(e.target.value)}/></label>
        <Button className="h-11 shrink-0" onClick={() => {setGeneratorTarget(TEMPLATE_BANK_ID);setGeneratorOpen(true);}}><Sparkles size={16}/>Gerar ficha por texto</Button>
      </div>
      <div className="-mx-4 mt-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
        <Button size="sm" className="shrink-0 rounded-full" variant={folderFilter==="all" ? "default" : "secondary"} onClick={() => setFolderFilter("all")}>Todas</Button>
        <Button size="sm" className="shrink-0 rounded-full" variant={folderFilter==="" ? "default" : "secondary"} onClick={() => setFolderFilter("")}>Sem pasta</Button>
        <Button size="sm" className="shrink-0 rounded-full" variant={folderFilter==="__models" ? "default" : "secondary"} onClick={() => setFolderFilter("__models")}><LayoutTemplate size={14}/>Treinos modelo</Button>
        {folders.map(f => <Button size="sm" className="shrink-0 rounded-full" key={f.id} variant={folderFilter===f.id ? "default" : "secondary"} onClick={() => setFolderFilter(f.id)}><Folder size={14}/>{f.name}</Button>)}
        <Button size="sm" className="shrink-0 rounded-full" variant="ghost" disabled={busy} onClick={createFolder}><FolderPlus size={16}/>Nova pasta</Button>
      </div>
      {folders.some(f => f.id===folderFilter) && (() => {const f=folders.find(x => x.id===folderFilter)!;return renamingFolder===f.id ? <form className="mt-3 flex flex-wrap gap-2" onSubmit={saveFolder}><input aria-label="Nome da pasta" maxLength={60} className="field h-11 min-w-0 flex-1" value={folderName} onChange={e => setFolderName(e.target.value)}/><Button disabled={busy}>Salvar</Button><Button type="button" variant="ghost" onClick={() => setRenamingFolder("")}>Cancelar</Button></form> : <div className="mt-3 flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => {setRenamingFolder(f.id);setFolderName(f.name);}}><Pencil size={16}/>Renomear pasta</Button><Button variant="secondary" disabled={busy} onClick={() => deleteFolder(f.id)}><Trash2 size={16}/>Excluir pasta</Button></div>;})()}
      {!loading && queued.length>0 && <section className="mt-5 border-b border-border pb-4"><h2 className="font-display text-xl">Aguardando confirmação da conta</h2><ul className="mt-2 space-y-3">{queued.filter(p => `${p.name} ${p.student_email}`.toLowerCase().includes(needle)).map(p => <li key={p.id}><p className="break-words text-sm font-medium">{p.name}</p><p className="break-all text-xs text-muted-foreground">{p.student_email}</p><Button variant="secondary" size="icon" disabled={busy} title="Excluir ficha pendente" aria-label={`Excluir ficha pendente ${p.name}`} onClick={() => deleteLibrarySheet(p.id,true)}><Trash2 size={16}/></Button></li>)}</ul></section>}
      {loading ? <p className="py-8 text-muted-foreground">Carregando fichas…</p> : failed ? <Button variant="secondary" className="mt-4" onClick={() => setRevision(r => r + 1)}>Tentar novamente</Button> : <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{library.filter(s => folderFilter==="all" || (folderFilter==="__models" ? s.student_id===TEMPLATE_BANK_ID : (s.folder_id ?? "")===folderFilter)).filter(s => `${s.name} ${students.find(a => a.user_id === s.student_id)?.email ?? ""}`.toLowerCase().includes(needle)).map(s => <li key={s.id} className={`flex flex-col rounded-lg border border-border/60 bg-card p-4 shadow-sm ${sourceId===s.id || folderAction?.id===s.id ? "sm:col-span-2" : ""}`}>
        {editingSheet===s.id ? <form className="flex flex-wrap gap-2" onSubmit={saveSheetName}><input aria-label="Nome da ficha" maxLength={100} className="field h-11 min-w-0 flex-1" value={sheetName} onChange={e => setSheetName(e.target.value)}/><Button disabled={busy}>Salvar</Button><Button type="button" variant="ghost" onClick={() => setEditingSheet("")}>Cancelar</Button></form> : <div className="relative flex items-start gap-2"><h2 className="font-display min-w-0 flex-1 break-words text-xl leading-tight">{s.name}</h2><Button variant="ghost" size="icon" className="-mr-2 -mt-1 shrink-0" disabled={busy} aria-label={`Mais ações ${s.name}`} aria-expanded={menuOf===s.id} onClick={() => setMenuOf(m => m===s.id ? "" : s.id)}><MoreVertical size={18}/></Button>
          {menuOf===s.id && <div role="menu" className="absolute right-0 top-9 z-20 w-56 overflow-hidden rounded-lg border border-border/60 bg-popover p-1 text-popover-foreground shadow-lg">{[
            {label:"Renomear ficha",icon:<Pencil size={15}/>,act:() => {setEditingSheet(s.id);setSheetName(s.name);}},
            {label:"Duplicar para aluno",icon:<Copy size={15}/>,act:() => {setSourceId(s.id);setName(`${s.name} · Cópia`);setTargetId("");}},
            {label:"Mover",icon:<FolderInput size={15}/>,act:() => setFolderAction({id:s.id,mode:"move"})},
            {label:"Copiar para pasta",icon:<Folder size={15}/>,act:() => setFolderAction({id:s.id,mode:"copy"})},
            {label:"Excluir ficha",icon:<Trash2 size={15}/>,act:() => deleteLibrarySheet(s.id,false),danger:true},
          ].map(item => <button key={item.label} type="button" role="menuitem" className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-secondary ${item.danger ? "text-accent" : ""}`} onClick={() => {setMenuOf("");void item.act();}}>{item.icon}{item.label}</button>)}</div>}</div>}
        {s.folder_id && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Folder size={12}/>{folders.find(f => f.id===s.folder_id)?.name ?? "Pasta"}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">{s.student_id===TEMPLATE_BANK_ID ? <span className="rounded-full bg-accent/15 px-2 py-0.5 font-semibold text-accent">{TEMPLATE_BANK_NAME}</span> : <span className="max-w-full truncate rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary dark:text-foreground">{(() => {const a=students.find(x => x.user_id === s.student_id);return a ? (a.nickname || a.email) : "Aluno";})()}</span>}<span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">{s.active ? "Atual" : "Salva"}</span></div>
        <p className="mt-2 text-xs text-muted-foreground">{s.plan.length} treinos · {s.plan.reduce((n,d) => n+d.exercises.length,0)} exercícios</p>
        <div className="mt-auto pt-3">{s.student_id!==TEMPLATE_BANK_ID && students.some(a => a.user_id===s.student_id) ? <Button className="w-full" disabled={busy} onClick={() => onStudent(s.student_id)}><Pencil size={16}/>Abrir para editar</Button> : <Button variant="secondary" className="w-full" disabled={busy} onClick={() => {setSourceId(s.id);setName(`${s.name} · Cópia`);setTargetId("");}}><Copy size={16}/>Usar com um aluno</Button>}</div>
        {folderAction?.id===s.id && <div className="mt-3 flex flex-wrap items-center gap-2 border-l-2 border-accent pl-4"><span className="text-xs text-muted-foreground">{folderAction.mode==="move" ? "Mover para:" : "Copiar para:"}</span>{[{id:"",name:"Sem pasta"},...folders].map(f => <Button key={f.id || "none"} variant="secondary" disabled={busy || (folderAction.mode==="move" && (s.folder_id ?? "")===f.id)} onClick={() => toFolder(s,f.id,folderAction.mode)}>{f.name}</Button>)}<Button variant="ghost" onClick={() => setFolderAction(null)}>Cancelar</Button></div>}
        {sourceId === s.id && <form className="mt-4 space-y-3 border-l-2 border-accent pl-4" onSubmit={copy}>
          <label className="block text-xs text-muted-foreground">Aluno de destino<select required aria-label="Aluno de destino" className="field mt-1 h-12 w-full" value={targetId} onChange={e => setTargetId(e.target.value)}><option value="">Selecionar aluno</option>{students.filter(a => a.user_id !== trainerId).map(a => <option key={a.email} value={a.email}>{a.nickname ? `${a.nickname} · ` : ""}{a.email}{!a.registered ? " · Aguardando conta" : !a.active ? " · Bloqueado" : ""}</option>)}</select></label>
          <label className="block text-xs text-muted-foreground">Nome da nova ficha<input required aria-label="Nome da nova ficha" className="field mt-1 h-12 w-full" value={name} onChange={e => setName(e.target.value)}/></label>
          <div className="flex flex-wrap gap-2"><Button disabled={busy || !targetId || !name.trim()}><Copy size={16}/>Salvar cópia</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setSourceId("")}>Cancelar</Button></div>
        </form>}
      </li>)}</ul>}
      {!loading && !failed && !library.length && <p className="py-8 text-muted-foreground">Nenhuma ficha salva.</p>}
    </>}
    <SheetGeneratorDialog
      open={generatorOpen}
      onOpenChange={setGeneratorOpen}
      students={students}
      trainerId={trainerId}
      defaultTargetId={generatorTarget}
      onCreated={(sheetId, targetStudentId) => {
        setMessage("Ficha gerada e salva com sucesso.");
        setRevision(r => r + 1);
        if (targetStudentId !== TEMPLATE_BANK_ID) onStudent(targetStudentId, sheetId);
      }}
    />
  </section>;
}

function TrendView({trend}:{trend?: ReturnType<typeof loadTrend> | undefined}) {
  if(!trend || trend.status==="none") return <p className="mt-1 text-muted-foreground">Sem histórico recente</p>;
  const p=trend.points, min=Math.min(...p), max=Math.max(...p), span=max-min || 1;
  const d=p.map((v,i) => `${i===0 ? "M" : "L"}${(i/(p.length-1))*60},${18-((v-min)/span)*16}`).join(" ");
  const tone=trend.status==="up" ? "text-success" : trend.status==="down" ? "text-accent" : "text-muted-foreground";
  const Icon=trend.status==="up" ? TrendingUp : trend.status==="down" ? TrendingDown : Minus;
  return <div className={`mt-1 flex items-center gap-2 ${tone}`}><svg viewBox="0 0 60 20" className="h-5 w-14" aria-hidden><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="flex items-center gap-1 font-semibold"><Icon size={14}/>{trend.status==="up" ? "Progredindo" : trend.status==="down" ? "Caindo" : "Estável"}</span></div>;
}

const GROUP_TONES=["bg-primary/15 text-primary dark:text-foreground","bg-accent/15 text-accent","bg-success/15 text-success","bg-secondary text-secondary-foreground"];
function groupTone(group:string){const i=MUSCLE_GROUPS.findIndex(g => g===group);return i<0 ? GROUP_TONES[3] : GROUP_TONES[i%GROUP_TONES.length];}

export function ExerciseLibrary() {
  const [items,setItems]=useState<{id:string;name:string;muscle_group:string}[]>([]);
  const [group,setGroup]=useState("");
  const [name,setName]=useState("");const [newGroup,setNewGroup]=useState<string>(MUSCLE_GROUPS[0]);
  const [note,setNote]=useState("");
  const [adding,setAdding]=useState(false);
  const load=async () => {const r=await supabase.from("exercise_library").select("id,name,muscle_group").order("name");if(r.error)setNote("Não foi possível carregar a biblioteca.");else setItems(r.data);};
  useEffect(() => {void load();},[]);
  const add=async (e:FormEvent) => {e.preventDefault();const n=name.trim();if(!n)return;
    if(items.some(i => i.name.trim().toLowerCase()===n.toLowerCase())){setNote("Este exercício já está na biblioteca.");return;}
    const r=await supabase.from("exercise_library").insert({name:n,muscle_group:newGroup});
    if(r.error){setNote("Não foi possível salvar o exercício.");return;}setName("");setAdding(false);setNote("Exercício adicionado.");void load();};
  const remove=async (id:string) => {if(!window.confirm("Remover este exercício da biblioteca? As fichas não serão alteradas."))return;
    const r=await supabase.from("exercise_library").delete().eq("id",id);if(r.error){setNote("Não foi possível remover.");return;}void load();};
  const shown=items.filter(i => !group || normalizeMuscleGroup(i.muscle_group)===group);
  return <div className="mt-5">
    <Button className="h-12 w-full" onClick={() => setAdding(true)}><Plus/>Novo exercício</Button>
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogHeader><DialogTitle className="font-display">Novo exercício</DialogTitle></DialogHeader>
      <form onSubmit={add} className="grid gap-3"><label className="text-xs text-muted-foreground">Nome<input aria-label="Nome do exercício" placeholder="Ex.: Supino reto" maxLength={200} autoFocus className="field mt-1 h-12 w-full" value={name} onChange={e => setName(e.target.value)}/></label><label className="text-xs text-muted-foreground">Grupamento muscular<select aria-label="Grupo do novo exercício" className="field mt-1 h-12 w-full" value={newGroup} onChange={e => setNewGroup(e.target.value)}>{MUSCLE_GROUPS.map(g => <option key={g}>{g}</option>)}</select></label>{note && adding && <p role="status" className="text-sm text-accent">{note}</p>}<Button className="h-12" disabled={!name.trim()}>Adicionar</Button></form>
    </DialogContent></Dialog>
    {note && <p role="status" className="mt-3 text-sm text-accent">{note}</p>}
    <label className="mt-4 block text-xs text-muted-foreground">Filtrar por grupamento muscular<select aria-label="Filtrar por grupamento muscular" className="field mt-1 h-12 w-full" value={group} onChange={e => setGroup(e.target.value)}><option value="">Todos</option>{MUSCLE_GROUPS.map(g => <option key={g}>{g}</option>)}</select></label>
    <p className="mt-3 text-xs text-muted-foreground">{shown.length} exercícios</p>
    <ul className="mt-2 space-y-2">{shown.map(i => <li key={i.id} className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-4 py-3 shadow-sm"><div className="min-w-0 flex-1"><p className="break-words font-semibold">{i.name}</p><span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${groupTone(normalizeMuscleGroup(i.muscle_group))}`}>{normalizeMuscleGroup(i.muscle_group) || "Sem grupo"}</span></div><Button variant="ghost" size="icon" aria-label={`Remover ${i.name}`} onClick={() => remove(i.id)}><Trash2 size={16}/></Button></li>)}</ul>
  </div>;
}

function StudentSheetList({student, sheets, loading, onBack, onOpen, onNew, onGenerate}: {student: Student; sheets: Sheet[]; loading: boolean; onBack: () => void; onOpen: (id: string) => void; onNew: () => void; onGenerate: () => void}) {
  const ordered = [...sheets].sort((a, b) => Number(b.active) - Number(a.active));
  return <section className="mt-4">
    <Button variant="ghost" onClick={onBack}>← Voltar para alunos</Button>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display break-words text-2xl">Fichas de {student.nickname || student.email}</h2>
      <Button size="sm" onClick={onGenerate}><Sparkles size={15}/>Gerar ficha por texto</Button>
    </div>
    {loading ? <p className="py-6 text-muted-foreground">Carregando fichas…</p> : !ordered.length ? <div className="py-6"><p className="text-sm text-muted-foreground">Nenhuma ficha cadastrada para este aluno.</p><Button className="mt-3" onClick={onNew}>Abrir área de treinos</Button></div> : <ul className="mt-3 divide-y divide-border">{ordered.map(s => <li key={s.id} className="flex items-center gap-3 py-4">
      <div className="min-w-0 flex-1"><p className="break-words font-semibold">{s.name}</p><p className="mt-1 text-xs text-muted-foreground">{s.active ? "Atual" : "Anterior"} · {s.plan.map(d => d.label || d.id).join(", ")}</p></div>
      <Button variant="secondary" onClick={() => onOpen(s.id)}>Abrir</Button>
    </li>)}</ul>}
  </section>;
}
