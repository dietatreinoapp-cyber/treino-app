import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { exerciseSlots, newLibraryExercises, TEMPLATE_BANK_ID } from "@/lib/workout";
import { generateSheetFromText } from "@/lib/sheet-generator.functions";
import type { GeneratedSheet } from "@/lib/sheet-generator";
import type { Student } from "@/components/TrainerManagement";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  students: Student[];
  trainerId: string;
  defaultTargetId?: string;
  onCreated: (sheetId: string, targetStudentId: string) => void;
};

export function SheetGeneratorDialog({ open, onOpenChange, students, trainerId, defaultTargetId, onCreated }: Props) {
  const runGenerate = useServerFn(generateSheetFromText);
  const [targetId, setTargetId] = useState(defaultTargetId || TEMPLATE_BANK_ID);
  const [sheetName, setSheetName] = useState("");
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<GeneratedSheet | null>(null);
  const [activate, setActivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setTargetId(defaultTargetId || TEMPLATE_BANK_ID);
      setError("");
    }
  }, [open, defaultTargetId]);

  const registeredStudents = students.filter(s => Boolean(s.user_id && s.registered));

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen && !busy) {
      setPreview(null);
      setError("");
    }
    onOpenChange(nextOpen);
  };

  const handleGenerate = async () => {
    const trimmed = rawText.trim();
    if (trimmed.length < 15) {
      setError("Cole pelo menos uma lista básica de exercícios ou diretrizes.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await runGenerate({ data: { text: trimmed, ...(sheetName.trim() ? { sheetName: sheetName.trim() } : {}) } });
      setPreview(result);
      setSheetName(result.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível gerar a ficha.");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!preview) return;
    const finalName = sheetName.trim() || preview.name || "NOVA FICHA";
    const isModel = targetId === TEMPLATE_BANK_ID;
    setBusy(true);
    setError("");
    try {
      const now = new Date().toISOString();
      if (!isModel && activate) {
        const deact = await supabase
          .from("training_sheets")
          .update({ active: false, updated_at: now })
          .eq("student_id", targetId)
          .eq("active", true);
        if (deact.error) throw deact.error;
      }

      const inserted = await supabase
        .from("training_sheets")
        .insert({
          student_id: targetId,
          trainer_id: trainerId,
          name: finalName,
          plan: preview.days as unknown as Json,
          active: !isModel && activate,
          guidelines: (preview.guidelines.length ? preview.guidelines : null) as unknown as Json,
          cardio_goal_minutes: preview.cardioGoalMinutes,
        })
        .select("id")
        .single();

      if (inserted.error || !inserted.data) throw inserted.error ?? new Error("Falha ao salvar ficha.");

      const libRes = await supabase.from("exercise_library").select("name,muscle_group");
      if (!libRes.error && libRes.data) {
        const additions = newLibraryExercises(preview.days, libRes.data);
        if (additions.length > 0) {
          await supabase.from("exercise_library").insert(additions);
        }
      }

      setPreview(null);
      setRawText("");
      setSheetName("");
      onOpenChange(false);
      onCreated(inserted.data.id, targetId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar a ficha.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2 text-xl">
            <Sparkles size={18} className="text-accent" />
            {preview ? "Pré-visualização da ficha gerada" : "Gerar ficha por texto / metodologia"}
          </DialogTitle>
        </DialogHeader>

        {error && <p role="alert" className="text-sm text-accent">{error}</p>}

        {!preview ? (
          <div className="grid gap-4">
            <label className="block text-sm text-muted-foreground">
              Destino da ficha
              <select
                aria-label="Destino da ficha"
                className="field mt-1.5 h-11 w-full"
                value={targetId}
                onChange={e => setTargetId(e.target.value)}
                disabled={busy}
              >
                <option value={TEMPLATE_BANK_ID}>Treinos modelo (Biblioteca)</option>
                {registeredStudents.map(s => (
                  <option key={s.user_id!} value={s.user_id!}>
                    {s.nickname || s.email}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm text-muted-foreground">
              Nome da ficha (opcional)
              <input
                aria-label="Nome da ficha"
                maxLength={100}
                placeholder="Ex.: Fullbody Base Científica 2026"
                className="field mt-1.5 h-11 w-full"
                value={sheetName}
                onChange={e => setSheetName(e.target.value)}
                disabled={busy}
              />
            </label>

            <label className="block text-sm text-muted-foreground">
              Cole aqui os exercícios, divisões e diretrizes da metodologia
              <textarea
                aria-label="Texto da metodologia e exercícios"
                rows={10}
                placeholder={"Exemplo:\nTreino A - Peito e Costas\n- Supino inclinado com halteres: 3x8-10, RIR 1-2, descanso 2 min\n- Puxada aberta: 3x10-12, RIR 1\n\nDiretrizes:\n- Progredir carga ao atingir o topo da faixa de repetições..."}
                className="field mt-1.5 w-full resize-y py-3 text-sm"
                value={rawText}
                onChange={e => setRawText(e.target.value)}
                disabled={busy}
              />
            </label>

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => resetAndClose(false)}>
                Cancelar
              </Button>
              <Button type="button" disabled={busy || rawText.trim().length < 15} onClick={handleGenerate}>
                <Sparkles size={16} />
                {busy ? "Estruturando ficha…" : "Gerar ficha"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-muted-foreground">
                Nome da ficha
                <input
                  aria-label="Nome da ficha gerada"
                  maxLength={100}
                  className="field mt-1.5 h-11 w-full"
                  value={sheetName}
                  onChange={e => setSheetName(e.target.value)}
                  disabled={busy}
                />
              </label>

              <label className="block text-sm text-muted-foreground">
                Salvar em
                <select
                  aria-label="Salvar ficha em"
                  className="field mt-1.5 h-11 w-full"
                  value={targetId}
                  onChange={e => setTargetId(e.target.value)}
                  disabled={busy}
                >
                  <option value={TEMPLATE_BANK_ID}>Treinos modelo (Biblioteca)</option>
                  {registeredStudents.map(s => (
                    <option key={s.user_id!} value={s.user_id!}>
                      {s.nickname || s.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {targetId !== TEMPLATE_BANK_ID && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={activate}
                  onChange={e => setActivate(e.target.checked)}
                  disabled={busy}
                />
                Definir como ficha ativa do aluno
              </label>
            )}

            {preview.cardioGoalMinutes && (
              <p className="text-xs text-muted-foreground">
                Meta semanal de cardio identificada: <strong className="text-foreground">{preview.cardioGoalMinutes} min</strong>
              </p>
            )}

            <div className="space-y-3">
              {preview.days.map(day => (
                <div key={day.id} className="rounded-xl border border-border/60 bg-secondary/40 p-3">
                  <p className="font-display text-base">
                    {day.label || day.id} · {day.title}
                  </p>
                  {day.focus && <p className="text-xs text-muted-foreground">{day.focus}</p>}
                  {day.cardioOnly ? (
                    <p className="mt-2 text-xs text-muted-foreground">{day.cardioGuidance || "Dia exclusivo de cardio"}</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {(() => {
                        const slots = exerciseSlots(day.exercises);
                        return day.exercises.map((ex, idx) => {
                          const slot = slots[idx];
                          return (
                        <li key={ex.id} className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border/40 pt-1.5 first:border-t-0 first:pt-0">
                          <span className="font-medium">
                            <span className="mr-1.5 font-display text-xs text-accent">{slot?.label}</span>
                            {ex.name} <span className="text-xs font-normal text-muted-foreground">({ex.group})</span>
                            {slot?.bisetRole && <span className="ml-1.5 rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent">Bi-set</span>}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {ex.sets}×{ex.reps}{ex.rir ? ` · RIR ${ex.rir}` : ""}{ex.note ? ` · ${ex.note}` : ""}
                          </span>
                        </li>
                          );
                        });
                      })()}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {preview.guidelines.length > 0 && (
              <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-accent">
                  Diretrizes extraídas ({preview.guidelines.length})
                </p>
                <ul className="mt-2 space-y-2 text-sm">
                  {preview.guidelines.map(([title, desc], idx) => (
                    <li key={idx}>
                      <p className="font-semibold">{title}</p>
                      {desc && <p className="whitespace-pre-wrap text-xs text-muted-foreground">{desc}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setPreview(null)}>
                Voltar e editar texto
              </Button>
              <Button type="button" disabled={busy} onClick={handleSave}>
                {busy ? "Salvando…" : "Salvar ficha"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}