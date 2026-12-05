import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Sheet } from "@/components/WorkoutReports";
import { guidelines as defaultGuidelines } from "@/lib/workout";

const initial=(g?: string[][] | null) => (g?.length ? g : defaultGuidelines.map(r => [...r]));

type Props = { admin: boolean; sheet: Sheet; sheets: Sheet[]; unsaved?: boolean; onChange: (items: string[][]) => void };

export function WorkoutGuidelines({admin,sheet,sheets,unsaved=false,onChange}:Props) {
  const [items,setItems]=useState<string[][]>(initial(sheet.guidelines));
  const [edit,setEdit]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(() => {setItems(initial(sheet.guidelines));setEdit(false);setMessage("");},[sheet.id]);
  const startEdit=() => {
    setEdit(true);
  };
  const save=async () => {
    if(!admin)return;
    const clean=items.filter(([t,d]) => (t ?? "").trim() || (d ?? "").trim());
    if(unsaved){onChange(clean);setItems(clean);setEdit(false);setMessage("Diretrizes guardadas. Salve a ficha para gravá-las.");return;}
    setBusy(true);
    const result=await supabase.from("training_sheets").update({guidelines:clean,updated_at:new Date().toISOString()}).eq("id",sheet.id);
    setBusy(false);if(result.error){setMessage("Não foi possível salvar as diretrizes.");return;}
    onChange(clean);setItems(clean);setEdit(false);setMessage("Diretrizes salvas.");
  };
  const previous=sheets.filter(s => s.id!==sheet.id && s.guidelines?.length);
  return <section className="space-y-5">
    <p className="text-xs uppercase tracking-wide text-muted-foreground">Diretrizes da ficha <span className="font-semibold text-foreground">{sheet.name}</span>{sheet.active ? " · Atual" : " · Anterior"}</p>
    {admin && <Button variant="secondary" disabled={busy} onClick={() => edit ? save() : startEdit()}>{edit ? <Check/> : <Pencil/>}{edit ? "Salvar diretrizes" : "Editar diretrizes"}</Button>}
    {message && <p role="status" className="text-sm text-accent">{message}</p>}
    {!edit && !items.length && <p className="text-sm text-muted-foreground">Nenhuma diretriz definida para esta ficha.</p>}
    {items.map(([title,description],i) => <div key={i} className="border-b border-border pb-5">{edit ? <>
      <label className="block text-xs text-muted-foreground">Título<input aria-label={`Título da diretriz ${i+1}`} className="field mt-1 h-11 w-full" value={title ?? ""} onChange={e => setItems(items.map((row,j) => j===i ? [e.target.value,row[1] ?? ""] : row))}/></label>
      <label className="mt-3 block text-xs text-muted-foreground">Orientação<textarea aria-label={`Orientação ${i+1}`} className="field mt-1 min-h-28 w-full" value={description ?? ""} onChange={e => setItems(items.map((row,j) => j===i ? [row[0] ?? "",e.target.value] : row))}/></label>
      <Button variant="ghost" size="icon" title="Excluir diretriz" aria-label={`Excluir diretriz ${i+1}`} onClick={() => setItems(items.filter((_,j) => j!==i))}><Trash2/></Button>
    </> : <><h2 className="font-display text-xl">{title}</h2><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{description}</p></>}</div>)}
    {edit && <Button variant="secondary" onClick={() => setItems([...items,["",""]])}><Plus/>Adicionar diretriz</Button>}
    {previous.length>0 && <div className="pt-4"><h3 className="text-sm font-semibold">Diretrizes de outras fichas</h3>{previous.map(s => <details key={s.id} className="mt-2 rounded-lg border border-border/60 bg-card p-3 shadow-sm"><summary className="cursor-pointer text-sm">{s.name}{s.active ? " · Atual" : " · Anterior"}</summary>{s.guidelines!.map(([t,d],i) => <div key={i} className="mt-3"><p className="font-semibold text-sm">{t}</p><p className="whitespace-pre-wrap text-xs text-muted-foreground">{d}</p></div>)}</details>)}</div>}
  </section>;
}
