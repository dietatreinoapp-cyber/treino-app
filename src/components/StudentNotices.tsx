import { useEffect, useState, type FormEvent } from "react";
import { Bell, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import type { Student } from "@/components/TrainerManagement";
import { noticeOccurrence } from "@/lib/workout";

type Notice = { id: string; student_email: string | null; message: string; created_at: string; starts_at: string; repeat: string };
const REPEAT: Record<string, string> = { none: "Uma vez", daily: "Todo dia", weekly: "Toda semana", monthly: "Todo mês" };

/** Student side: shows unread trainer notices one at a time until acknowledged. */
export function NoticeModal({ userId }: { userId: string }) {
  const [queue, setQueue] = useState<Notice[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [notices, reads] = await Promise.all([
        supabase.from("student_notices").select("*").order("created_at"),
        supabase.from("notice_reads").select("notice_id,read_at").eq("user_id", userId),
      ]);
      if (cancelled || notices.error || reads.error) return;
      const seen = new Map(reads.data.map(r => [r.notice_id, Date.parse(r.read_at)]));
      setQueue(notices.data.filter(n => {const occ = noticeOccurrence(n.starts_at, n.repeat);if (occ === undefined) return false;const read = seen.get(n.id);return read === undefined || (n.repeat !== "none" && read < occ);}));
    })();
    return () => { cancelled = true; };
  }, [userId]);
  const current = queue[0];
  if (!current) return null;
  const ack = async () => {
    await supabase.from("notice_reads").upsert({ notice_id: current.id, user_id: userId, read_at: new Date().toISOString() });
    setQueue(q => q.slice(1));
  };
  return <div role="dialog" aria-modal="true" aria-label="Aviso do treinador" className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 px-6">
    <div className="w-full max-w-sm rounded-lg border-2 border-accent bg-card p-5">
      <p className="flex items-center gap-2 text-xs uppercase text-accent"><Bell size={14}/>Aviso do treinador</p>
      <p className="mt-3 whitespace-pre-wrap break-words">{current.message}</p>
      <p className="mt-3 text-xs text-muted-foreground">{new Date(noticeOccurrence(current.starts_at, current.repeat) ?? current.created_at).toLocaleDateString("pt-BR")}</p>
      <Button className="mt-4 h-11 w-full" onClick={ack}>Entendi</Button>
    </div>
  </div>;
}

/** Trainer side: send a notice to one student or to everyone. */
export function NoticeComposer({ students, trainerId }: { students: Student[]; trainerId: string }) {
  const [target, setTarget] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<Notice[]>([]);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  const [repeat, setRepeat] = useState("none");
  const load = async () => { try { const r = await supabase.from("student_notices").select("*").eq("trainer_id", trainerId).order("created_at", { ascending: false }).limit(20); if (!r.error && r.data) setSent(r.data); } catch { setNote("Não foi possível carregar os avisos."); } };
  useEffect(() => { void load(); }, [trainerId]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = message.trim();
    if (!text || text.length > 2000) return;
    const r = await supabase.from("student_notices").insert({ message: text, student_email: target || null, trainer_id: trainerId, repeat, ...(when ? { starts_at: new Date(when).toISOString() } : {}) });
    if (r.error) { setNote("Não foi possível enviar o aviso."); return; }
    setMessage(""); setNote(when && new Date(when) > new Date() ? "Aviso agendado." : target ? "Aviso enviado ao aluno." : "Aviso enviado a todos os alunos."); setWhen(""); setRepeat("none"); void load();
  };
  const remove = async (id: string) => { if (!window.confirm("Excluir este aviso?")) return; await supabase.from("student_notices").delete().eq("id", id); void load(); };
  const label = (email: string | null) => email ? (students.find(s => s.email === email)?.nickname || email) : "Todos os alunos";
  return <details className="mt-5 rounded-lg bg-card p-4">
    <summary className="cursor-pointer font-semibold">Avisos para alunos</summary>
    <form onSubmit={send} className="mt-3 space-y-3">
      <label className="block text-xs text-muted-foreground">Enviar para<select aria-label="Destino do aviso" className="field mt-1 h-12 w-full" value={target} onChange={e => setTarget(e.target.value)}><option value="">Todos os alunos</option>{students.filter(s => s.user_id !== trainerId).map(s => <option key={s.email} value={s.email}>{s.nickname ? `${s.nickname} · ` : ""}{s.email}</option>)}</select></label>
      <label className="block text-xs text-muted-foreground">Mensagem<textarea aria-label="Mensagem do aviso" required maxLength={2000} className="field mt-1 min-h-20 w-full" value={message} onChange={e => setMessage(e.target.value)}/></label>
      <div className="grid grid-cols-2 gap-2"><label className="block text-xs text-muted-foreground">Enviar em (opcional)<input type="datetime-local" aria-label="Data de envio do aviso" className="field mt-1 h-12 w-full" value={when} onChange={e => setWhen(e.target.value)}/></label><label className="block text-xs text-muted-foreground">Repetir<select aria-label="Repetição do aviso" className="field mt-1 h-12 w-full" value={repeat} onChange={e => setRepeat(e.target.value)}>{Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>
      <Button className="h-11 w-full" disabled={!message.trim()}><Bell size={16}/>{when && new Date(when) > new Date() ? "Agendar aviso" : "Enviar aviso"}</Button>
    </form>
    {note && <p role="status" className="mt-2 text-sm text-accent">{note}</p>}
    {sent.length > 0 && <ul className="mt-4 divide-y divide-border">{sent.map(n => <li key={n.id} className="flex items-start gap-2 py-2"><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">{label(n.student_email)} · {new Date(n.starts_at ?? n.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {REPEAT[n.repeat] ?? "Uma vez"}{n.starts_at && Date.parse(n.starts_at) > Date.now() ? " · Agendado" : ""}</p><p className="whitespace-pre-wrap break-words text-sm">{n.message}</p></div><Button variant="ghost" size="icon" aria-label="Excluir aviso" onClick={() => remove(n.id)}><Trash2 size={16}/></Button></li>)}</ul>}
  </details>;
}
