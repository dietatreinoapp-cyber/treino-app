import { DecimalKmInput } from "@/components/CardioExtras";
import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CARDIO_TYPES, isWholeSetValue, isLoadValue, type CardioPart, type Session } from "@/lib/workout";

export function SessionEditor({session,busy,onSave,onCancel}:{session:Session;busy:boolean;onSave:(value:Session)=>Promise<boolean>;onCancel:()=>void}) {
  const [value,setValue]=useState(session);
  const [distance,setDistance]=useState(session.cardio?.distanceKm ? String(session.cardio.distanceKm) : "");
  const date=new Date(value.date);
  const local=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  return <form className="mt-4 space-y-4" onSubmit={async e => {e.preventDefault();if(await onSave(value))onCancel();}}>
    <label className="block text-xs text-muted-foreground">Data e hora<input required type="datetime-local" aria-label="Data e hora do registro" className="field mt-1 h-11 w-full" value={local} onChange={e => {if(e.target.value)setValue({...value,date:new Date(e.target.value).toISOString()});}}/></label>
    {value.logs.map((log,i) => <fieldset key={`${log.exerciseId}:${i}`}><legend className="text-sm font-semibold">{log.name}</legend>
      {log.sets.map((set,j) => <div key={j} className="mt-2 grid grid-cols-[2rem_1fr_1fr] items-center gap-2"><span className="text-xs text-muted-foreground">{j+1}ª</span>{(["load","reps"] as const).map(key => <label key={key} className="text-xs text-muted-foreground">{key==="load" ? "Carga (kg)" : "Repetições"}<input inputMode={key==="load" ? "decimal" : "numeric"} aria-label={`${log.name} série ${j+1} ${key==="load" ? "carga" : "repetições"}`} className="field mt-1 h-11 w-full" value={set[key]} onChange={e => (key==="load" ? isLoadValue(e.target.value) : isWholeSetValue(e.target.value)) && setValue({...value,logs:value.logs.map((l,k) => k!==i ? l : {...l,sets:l.sets.map((s,n) => n!==j ? s : {...s,[key]:e.target.value})})})}/></label>)}</div>)}
    </fieldset>)}
    {!value.cardio && <Button type="button" variant="secondary" onClick={() => setValue({...value,cardio:{type:CARDIO_TYPES[0],minutes:0}})}>Adicionar cardio pós-treino</Button>}
    {value.cardio && <fieldset className="space-y-2"><legend className="text-sm font-semibold">Cardio</legend>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs text-muted-foreground">Modalidade<select aria-label="Editar modalidade do cardio" className="field mt-1 h-11 w-full" value={value.cardio.type} onChange={e => setValue({...value,cardio:{...value.cardio!,type:e.target.value}})}>{[...new Set([...(value.cardio.type ? [value.cardio.type] : []),...CARDIO_TYPES])].map(t => <option key={t} value={t}>{t}</option>)}</select></label>
        <label className="text-xs text-muted-foreground">Minutos<input inputMode="numeric" aria-label="Editar minutos do cardio" className="field mt-1 h-11 w-full" value={value.cardio.minutes ? String(value.cardio.minutes) : ""} onChange={e => /^\d{0,3}$/.test(e.target.value) && setValue({...value,cardio:{...value.cardio!,minutes:Number(e.target.value || 0)}})}/></label>
        <label className="text-xs text-muted-foreground">Distância (km)<input inputMode="decimal" aria-label="Editar distância do cardio" className="field mt-1 h-11 w-full" value={distance} onChange={e => {const v=e.target.value.replace(",",".");if(/^\d{0,3}(\.\d{0,2})?$/.test(v)){setDistance(e.target.value);const {distanceKm:_d,...rest}=value.cardio!;setValue({...value,cardio:Number(v)>0 ? {...rest,distanceKm:Number(v)} : rest});}}}/></label>
      </div>
      <label className="block text-xs text-muted-foreground">Observação do cardio<textarea aria-label="Editar observação do cardio" maxLength={1000} className="field mt-1 min-h-16 w-full" value={value.cardio.note ?? ""} onChange={e => setValue({...value,cardio:{...value.cardio!,note:e.target.value}})}/></label>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-muted-foreground">Cardios extras (ex.: natação além da esteira)</p>
        {(value.cardio.combined ?? []).map((p, i) => <div key={i} className="grid grid-cols-[1fr_4.5rem_4.5rem_auto] items-end gap-2 rounded-md border border-border p-2">
          <label className="text-xs text-muted-foreground">Modalidade<select aria-label={`Modalidade extra ${i + 1}`} className="field mt-1 h-11 w-full" value={p.type} onChange={e => setValue({...value,cardio:{...value.cardio!,combined:value.cardio!.combined!.map((x,k) => k===i ? {...x,type:e.target.value} : x)}})}>{[...new Set([p.type,...CARDIO_TYPES])].map(t => <option key={t} value={t}>{t}</option>)}</select></label>
          <label className="text-xs text-muted-foreground">Min<input inputMode="numeric" aria-label={`Minutos extra ${i + 1}`} className="field mt-1 h-11 w-full" placeholder="0" value={p.minutes ? String(p.minutes) : ""} onChange={e => /^\d{0,3}$/.test(e.target.value) && setValue({...value,cardio:{...value.cardio!,combined:value.cardio!.combined!.map((x,k) => k===i ? {...x,minutes:Number(e.target.value || 0)} : x)}})}/></label>
          <label className="text-xs text-muted-foreground">Km<DecimalKmInput label={`Distância extra ${i + 1}`} className="field mt-1 h-11 w-full" value={p.distanceKm} onValue={km => setValue({...value,cardio:{...value.cardio!,combined:value.cardio!.combined!.map((x,k) => {if(k!==i) return x;const {distanceKm:_d,...rest}=x;return km ? {...rest,distanceKm:km} : rest;})}})}/></label>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remover cardio extra ${i + 1}`} onClick={() => {const next=value.cardio!.combined!.filter((_,k) => k!==i);setValue({...value,cardio:{...value.cardio!,combined:next.length ? next : undefined}});}}><Trash2 size={16}/></Button>
        </div>)}
        <Button type="button" variant="secondary" onClick={() => setValue({...value,cardio:{...value.cardio!,combined:[...(value.cardio!.combined ?? []),{type:CARDIO_TYPES[0],minutes:0} as CardioPart]}})}><Plus size={16}/>Adicionar cardio extra</Button>
      </div>
    </fieldset>}
    <label className="block text-xs text-muted-foreground">Observações gerais do treino<textarea aria-label="Editar observações gerais" maxLength={1000} className="field mt-1 min-h-20 w-full" value={value.note ?? ""} onChange={e => {const note=e.target.value;const {note:_n,...rest}=value;setValue(note ? {...rest,note} : rest);}}/></label>
    <div className="flex gap-2"><Button disabled={busy}><Check/>Salvar registro</Button><Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button></div>
  </form>;
}