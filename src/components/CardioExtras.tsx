import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CARDIO_TYPES, cardioBaseMinutes, recordedCardio, type Cardio, type CardioPart } from "@/lib/workout";

const minutesOk = (v: string) => /^\d{0,3}$/.test(v);
const decimalOk = (v: string) => /^\d{0,3}([.,]\d{0,2})?$/.test(v);

/** Decimal km input that keeps "5," while typing and stores a float (comma or dot). */
export function DecimalKmInput({ value, onValue, label, className }: { value?: number | undefined; onValue: (km: number | undefined) => void; label: string; className?: string }) {
  const [text, setText] = useState(value ? String(value).replace(".", ",") : "");
  return <input aria-label={label} type="text" inputMode="decimal" className={className} placeholder="0,0" value={text} onChange={e => {const raw = e.target.value;if (!decimalOk(raw)) return;setText(raw);const n = Number(raw.replace(",", "."));onValue(n > 0 ? n : undefined);}}/>;
}

/** Interval blocks and combined modalities for the cardio section; totals are summed by recordedCardio. */
export function CardioExtras({ cardio, onChange, embedded = false }: { cardio: Cardio; onChange: (patch: Partial<Cardio>) => void; embedded?: boolean }) {
  const intervals = cardio.intervals;
  const combined = cardio.combined;
  const total = recordedCardio(cardio);
  const setPart = (i: number, patch: Partial<CardioPart>) => onChange({ combined: (combined ?? []).map((p, k) => k === i ? { ...p, ...patch } : p) });
  const intervalRow = embedded ? "grid grid-cols-1 items-end gap-2 sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)_auto]" : "grid grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2";
  const combinedRow = embedded ? "grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_auto]" : "grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_auto] items-end gap-2";
  return <div className="mt-3 min-w-0 max-w-full space-y-3">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label="Cardio intervalado" checked={Boolean(intervals)} onChange={e => onChange({ intervals: e.target.checked ? [{ minutes: 0, speed: "" }] : undefined })}/>Cardio intervalado</label>
    {intervals && <div className="space-y-2">
      {intervals.map((b, i) => <div key={i} className={intervalRow}>
        <span className="pb-3 text-xs font-semibold">Bloco {i + 1}</span>
        <label className="text-xs text-muted-foreground">Tempo (min)<input aria-label={`Tempo bloco ${i + 1}`} inputMode="numeric" className="field mt-1 h-11 w-full" placeholder="0" value={b.minutes ? String(b.minutes) : ""} onChange={e => minutesOk(e.target.value) && onChange({ intervals: intervals.map((x, k) => k === i ? { ...x, minutes: Number(e.target.value || 0) } : x) })}/></label>
        <label className="text-xs text-muted-foreground">Velocidade (km/h)<input aria-label={`Velocidade bloco ${i + 1}`} inputMode="decimal" className="field mt-1 h-11 w-full" placeholder="0" value={b.speed} onChange={e => decimalOk(e.target.value) && onChange({ intervals: intervals.map((x, k) => k === i ? { ...x, speed: e.target.value } : x) })}/></label>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remover bloco ${i + 1}`} disabled={intervals.length <= 1} onClick={() => onChange({ intervals: intervals.filter((_, k) => k !== i) })}><Trash2 size={16}/></Button>
      </div>)}
      <Button type="button" variant="secondary" onClick={() => onChange({ intervals: [...intervals, { minutes: 0, speed: "" }] })}><Plus size={16}/>Adicionar bloco</Button>
      <p className="text-xs text-muted-foreground">Tempo dos blocos: {cardioBaseMinutes(cardio)} min</p>
    </div>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label="Combinar cardio" checked={Boolean(combined)} onChange={e => onChange({ combined: e.target.checked ? [{ type: CARDIO_TYPES[1] ?? CARDIO_TYPES[0], minutes: 0 }] : undefined })}/>Combinar cardio</label>
    {combined && <div className="space-y-2">
      {combined.map((p, i) => <div key={i} className={`${combinedRow} rounded-md border border-border p-2`}>
        <label className="text-xs text-muted-foreground">Modalidade<select aria-label={`Modalidade combinada ${i + 1}`} className="field mt-1 h-11 w-full" value={p.type} onChange={e => setPart(i, { type: e.target.value })}>{CARDIO_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select></label>
        <label className="text-xs text-muted-foreground">Min<input aria-label={`Minutos combinado ${i + 1}`} inputMode="numeric" className="field mt-1 h-11 w-full" placeholder="0" value={p.minutes ? String(p.minutes) : ""} onChange={e => minutesOk(e.target.value) && setPart(i, { minutes: Number(e.target.value || 0) })}/></label>
        <label className="text-xs text-muted-foreground">Km<DecimalKmInput label={`Distância combinado ${i + 1}`} className="field mt-1 h-11 w-full" value={p.distanceKm} onValue={km => onChange({ combined: (combined ?? []).map((x, k) => {if (k !== i) return x;const { distanceKm: _d, ...rest } = x;return km ? { ...rest, distanceKm: km } : rest;}) })}/></label>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remover modalidade ${i + 1}`} onClick={() => {const next = combined.filter((_, k) => k !== i);onChange({ combined: next.length ? next : undefined });}}><Trash2 size={16}/></Button>
      </div>)}
      <Button type="button" variant="secondary" onClick={() => onChange({ combined: [...combined, { type: CARDIO_TYPES[0], minutes: 0 }] })}><Plus size={16}/>Adicionar modalidade</Button>
    </div>}
    {(intervals || combined) && <p className="text-sm font-semibold">Total do cardio: {total?.minutes ?? 0} min{total?.distanceKm ? ` · ${total.distanceKm.toLocaleString("pt-BR")} km` : ""}</p>}
  </div>;
}
