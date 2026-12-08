import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { sendCompletedWorkout, syncNutritionHistory } from "@/lib/nutrition-webhook.functions";
import { nutritionDeliveryQueue } from "@/lib/nutrition-delivery";
import { cardioWeekProgress } from "@/lib/workout";
import { Copy, Plus, Pencil, Check, Play, LogOut, Trash2, ArrowUp, ArrowDown, Utensils, Link2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { BrandSignature } from "@/components/BrandSignature";
import { CardioExtras } from "@/components/CardioExtras";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ExerciseCard, RestTimer, WorkoutTimer } from "@/components/WorkoutControls";
import { TEMPLATE_BANK_ID, TEMPLATE_BANK_NAME, newSetLog, newLibraryExercises, isPersistedSheetId, CARDIO_TYPES, type LibraryExercise } from "@/lib/workout";
import { HistoryCalendar, SheetVolume, type Sheet } from "@/components/WorkoutReports";
import { TrainerManagement, loadStudentDirectory, type Student } from "@/components/TrainerManagement";
import { applySubstitution, sessionDate, localDateKey, nextWorkoutDay, parseWorkoutDateParam, sheetAndDayForDate, sheetExpired, workoutDateFromSearch, draftNote, recordedCardio, cardioBaseMinutes, draftCardio, draftLogs, draftStartedAt, workoutDuration, appendWorkoutDay, duplicateWorkoutDay, removeWorkoutDay, moveWorkoutDay, canEditStructure, canRecordWorkout, defaultPlan, selectedExerciseName, lastExerciseLog, personalRecord, newId, exerciseSlots, normalizeBisets, toggleBisetWithNext, type Cardio, type Day, type Exercise, type ExerciseLog, type Session, type WorkoutDraft } from "@/lib/workout";

import { WorkoutGuidelines } from "@/components/WorkoutGuidelines";
import { WorkoutProgress } from "@/components/WorkoutProgress";
import { StudentProfile } from "@/components/StudentProfile";
import { NoticeModal } from "@/components/StudentNotices";
import { WorkoutOnboarding } from "@/components/WorkoutOnboarding";
import { nutritionDiaryUrlFromBrowser } from "@/lib/partner-apps";
import { postTrainingEmbedChromeToParent } from "@/lib/training-embed-chrome";
import { trainerOwnedSheetsOrFilter } from "@/lib/trainer-scope";

type Data = { historyRevision: number; history: Session[]; drafts: Record<string, WorkoutDraft> };
const json = (value: unknown) => value as Json;

const embeddedCard = "box-border min-w-0 max-w-full rounded-lg bg-card p-4";
const framedCard = "rounded-lg border border-border/60 bg-card p-4 shadow-sm";
const embedBound = "box-border min-w-0 w-full max-w-full";

export function WorkoutExperience({userId,email,embedded=false,trainer=false}: {userId: string; email: string; embedded?: boolean; trainer?: boolean}) {
  const [admin,setAdmin] = useState<boolean | null>(null);
  const [students,setStudents] = useState<Student[]>([]);
  const [studentId,setStudentId] = useState(userId);
  const [openSheetId,setOpenSheetId] = useState("");
  const [sheets,setSheets] = useState<Sheet[]>([]);
  const [data,setData] = useState<Data | null>(null);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  const [view,setView] = useState<"perfil" | "treinos" | "alunos" | "biblioteca">("treinos");
  const [accessActive,setAccessActive] = useState(false);
  // Student diary embed stays locked to the sheet; trainer embed keeps full assembly chrome inside the iframe.
  const studentEmbed = embedded && (!trainer || admin === false);
  const trainerEmbed = embedded && trainer && admin === true;
  const shellWidth = studentEmbed || trainerEmbed
    ? "max-w-none w-full"
    : admin && (view === "alunos" || view === "biblioteca")
      ? "max-w-7xl"
      : admin
        ? "max-w-5xl"
        : "max-w-3xl";
  const contentLayout = studentEmbed ? "workout-embed-gutter pb-24 pt-2" : `mx-auto ${shellWidth} px-4 pb-32 pt-6 sm:px-6`;
  const nutritionDiaryUrl = nutritionDiaryUrlFromBrowser();
  const deepLinkResolvedFor = useRef<string | null>(null);
  const [ownName,setOwnName]=useState("");
  useEffect(() => {let off=false;void supabase.from("student_access").select("nickname").eq("user_id",userId).maybeSingle().then(r => {if(!off)setOwnName(r.data?.nickname?.trim() ?? "");});return () => {off=true;};},[userId]);
  const shownStudent=students.find(s => s.user_id===studentId);
  const headerName=(admin ? shownStudent?.nickname || (shownStudent ? shownStudent.email.split("@")[0] : "") : "") || ownName || email.split("@")[0];
  const refreshStudents = async () => {setStudents(await loadStudentDirectory());};
  useEffect(() => {
    let cancelled=false;
    (async () => {
      const role = await supabase.from("user_roles").select("role").eq("user_id",userId).maybeSingle();
      if(role.error) {setError("Não foi possível verificar seu acesso. Recarregue a página.");return;}
      const trainer=canEditStructure(role.data?.role);
      if(cancelled)return;
      if(admin===null)setView("treinos");
      if(trainer) {
        try {
          const rows=await loadStudentDirectory();
          if(cancelled)return;
          setStudents(rows);
          if(deepLinkResolvedFor.current!==userId) {
            const params=new URLSearchParams(window.location.search);
            const linkedId=params.get("alunoId")?.trim();
            const linkedEmail=params.get("email")?.trim().toLowerCase();
            const registered=rows.filter(student => student.registered && student.user_id);
            const linkedStudent=(linkedId ? registered.find(student => student.user_id===linkedId) : undefined)
              ?? (linkedEmail ? registered.find(student => student.email.trim().toLowerCase()===linkedEmail) : undefined);
            if(linkedStudent?.user_id) {
              setStudentId(linkedStudent.user_id);
              setOpenSheetId("");
              setView("treinos");
            }
            deepLinkResolvedFor.current=userId;
          }
        } catch {if(!cancelled)setError("Não foi possível carregar os alunos.");}
      }
      if(!cancelled)setAdmin(trainer);
    })();
    return () => {cancelled=true;};
  },[userId,revision]);
  useEffect(() => {
    let cancelled=false;
    const check=async () => {
      const result=await supabase.rpc("student_can_train");
      if(!cancelled)setAccessActive(!result.error && result.data === true);
    };
    void check();
    const timer=setInterval(check,15000);
    window.addEventListener("focus",check);
    return () => {cancelled=true;clearInterval(timer);window.removeEventListener("focus",check);};
  },[userId]);
  useEffect(() => {
    if(admin===null)return;
    let cancelled=false;
    setData(null);setError("");
    (async () => {
      const [sheetResult, dataResult]=await Promise.all([
        supabase.from("training_sheets").select("*").eq("student_id",studentId).order("created_at",{ascending:false}),
        supabase.from("user_data").select("*").eq("user_id",studentId).maybeSingle(),
      ]);
      if(cancelled)return;
      if(sheetResult.error || dataResult.error){setError("Não foi possível carregar os treinos. Tente novamente.");return;}
      let rows=sheetResult.data ?? [];
      if(cancelled)return;
      setSheets(rows.map(s => ({...s,plan:s.plan as unknown as Day[],guidelines:s.guidelines as string[][] | null})));
      const row=dataResult.data;
      setData({historyRevision:row?.history_revision ?? 0,history:(row?.history ?? []) as unknown as Session[],drafts:(row?.drafts ?? {}) as unknown as Data["drafts"]});
    })();
    return () => {cancelled=true;};
  },[admin,studentId,revision]);
  return <div className={`workout-shell ${studentEmbed ? "workout-shell--embedded workout-embed-bound min-h-full" : "min-h-screen"}`}>
    {!studentEmbed && <header className={`mx-auto ${shellWidth} px-4 pt-6 sm:px-6`}><div className="mb-3 flex flex-wrap items-center justify-between gap-2">{!embedded && <a href={nutritionDiaryUrl} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"><Utensils size={14}/>Voltar à Dieta</a>}{admin===false && data!==null && <div className="flex items-center gap-1"><WorkoutOnboarding key={userId} userId={userId} embedded={embedded}><NoticeModal userId={userId}/></WorkoutOnboarding><ThemeToggle/></div>}</div>{admin===false && !embedded && <MondayCheckinReminder nutritionDiaryUrl={nutritionDiaryUrl}/>}{!embedded && <div className="mb-5"><BrandSignature name={headerName}/></div>}
      {(!embedded || (trainer && admin)) && <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="min-w-0"><p className="truncate text-xs text-muted-foreground">{email}</p><p className="mt-1 text-xs text-accent">{admin ? "Treinador" : "Aluno"}</p></div><div className="flex">{!(admin===false && data!==null) && <ThemeToggle/>}{!embedded && <Button variant="ghost" size="icon" title="Sair" aria-label="Sair" onClick={() => supabase.auth.signOut()}><LogOut/></Button>}</div></div>}
      {admin!==null && !studentEmbed && <><nav aria-label={admin ? "Gestão do treinador" : "Navegação do aluno"} className={`mt-5 grid gap-2 ${admin ? "grid-cols-3" : "grid-cols-1"}`}>{(admin ? [["treinos","Treino"],["alunos","Alunos"],["biblioteca","Biblioteca"]] as const : [["treinos","Treino"]] as const).map(([key,label]) => <Button key={key} variant={view===key ? "default" : "secondary"} onClick={() => setView(key)}>{label}</Button>)}</nav>{admin && (view==="treinos" || view==="perfil") && <label className="mt-5 block text-xs text-muted-foreground">Aluno<select aria-label="Aluno" className="field mt-2 h-12 w-full" value={studentId} onChange={e => setStudentId(e.target.value)}>{students.filter(s => s.user_id && s.registered).map(s => <option value={s.user_id ?? ""} key={s.email}>{s.nickname ? `${s.nickname} · ` : ""}{s.email}{s.user_id===userId ? " · Meu treino" : !s.active ? " · Bloqueado" : ""}</option>)}<option value={TEMPLATE_BANK_ID}>{TEMPLATE_BANK_NAME} · Modelos</option></select></label>}</>}
    </header>}
    <main className={`${contentLayout}${studentEmbed ? " workout-embed-copy" : ""}`}>{error ? <div role="alert"><p className="text-sm text-accent">{error}</p><Button variant="secondary" className="mt-4" onClick={() => setRevision(r => r+1)}>Tentar novamente</Button></div> : admin && (view==="alunos" || view==="biblioteca") ? <TrainerManagement key={userId} view={view} students={students} trainerId={userId} onRefresh={refreshStudents} onStudent={(id,sheet) => {setStudentId(id);setOpenSheetId(sheet ?? "");setRevision(r => r+1);setView("treinos");}}/> : admin===null || !data ? <p className="py-10 text-muted-foreground">Carregando seus treinos…</p> : <>{!admin && !accessActive && !studentEmbed && <p role="alert" className="mb-5 border-l-2 border-accent pl-3 text-sm text-accent">Acesso ao treino bloqueado ou não liberado. Fale com seu treinador. Seus registros anteriores permanecem disponíveis.</p>}{!sheets.length ? view==="perfil" ? <><h1 className="font-display mb-5 text-3xl">Perfil</h1><StudentProfile studentId={studentId} admin={admin} own={userId===studentId} writable={userId===studentId && accessActive} history={data.history} cardioGoal={undefined}/></> : <><h1 className="font-display text-3xl">Seus treinos</h1><p className="mt-4 text-muted-foreground">Aguardando sua ficha de treino do treinador.</p>{admin && <Button className="mt-4" onClick={async () => {const result=await supabase.from("training_sheets").insert({student_id:studentId,trainer_id:userId,plan:json(defaultPlan())});if(result.error)setError("Não foi possível criar a ficha.");else setRevision(r => r+1);}}><Plus/>Nova ficha</Button>}</> : <Training key={`${userId}:${studentId}:${revision}`} userId={userId} studentId={studentId} admin={admin} embedded={studentEmbed} showProfile={view==="perfil"} accessActive={accessActive} preferredSheetId={openSheetId} initialSheets={sheets} initial={data} onDeleted={() => setRevision(r => r+1)}/>}</>}</main>
  </div>;
}

function MondayCheckinReminder({ nutritionDiaryUrl }: { nutritionDiaryUrl: string }) {
  const weekday = new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",weekday:"short"}).format(new Date());
  if (weekday !== "Mon") return null;
  return <a href={nutritionDiaryUrl} className="mb-4 flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"><span aria-hidden>📅</span><span>Hoje é dia de feedback semanal! Lembre-se de abrir o app de nutrição para enviar seu peso e check-in.</span></a>;
}

function Training({userId,studentId,admin,embedded=false,showProfile,accessActive,preferredSheetId,initialSheets,initial,onDeleted}: {userId:string;studentId:string;admin:boolean;embedded?:boolean;showProfile:boolean;accessActive:boolean;preferredSheetId?:string;initialSheets:Sheet[];initial:Data;onDeleted:()=>void}) {
  const sendWorkout=useServerFn(sendCompletedWorkout);
  const deliveriesInFlight=useRef(new Set<string>());
  const saveInFlight=useRef<Promise<unknown>>(Promise.resolve());
  const finishing=useRef(false);
  const retryNutrition=async () => {
    if(userId!==studentId)return;
    const queue=nutritionDeliveryQueue(userId,window.localStorage);
    for(const sessionId of queue.read()) {
      if(deliveriesInFlight.current.has(sessionId))continue;
      deliveriesInFlight.current.add(sessionId);
      setNutritionStatus("Treino salvo. Enviando para a nutrição…");
      try {
        const result=await sendWorkout({data:{sessionId}});
        if(result.ok)queue.remove(sessionId);
      } catch { /* Keep the saved identifier for the next attempt. */ }
      finally { deliveriesInFlight.current.delete(sessionId); }
    }
    setNutritionStatus(queue.read().length ? "Treino salvo. Envio à nutrição pendente; tentaremos novamente ao reabrir." : "Treino enviado para a nutrição.");
  };
  const [nutritionStatus,setNutritionStatus]=useState("");
  const syncHistory=useServerFn(syncNutritionHistory);
  const [syncing,setSyncing]=useState(false);
  const [syncStatus,setSyncStatus]=useState("");
  const syncNutrition=async () => {
    if(userId!==studentId)return;
    setSyncing(true);setSyncStatus("Sincronizando com a nutrição…");
    try {const r=await syncHistory();setSyncStatus(r.ok ? `Histórico sincronizado com a nutrição (${r.count} registro${r.count===1?"":"s"}).` : "Não foi possível sincronizar agora. Tente novamente mais tarde.");}
    catch {setSyncStatus("Não foi possível sincronizar agora. Tente novamente mais tarde.");}
    finally {setSyncing(false);}
  };
  useEffect(() => {void syncNutrition();},[userId,studentId]);
  useEffect(() => {
    if(userId!==studentId)return;
    const retry=() => {if(nutritionDeliveryQueue(userId,window.localStorage).read().length)void retryNutrition();};
    retry();
    window.addEventListener("online",retry);window.addEventListener("focus",retry);
    const timer=setInterval(retry,60000);
    return () => {clearInterval(timer);window.removeEventListener("online",retry);window.removeEventListener("focus",retry);};
  },[userId,studentId]);
  const search=typeof window === "undefined" ? "" : window.location.search;
  const dateParam=parseWorkoutDateParam(search);
  const dateSelection=dateParam ? sheetAndDayForDate(initialSheets, initial.history, dateParam) : null;
  const [sheets,setSheets]=useState(initialSheets);
  const [sheetId,setSheetId]=useState(() => {
    if (preferredSheetId && initialSheets.some(s => s.id===preferredSheetId)) return preferredSheetId;
    if (dateSelection?.sheetId && initialSheets.some(s => s.id===dateSelection.sheetId)) return dateSelection.sheetId;
    return initialSheets.find(s => s.active)?.id ?? initialSheets[0]?.id ?? "";
  });
  const [history,setHistory]=useState(initial.history);
  const [historyRevision,setHistoryRevision]=useState(initial.historyRevision);
  const [drafts,setDrafts]=useState(initial.drafts);
  const [dayId,setDayId]=useState(() => {
    if (dateSelection?.dayId) {
      const sheet=initialSheets.find(s => s.id===(dateSelection.sheetId ?? preferredSheetId)) ?? initialSheets.find(s => s.active) ?? initialSheets[0];
      if (sheet?.plan.some(d => d.id===dateSelection.dayId)) return dateSelection.dayId;
    }
    const first=initialSheets.find(s => s.active) ?? initialSheets[0];
    return first ? nextWorkoutDay(first.plan,initial.history,first.id) ?? "A" : "A";
  });
  const [tab,setTab]=useState("treino");
  const shownTab=embedded ? "treino" : tab;
  const [edit,setEdit]=useState(false);
  const [started,setStarted]=useState(false);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState(false);
  const [newSheetId,setNewSheetId]=useState<string|null>(null);
  const [exerciseLibrary,setExerciseLibrary]=useState<LibraryExercise[]>([]);
  useEffect(() => {if(!admin)return;void supabase.from("exercise_library").select("id,name,muscle_group").order("name").then(r => {if(!r.error)setExerciseLibrary(r.data);});},[admin]);
  const [cardioDistance,setCardioDistance]=useState("");
  const [finishPrompted,setFinishPrompted]=useState(false);
  const [workoutDate,setWorkoutDate]=useState(() => workoutDateFromSearch(search));
  const latest = useRef({history, drafts, pending, accessActive,historyRevision});
  latest.current = {history, drafts, pending, accessActive,historyRevision};
  const own=userId===studentId;
  useEffect(() => {
    if (!embedded || admin || !own) return;
    postTrainingEmbedChromeToParent(started);
    return () => postTrainingEmbedChromeToParent(false);
  }, [embedded, admin, own, started]);
  const sheet=sheets.find(s => s.id===sheetId) ?? sheets[0];
  const day=sheet?.plan.find(d => d.id===dayId) ?? sheet?.plan[0];
  const draftKey=sheet && day ? `${sheet.id}:${day.id}` : "";
  const savedDraft=day ? (drafts[draftKey] ?? (sheet?.active ? drafts[day.id] : undefined)) : undefined;
  const old=draftLogs(savedDraft);
  const startedAt=draftStartedAt(savedDraft);
  const writable=canRecordWorkout(own || admin,accessActive,sheet?.active ?? false);
  const draft:ExerciseLog[]=day?.exercises.map(e => ({exerciseId:e.id,name:e.name,group:e.group,rir:"",note:"",sets:Array.from({length:e.sets},(_,i) => old?.find(l => l.exerciseId===e.id)?.sets[i] ?? newSetLog()),...((sub => sub ? {substitute:sub} : {})(old?.find(l => l.exerciseId===e.id)?.substitute)),...(old?.find(l => l.exerciseId===e.id)?.useAlternative && e.alternative?.name ? {useAlternative:true} : {})})) ?? [];
  const savedCardio=draftCardio(savedDraft);
  const cardioState:Cardio={type:"",minutes:0,note:"",...(savedCardio ?? {})};
  const sessionNote=draftNote(savedDraft);
  const updateDraft=(fn:(cur:{logs:ExerciseLog[];startedAt:string;cardio?:Cardio;note?:string}) => {logs:ExerciseLog[];startedAt:string;cardio?:Cardio;note?:string}) => {
    if(!draftKey || !startedAt || !day)return;
    const legacyKey=sheet?.active ? day.id : undefined;
    setDrafts(prev => {
      const cur=prev[draftKey] ?? (legacyKey ? prev[legacyKey] : undefined);
      const c=draftCardio(cur);const n=draftNote(cur);
      return {...prev,[draftKey]:fn({logs:draftLogs(cur) ?? [],startedAt:draftStartedAt(cur) ?? startedAt,...(c ? {cardio:c} : {}),...(n ? {note:n} : {})})};
    });
    setPending(true);
  };
  const setSessionNote=(note:string) => {
    if(!draftKey || !startedAt)return;
    updateDraft(cur => ({...cur,note}));
  };
  const setCardioValue=(patch:Partial<Cardio>) => {
    if(!draftKey || !startedAt)return;
    updateDraft(cur => ({...cur,cardio:{type:"",minutes:0,note:"",...(cur.cardio ?? {}),...patch}}));
  };
  const filled=draft.reduce((n,l) => n+l.sets.filter(s => s.load && Number(s.reps)>0).length,0);
  const allTouched=draft.length>0 && draft.every(l => l.sets.some(s => s.load && Number(s.reps)>0));
  useEffect(() => {
    if(admin)return;
    let cancelled=false;
    const check=async () => {
      const result=await supabase.from("training_sheets").select("*").eq("student_id",studentId).order("created_at",{ascending:false});
      if(!cancelled && !result.error)setSheets(result.data.map(s => ({...s,plan:s.plan as unknown as Day[],guidelines:s.guidelines as string[][] | null})));
    };
    const timer=setInterval(check,15000);
    window.addEventListener("focus",check);
    return () => {cancelled=true;clearInterval(timer);window.removeEventListener("focus",check);};
  },[admin,studentId]);
  useEffect(() => {if(!writable)setStarted(false);},[writable]);
  useEffect(() => {setStarted(writable && Boolean(startedAt));},[draftKey,startedAt,writable]);
  useEffect(() => {
    if(!pending || !(own || admin) || !accessActive || finishing.current)return;
    const timeout=setTimeout(async () => {
      if(finishing.current)return;
      setStatus("Salvando…");
      const write=supabase.from("user_data").upsert({user_id:studentId,history:json(history),history_revision:historyRevision,drafts:json(drafts),updated_at:new Date().toISOString()}).select("history_revision").single();
      saveInFlight.current=Promise.resolve(write);
      const result=await write;
      if(finishing.current)return;
      if(latest.current.history !== history || latest.current.drafts !== drafts)return;
      if(result.error){setStatus("Falha ao salvar. Tente novamente.");return;}
      setHistoryRevision(result.data.history_revision);setPending(false);setStatus("Sincronizado");
    },800);
    return () => clearTimeout(timeout);
  },[drafts,history,pending,own,admin,studentId,accessActive,historyRevision]);
  useEffect(() => {if(!accessActive)setStarted(false);},[accessActive]);
  useEffect(() => () => {
    const current = latest.current;
    if((own || admin) && current.pending && current.accessActive && !finishing.current) {
      void supabase.from("user_data").upsert({user_id:studentId,history:json(current.history),history_revision:current.historyRevision,drafts:json(current.drafts),updated_at:new Date().toISOString()});
    }
  }, [own,admin,studentId]);
  if(!sheet || !day)return <p className="text-muted-foreground">Ficha sem treinos.</p>;
  const changeEx=(id:string,patch:Partial<Exercise>) => {if(!admin)return;setSheets(sheets.map(s => s.id!==sheet.id ? s : {...s,plan:s.plan.map(d => d.id!==day.id ? d : {...d,exercises:d.exercises.map(e => e.id===id ? {...e,...patch} : e)})}));};
  const replaceDay=(exercises:Exercise[]) => {if(!admin)return;setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan:s.plan.map(d => d.id===day.id ? {...d,exercises} : d)} : s));};
  const saveSheet=async () => {
    if(!admin)return;
    if(sheet.cardio_goal_minutes==null){setStatus("Defina a meta de cardio semanal (minutos) antes de salvar.");return;}
    setBusy(true);setStatus("Salvando ficha…");
    const payload={cardio_goal_minutes:sheet.cardio_goal_minutes,name:sheet.name,plan:json(sheet.plan),starts_on:sheet.starts_on ?? null,ends_on:sheet.ends_on ?? null,guidelines:json(sheet.guidelines ?? null),updated_at:new Date().toISOString()};
    const isNew=newSheetId===sheet.id || !isPersistedSheetId(sheet.id);
    const result=isNew
      ? await supabase.from("training_sheets").insert({student_id:studentId,trainer_id:userId,active:!sheets.some(s => s.active && s.id!==sheet.id),...payload}).select().single()
      : await supabase.from("training_sheets").update(payload).eq("id",sheet.id);
    setBusy(false);if(result.error){setStatus(`Não foi possível salvar a ficha. ${result.error.message}`);return;}
    if(isNew && result.data && !Array.isArray(result.data)){
      const created={...result.data,plan:result.data.plan as unknown as Day[],guidelines:result.data.guidelines as string[][] | null};
      setSheets(sheets.map(s => s.id===sheet.id ? created : s));setSheetId(created.id);setNewSheetId(null);
    }
    const additions=newLibraryExercises(sheet.plan,exerciseLibrary);
    if(additions.length){const saved=await supabase.from("exercise_library").insert(additions).select("id,name,muscle_group");if(!saved.error)setExerciseLibrary([...exerciseLibrary,...saved.data]);}
    setEdit(false);setStatus("Ficha salva");
  };
  const unsavedSheet=!!sheet && (newSheetId===sheet.id || !isPersistedSheetId(sheet.id));
  const createSheet=() => {
    if(!admin || edit || pending || !sheet)return;
    const created:Sheet={id:newId(),student_id:studentId,name:`Ficha ${sheets.length+1}`,plan:sheet.plan,active:false,guidelines:sheet.guidelines ?? null,cardio_goal_minutes:sheet.cardio_goal_minutes ?? null};
    setSheets([created,...sheets]);setSheetId(created.id);setNewSheetId(created.id);setEdit(true);setStarted(false);
  };
  const activate=async () => {if(!admin || edit || unsavedSheet)return;setBusy(true);const result=await supabase.rpc("activate_training_sheet",{sheet_id:sheet.id});setBusy(false);if(result.error){setStatus("Não foi possível ativar a ficha.");return;}setSheets(sheets.map(s => ({...s,active:s.id===sheet.id})));setStatus("Ficha atualizada");};
  const deactivate=async () => {
    if(!admin || edit || unsavedSheet)return;setBusy(true);
    const result=await supabase.from("training_sheets").update({active:false,updated_at:new Date().toISOString()}).eq("id",sheet.id).eq("student_id",studentId);
    setBusy(false);if(result.error){setStatus("Não foi possível desativar a ficha.");return;}
    setSheets(sheets.map(s => s.id===sheet.id ? {...s,active:false} : s));setStatus("Somente esta ficha foi desativada. Os outros alunos não foram alterados.");
  };
  const deleteSheet=async () => {
    if(!admin || unsavedSheet || !window.confirm(`Excluir a ficha ${sheet.name}? O histórico dos treinos será preservado.`))return;
    setBusy(true);
    const result=await supabase.from("training_sheets").delete().eq("id",sheet.id).eq("student_id",studentId).select("id");
    setBusy(false);if(result.error || !result.data.length){setStatus("Não foi possível excluir a ficha.");return;}
    onDeleted();
  };
  const cancelNewSheet=() => {
    if(!admin || busy || !unsavedSheet)return;
    if(!window.confirm("Cancelar a criação desta ficha? Ela não será salva."))return;
    const next=sheets.filter(s => s.id!==sheet.id);
    const fallback=next.find(s => s.active) ?? next[0];
    setSheets(next);setNewSheetId(null);setEdit(false);
    if(fallback){setSheetId(fallback.id);setDayId(nextWorkoutDay(fallback.plan,history,fallback.id) ?? "A");}
    setStatus("Criação da ficha cancelada.");
  };
  const manageSession=async (session:Session,replacement:Session|null) => {
    if(!admin && !(own && accessActive))return false;
    setBusy(true);
    const normalized=replacement ? {...replacement,...(replacement.cardio ? {cardio:recordedCardio(replacement.cardio)} : {})} : null;
    const result=await supabase.rpc("manage_student_session",{student:studentId,session_id:session.id,replacement:normalized ? json(normalized) : null});
    setBusy(false);if(result.error){setStatus("Não foi possível alterar o histórico.");return false;}
    setHistory(result.data as unknown as Session[]);
    const version=await supabase.from("user_data").select("history_revision").eq("user_id",studentId).single();
    if(!version.error)setHistoryRevision(version.data.history_revision);
    setStatus(replacement ? "Registro atualizado." : "Registro excluído.");
    if(replacement) {
      if(own){nutritionDeliveryQueue(userId,window.localStorage).add(session.id);void retryNutrition();}
      else if(admin){void sendWorkout({data:{sessionId:session.id,studentId}}).catch(() => {});}
    }
    return true;
  };
  const finish=async () => {
    const cardio=recordedCardio(cardioState);
    if(finishing.current || !writable || !started || (!filled && !cardio))return;
    if(allTouched && !cardio && !finishPrompted){setFinishPrompted(true);return;}
    setFinishPrompted(false);
    const date=sessionDate(workoutDate);const finishedAt=new Date().toISOString();
    const sessionId=newId();
    const nextHistory:Session[]=[{id:sessionId,dayId:day.id,date,logs:filled ? draft.map(l => applySubstitution(l,day.exercises.find(e => e.id===l.exerciseId))) : [],sheetId:sheet.id,sheetName:sheet.name,...(startedAt ? {startedAt,durationSeconds:workoutDuration(startedAt,finishedAt)} : {}),...(cardio ? {cardio} : {}),...(sessionNote.trim() ? {note:sessionNote.trim()} : {})},...history];
    const next={...drafts};delete next[draftKey];delete next[day.id];
    finishing.current=true;setBusy(true);setStatus("Salvando treino…");
    try {
      await saveInFlight.current;
      const result=await supabase.from("user_data").upsert({user_id:studentId,history:json(nextHistory),history_revision:historyRevision,drafts:json(next),updated_at:new Date().toISOString()}).select("history_revision").single();
      if(result.error)throw result.error;
      setHistory(nextHistory);setDrafts(next);setHistoryRevision(result.data.history_revision);setPending(false);setStarted(false);setStatus("Treino salvo.");
      latest.current={history:nextHistory,drafts:next,pending:false,accessActive,historyRevision:result.data.history_revision};
      setWorkoutDate(localDateKey(new Date()));setDayId(sheet.plan[(sheet.plan.findIndex(d => d.id===day.id)+1)%sheet.plan.length]?.id ?? day.id);setTab("historico");
      if(own && (filled || cardio)){nutritionDeliveryQueue(userId,window.localStorage).add(sessionId);void retryNutrition();}
    } catch {setStatus("Não foi possível finalizar. Seu treino permanece aberto; tente finalizar novamente.");}
    finally {finishing.current=false;setBusy(false);}
  };
  const startWorkout=async () => {setBusy(true);const result=await supabase.rpc("student_can_train");setBusy(false);if(result.error || !result.data){setStatus("Acesso bloqueado. Fale com seu treinador.");return;}setDrafts({...drafts,[draftKey]:{logs:draft,startedAt:startedAt ?? new Date().toISOString(),...(savedCardio ? {cardio:savedCardio} : {})}});setPending(true);setStarted(true);setFinishPrompted(false);};
  const cancelWorkout=() => {if(!window.confirm("Cancelar este treino? Nada será salvo no histórico."))return;const next={...drafts};delete next[draftKey];delete next[day.id];setDrafts(next);setPending(true);setStarted(false);setCardioDistance("");setFinishPrompted(false);setStatus("Treino cancelado.");};
  const setDay=(patch:Partial<Day>) => setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan:s.plan.map(d => d.id===day.id ? {...d,...patch} : d)} : s));
  const canFinish=filled>0 || Boolean(recordedCardio(cardioState));
  return <>
    {showProfile && <><h1 className="font-display mb-5 text-3xl">Perfil</h1><StudentProfile studentId={studentId} admin={admin} own={own} writable={own && accessActive} history={history} cardioGoal={sheets.find(s => s.active)?.cardio_goal_minutes}/></>}
    <fieldset hidden={showProfile} disabled={busy} className={embedded ? "workout-embed-bound w-full max-w-full min-w-0" : "min-w-0 max-w-full"}>
    <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 ${embedded ? embedBound : ""}`}><div className="min-w-0 max-w-full"><h1 className="font-display break-words text-3xl">{sheet.name}</h1></div>{admin && !embedded && <Button variant="secondary" size="icon" disabled={busy || edit || pending} onClick={createSheet} aria-label="Nova ficha" title="Nova ficha"><Plus/></Button>}</div>
    {!embedded && <label className="mt-4 block text-xs text-muted-foreground">Ficha<select aria-label="Ficha" className="field mt-2 h-12 w-full" disabled={edit || pending} value={sheet.id} onChange={e => {const next=sheets.find(s => s.id===e.target.value);setSheetId(e.target.value);if(next)setDayId(nextWorkoutDay(next.plan,history,next.id) ?? "A");setStarted(false);}}>{sheets.map(s => <option value={s.id} key={s.id}>{s.name}{s.active ? " · Atual" : " · Anterior"}</option>)}</select></label>}
    {(sheet.starts_on || sheet.ends_on) && <p className={`mt-3 text-xs ${sheetExpired(sheet.ends_on) ? "font-semibold text-accent" : "text-muted-foreground"}`}>Validade: {sheet.starts_on ? new Date(`${sheet.starts_on}T12:00:00`).toLocaleDateString("pt-BR") : "—"} até {sheet.ends_on ? new Date(`${sheet.ends_on}T12:00:00`).toLocaleDateString("pt-BR") : "—"}{sheetExpired(sheet.ends_on) ? " · Treino vencido" : ""}</p>}
    {admin && !embedded && !sheet.active && <Button variant="secondary" disabled={edit || busy} className="mt-3 h-11" onClick={activate}>Definir como ficha atual</Button>}
    {admin && !embedded && sheet.active && <Button variant="secondary" disabled={edit || busy} className="mt-3 h-11" onClick={deactivate}>Desativar esta ficha</Button>}
    {admin && !embedded && !unsavedSheet && <Button variant="secondary" className="mt-3 ml-2 h-11" disabled={busy || edit || pending} onClick={deleteSheet}><Trash2 size={16}/>Excluir ficha</Button>}
    <p aria-live="polite" className="mt-3 min-h-5 break-words text-xs text-accent">{status}{status.includes("Falha") && <Button variant="workout" size="content" className="ml-2 underline" onClick={() => {setPending(false);setTimeout(() => setPending(true),0);}}>Tentar novamente</Button>}</p>
    {nutritionStatus && <p role="status" className="mt-2 text-xs text-muted-foreground">{nutritionStatus}</p>}
    {!embedded && <nav aria-label="Abas do treino" className="mt-3 grid grid-cols-3 gap-1 border-b border-border pb-3 sm:grid-cols-5">{[["treino","Ficha de treino"],["progressao","Progressão"],["historico","Histórico"],["volume","Volume"],["dicas","Diretrizes"]].map(([k,l]) => <Button variant="workout" size="content" key={k} disabled={edit} className={`h-11 min-w-0 rounded-md text-xs sm:text-sm ${shownTab===k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`} onClick={() => setTab(k ?? "treino")}>{l}</Button>)}</nav>}
    <div className={`pt-6 ${embedded ? `workout-embed-bound ${embedBound}` : "min-w-0 max-w-full"}`}>
      {shownTab==="treino" && <>
      {!edit && (() => {const goal=sheets.find(s => s.active)?.cardio_goal_minutes;const c=goal ? cardioWeekProgress(history,goal) : undefined;return <div className={`mb-5 ${embedded ? embeddedCard : framedCard}`}><h3 className="font-display font-semibold">Cardio da semana</h3>{c ? <><p className="mt-1 text-sm">Meta: {c.goal} min · Feito: {c.done} min · Faltam: <span className={c.remaining ? "font-semibold text-accent" : "font-semibold"}>{c.remaining} min</span></p><div className="mt-3 h-3 w-full overflow-hidden rounded bg-secondary"><div className="h-full bg-accent" style={{width:`${Math.min(100,c.goal ? c.done/c.goal*100 : 0)}%`}}/></div></> : <p className="mt-1 text-sm text-muted-foreground">A ficha atual ainda não tem meta de cardio.</p>}</div>;})()}
      {edit && <label className="mb-4 block text-xs text-muted-foreground">Meta de cardio semanal (minutos) *<input required aria-label="Meta de cardio semanal" inputMode="numeric" className="field mt-1 h-12 w-full" placeholder="Ex.: 150" value={sheet.cardio_goal_minutes ?? ""} onChange={e => {if(/^\d{0,4}$/.test(e.target.value))setSheets(sheets.map(s => s.id===sheet.id ? {...s,cardio_goal_minutes:e.target.value==="" ? null : Number(e.target.value)} : s));}}/></label>}
      {edit && <div className="mb-4 grid grid-cols-2 gap-3">{(["starts_on","ends_on"] as const).map(k => <label key={k} className="text-xs text-muted-foreground">{k==="starts_on" ? "Início da validade" : "Fim da validade"}<input type="date" aria-label={k==="starts_on" ? "Início da validade" : "Fim da validade"} className="field mt-1 h-12 w-full" value={sheet[k] ?? ""} onChange={e => setSheets(sheets.map(s => s.id===sheet.id ? {...s,[k]:e.target.value || null} : s))}/></label>)}</div>}
      {edit && <label className="mb-4 block text-xs text-muted-foreground">Nome da ficha<input className="field mt-1 h-12 w-full" value={sheet.name} onChange={e => setSheets(sheets.map(s => s.id===sheet.id ? {...s,name:e.target.value} : s))}/></label>}
      <div className={`flex gap-2 overflow-x-auto pb-1 ${embedded ? `${embedBound} max-w-full` : "min-w-0 max-w-full -mx-4 px-4"}`} data-tour="workout-day-select">{sheet.plan.map(d => <Button key={d.id} variant="workout" size="content" onClick={() => {setDayId(d.id);setStarted(false);}} className={`h-14 min-w-16 max-w-40 shrink-0 flex-col rounded-full border px-4 ${d.id===day.id ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}><span className="font-display text-xl leading-none">{d.label || d.id}</span>{d.subtitle && <span className="max-w-full truncate px-1 text-[10px] leading-tight">{d.subtitle}</span>}</Button>)}</div>
      {admin && edit && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{sheet.plan.length} treinos</span><Button variant="secondary" onClick={() => {const plan=appendWorkoutDay(sheet.plan);setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan} : s));setDayId(plan.at(-1)?.id ?? day.id);}}><Plus size={16}/>Adicionar treino</Button><Button variant="secondary" disabled={sheet.plan.length<=1} onClick={() => {if(!window.confirm(`Remover treino ${day.id} desta ficha? O histórico será preservado.`))return;const plan=removeWorkoutDay(sheet.plan,day.id);setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan} : s));setDayId(plan[0]?.id ?? "A");}}><Trash2 size={16}/>Remover treino {day.id}</Button><Button variant="secondary" onClick={() => {const plan=duplicateWorkoutDay(sheet.plan,day.id);setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan} : s));setDayId(plan.at(-1)?.id ?? day.id);}}><Copy size={16}/>Duplicar treino {day.label || day.id}</Button><span className="text-xs text-muted-foreground">Ordem do treino {day.id}:</span><Button variant="secondary" size="icon" aria-label="Mover treino para cima" title="Mover para cima" disabled={sheet.plan.findIndex(d => d.id===day.id)<=0} onClick={() => {const plan=moveWorkoutDay(sheet.plan,day.id,-1);setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan} : s));setDayId(plan[Math.max(0,sheet.plan.findIndex(d => d.id===day.id)-1)]?.id ?? day.id);}}><ArrowUp size={16}/></Button><Button variant="secondary" size="icon" aria-label="Mover treino para baixo" title="Mover para baixo" disabled={sheet.plan.findIndex(d => d.id===day.id)>=sheet.plan.length-1} onClick={() => {const plan=moveWorkoutDay(sheet.plan,day.id,1);setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan} : s));setDayId(plan[Math.min(plan.length-1,sheet.plan.findIndex(d => d.id===day.id)+1)]?.id ?? day.id);}}><ArrowDown size={16}/></Button></div>}
      <div className={`mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 ${embedded ? embedBound : ""}`}><div className="min-w-0 max-w-full">{edit && <div className="grid grid-cols-[5rem_1fr] gap-2"><label className="text-xs text-muted-foreground">Letra<input aria-label="Letra do treino" maxLength={4} className="field mt-1 h-11 w-full" value={day.label ?? day.id} onChange={e => setDay({label:e.target.value})}/></label><label className="text-xs text-muted-foreground">Descrição curta<input aria-label="Descrição do treino" maxLength={40} className="field mt-1 h-11 w-full" placeholder="Ex.: Inferiores" value={day.subtitle ?? ""} onChange={e => setDay({subtitle:e.target.value})}/></label></div>}{edit ? <input aria-label="Foco do treino" className="field mt-2 w-full" value={day.focus} onChange={e => setSheets(sheets.map(s => s.id===sheet.id ? {...s,plan:s.plan.map(d => d.id===day.id ? {...d,focus:e.target.value} : d)} : s))}/> : <h2 className="font-display mt-1 text-2xl">{day.focus}</h2>}</div>{admin && <Button variant="secondary" size="icon" disabled={busy} aria-label={edit ? "Salvar ficha" : "Editar plano"} title={edit ? "Salvar ficha" : "Editar plano"} onClick={() => edit ? saveSheet() : setEdit(true)}>{edit ? <Check/> : <Pencil/>}</Button>}</div>
       {admin && edit && <div className={`mt-4 space-y-3 ${embedded ? embeddedCard : framedCard}`}><label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label="Treino somente cardio" checked={Boolean(day.cardioOnly)} onChange={e => setDay({cardioOnly:e.target.checked})}/>Treino somente cardio</label><label className="block text-xs text-muted-foreground">{day.cardioOnly ? "Orientações do cardio" : "Orientação do cardio pós-treino"}<textarea aria-label="Orientação do cardio" maxLength={1000} className="field mt-1 min-h-16 w-full" placeholder="Ex.: 20 min de esteira, inclinação 8, ritmo moderado" value={day.cardioGuidance ?? ""} onChange={e => setDay({cardioGuidance:e.target.value})}/></label></div>}
       {!edit && day.cardioGuidance && <p className="mt-4 whitespace-pre-wrap border-l-2 border-accent pl-3 text-sm"><span className="font-semibold">{day.cardioOnly ? "Cardio" : "Cardio pós-treino"}:</span> {day.cardioGuidance}</p>}
       {!edit && (own || admin) && !started && !day.cardioOnly && <Button data-tour="workout-start" className="mt-5 h-12 w-full" disabled={!writable || busy} onClick={startWorkout}><Play/> Iniciar treino {day.id}</Button>}
       {!edit && (own || admin) && !started && <Button variant={day.cardioOnly ? "default" : "secondary"} className="mt-2 h-12 w-full" disabled={!writable || busy} onClick={async () => {await startWorkout();setTimeout(() => document.getElementById("cardio")?.scrollIntoView({behavior:"smooth"}),100);}}>{day.cardioOnly ? `Iniciar cardio ${day.id}` : "Registrar apenas cardio"}</Button>}
       {!edit && (own || admin) && started && <div className="mt-4 flex justify-end"><Button variant="secondary" className="h-10" onClick={cancelWorkout}>Cancelar treino</Button></div>}
       {!edit && (own || admin) && started && startedAt && <WorkoutTimer startedAt={startedAt}/>}
      {!edit && !sheet.active && <p className="mt-3 text-xs text-muted-foreground">Ficha anterior</p>}
      <div className={`mt-5 space-y-4 ${embedded ? `${embedBound} workout-embed-bound` : "min-w-0 max-w-full"}`} data-tour="workout-exercise">{!(day.cardioOnly && !edit) && (() => {
        const slots = exerciseSlots(day.exercises);
        return day.exercises.map((ex,i) => {
          const log=draft[i];if(!log)return null;
          const slot = slots[i] ?? { label: String(i + 1).padStart(2, "0"), bisetRole: null };
          const partnerName = slot.bisetRole === "first" ? day.exercises[i + 1]?.name : slot.bisetRole === "second" ? day.exercises[i - 1]?.name : undefined;
          return <div key={ex.id} className={`${embedded ? embedBound : ""} ${slot.bisetRole === "second" ? "!mt-1.5" : ""}`.trim() || undefined}>
            {slot.bisetRole === "second" && <div className="mb-1.5 flex items-center gap-1.5 pl-4 text-[11px] font-semibold uppercase tracking-wide text-accent"><Link2 className="size-3.5"/><span>Bi-set (sem descanso entre A e B)</span></div>}
            <ExerciseCard defaultOpen={false} library={exerciseLibrary} history={history} ex={ex} index={i} slotLabel={slot.label} bisetRole={slot.bisetRole} partnerName={partnerName} canLinkNext={i < day.exercises.length - 1 && slot.bisetRole !== "second"} onToggleBiset={() => replaceDay(toggleBisetWithNext(day.exercises, slot.bisetRole === "second" ? i - 1 : i))} edit={admin && edit} started={writable && started} log={log} last={lastExerciseLog(history,ex,log)} pr={personalRecord(history,selectedExerciseName(ex,log))} onLog={l => {if(!writable || !started || !startedAt)return;updateDraft(cur => ({...cur,logs:draft.map((x,j) => j===i ? l : x)}));}} onChange={p => changeEx(ex.id,p)} onRemove={() => replaceDay(normalizeBisets(day.exercises.filter(e => e.id!==ex.id)))} onMove={dir => {const list=[...day.exercises],a=list[i],b=list[i+dir];if(!a || !b)return;list[i]=b;list[i+dir]=a;replaceDay(normalizeBisets(list));}}/>
          </div>;
        });
      })()}</div>
      {admin && edit && !day.cardioOnly && <ImportDayBlock trainerId={userId} onImport={list => replaceDay([...day.exercises,...list.map(e => ({...e,id:newId()}))])}/>}
      {admin && edit && !day.cardioOnly && <Button variant="secondary" className="mt-4 h-12 w-full" onClick={() => replaceDay([...day.exercises,{id:newId(),name:"Novo exercício",group:"Peito",sets:3,reps:10,rir:"",note:""}])}><Plus/>Adicionar exercício</Button>}
      {admin && edit && <datalist id="exercise-library-options">{exerciseLibrary.map(e => <option key={e.name} value={e.name}>{e.muscle_group}</option>)}</datalist>}
      {admin && edit && <div className="mt-4 flex gap-2">{unsavedSheet && <Button variant="secondary" className="h-12 w-full" disabled={busy} onClick={cancelNewSheet}>Cancelar ficha</Button>}<Button className="h-12 w-full" disabled={busy} onClick={saveSheet}><Check/>Salvar ficha</Button></div>}
      {!edit && (own || admin) && started && <section id="cardio" data-tour="workout-cardio" className={`mt-6 min-w-0 max-w-full ${embedded ? embeddedCard : framedCard}`}><h3 className="font-display font-semibold">Cardio</h3>{day.cardioGuidance && <p className="mt-1 whitespace-pre-wrap text-sm">{day.cardioGuidance}</p>}<p className="mt-1 text-xs text-muted-foreground">Pode ser registrado junto com o treino ou sozinho.</p><div className={`mt-3 grid min-w-0 gap-3 ${embedded ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}><label className="min-w-0 text-xs text-muted-foreground">Modalidade<select aria-label="Modalidade do cardio" className="field mt-1 h-12 w-full" value={cardioState.type} onChange={e => setCardioValue({type:e.target.value})}><option value="">Selecione</option>{[...CARDIO_TYPES,...(cardioState.type && !(CARDIO_TYPES as readonly string[]).includes(cardioState.type) ? [cardioState.type] : [])].map(t => <option key={t} value={t}>{t}</option>)}</select></label><label className="min-w-0 text-xs text-muted-foreground">Minutos<input aria-label="Minutos de cardio" disabled={Boolean(cardioState.intervals)} inputMode="numeric" className="field mt-1 h-12 w-full" placeholder="0" value={cardioState.intervals ? String(cardioBaseMinutes(cardioState) || "") : cardioState.minutes ? String(cardioState.minutes) : ""} onChange={e => {if(/^\d{0,3}$/.test(e.target.value))setCardioValue({minutes:Number(e.target.value || 0)});}}/></label><label className="min-w-0 text-xs text-muted-foreground">Distância (km)<input aria-label="Distância do cardio" inputMode="decimal" className="field mt-1 h-12 w-full" placeholder="0" value={cardioDistance || (cardioState.distanceKm ? String(cardioState.distanceKm) : "")} onChange={e => {const v=e.target.value.replace(",",".");if(/^\d{0,3}(\.\d{0,2})?$/.test(v)){setCardioDistance(e.target.value);setCardioValue({distanceKm:Number(v || 0)});}}}/></label></div><CardioExtras embedded={embedded} cardio={cardioState} onChange={setCardioValue}/><label className="mt-3 block text-xs text-muted-foreground">Observação<textarea aria-label="Observação do cardio" className="field mt-1 min-h-16 w-full" placeholder="Como foi o cardio…" value={cardioState.note ?? ""} onChange={e => setCardioValue({note:e.target.value})}/></label></section>}
      {!edit && (own || admin) && started && <label className="mt-6 block text-sm font-semibold">Observações gerais do treino<textarea aria-label="Observações gerais do treino" maxLength={1000} className="field mt-2 min-h-20 w-full font-normal" placeholder="Como você se sentiu no treino de hoje…" value={sessionNote} onChange={e => setSessionNote(e.target.value)}/></label>}
      {!edit && (own || admin) && started && <label className="mt-6 block text-xs text-muted-foreground">Data do treino<input type="date" aria-label="Data do treino" max={localDateKey(new Date())} className="field mt-1 h-12 w-full" value={workoutDate} onChange={e => setWorkoutDate(e.target.value || localDateKey(new Date()))}/></label>}
      {!edit && (own || admin) && started && <Button variant="secondary" className="mt-3 h-12 w-full" onClick={cancelWorkout}>Cancelar treino</Button>}
      {!edit && (own || admin) && started && finishPrompted && <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-live="polite" className={`w-full max-w-sm rounded-lg bg-card p-5 ${embedded ? "" : "border border-accent shadow-lg"}`}><p className="text-sm font-semibold">Todos os exercícios têm ao menos uma série preenchida.</p><p className="mt-1 text-sm text-muted-foreground">Quer finalizar o treino agora ou registrar o cardio pós-treino antes?</p><div className="mt-3 grid grid-cols-2 gap-2"><Button type="button" variant="secondary" onClick={() => {setFinishPrompted(false);document.getElementById("cardio")?.scrollIntoView({behavior:"smooth"});}}>Ir para o cardio</Button><Button type="button" onClick={() => {setFinishPrompted(false);void finish();}}>Finalizar treino</Button></div></section></div>}
      {!edit && (own || admin) && started && <Button data-tour="workout-finish" className="mt-6 h-12 w-full" disabled={!canFinish || !writable} onClick={finish}>{filled ? `Finalizar treino ${day.id}` : "Salvar cardio"}</Button>}
    </>}
    {shownTab==="progressao" && <WorkoutProgress history={history}/>}
    {shownTab==="historico" && <HistoryCalendar history={history} admin={admin || (own && accessActive)} canDelete={admin || (own && accessActive)} busy={busy || pending} onManage={manageSession}/>}
    {shownTab==="volume" && <SheetVolume sheets={sheets} history={history}/>}
    {shownTab==="dicas" && <WorkoutGuidelines admin={admin} sheet={sheet} sheets={sheets} unsaved={unsavedSheet} onChange={items => setSheets(sheets.map(s => s.id===sheet.id ? {...s,guidelines:items} : s))}/>}
    </div>
    {!showProfile && !edit && (own || admin) && started && <RestTimer embedded={embedded}/>}
    </fieldset>
  </>;
}

function ImportDayBlock({trainerId,onImport}:{trainerId:string;onImport:(list:Exercise[]) => void}) {
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState<{id:string;name:string;plan:Day[]}[] | null>(null);
  const [pick,setPick]=useState("");
  const load=async () => {setOpen(true);if(rows)return;const r=await supabase.from("training_sheets").select("id,name,plan").or(trainerOwnedSheetsOrFilter(trainerId)).order("updated_at",{ascending:false}).limit(200);setRows(r.error ? [] : r.data.map(x => ({id:x.id,name:x.name,plan:(x.plan as unknown as Day[]) ?? []})));};
  if(!open)return <Button variant="ghost" className="mt-4 h-11 w-full" onClick={() => void load()}><Copy size={16}/>Importar bloco de outra ficha</Button>;
  const options=(rows ?? []).flatMap(s => s.plan.filter(d => d.exercises?.length).map(d => ({key:`${s.id}:${d.id}`,label:`${s.name} · ${d.label || d.id}${d.subtitle ? ` ${d.subtitle}` : ""} (${d.exercises.length})`,ex:d.exercises})));
  return <div className="mt-4 space-y-2 rounded-lg border border-border/60 bg-card p-4 shadow-sm"><label className="block text-xs text-muted-foreground">Importar exercícios de<select aria-label="Treino para importar" className="field mt-1 h-12 w-full" value={pick} onChange={e => setPick(e.target.value)}><option value="">{rows ? "Selecionar treino" : "Carregando…"}</option>{options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label><div className="flex gap-2"><Button className="flex-1" disabled={!pick} onClick={() => {const o=options.find(x => x.key===pick);if(o)onImport(o.ex);setPick("");setOpen(false);}}>Adicionar ao treino</Button><Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button></div></div>;
}
