'use client';

import { useState } from 'react';
import { HIRE_CATEGORIES, MACHINE_TYPES, TRANSPORT_TYPES, addHours, calcHire } from '@/lib/hire';
import { amt, fmtHours } from '@/lib/utils';

type E = {
  category?: string; entry?: string; equipment?: string; start_at?: string; end_at?: string | null; rate_basis?: 'HOUR' | 'DAY' | 'TRIP'; rate?: number;
  idle_hours?: number; gst_rate?: number; work_date?: string; hours_entered?: number; trips?: number;
};

/** Hire entry for JCB, other machines and hired transport vehicles, with a live bill. JCB / machines can be logged by start–end time or by Date + HR (hours). Vehicles by trips. */
export function EquipmentFields({ init, nowStr }: { init?: E; nowStr: string }) {
  const todayStr = nowStr.slice(0, 10);
  const [category, setCategory] = useState<string>(init?.category ?? (init ? (init.equipment === 'JCB' ? 'JCB' : 'MACHINE') : 'JCB'));
  const transport = category === 'TRANSPORT';
  const [entry, setEntry] = useState<string>(init?.entry ?? (init ? 'TIME' : 'HR'));
  const mode = transport ? (entry === 'TRIP' || entry === 'DAY' ? entry : 'TRIP') : entry === 'TRIP' ? 'HR' : entry;
  const [start, setStart] = useState(init?.start_at ?? nowStr);
  const [end, setEnd] = useState(init?.end_at ?? '');
  const [date, setDate] = useState(init?.work_date ?? todayStr);
  const [hours, setHours] = useState(String(init?.hours_entered ?? ''));
  const [trips, setTrips] = useState(String(init?.trips ?? ''));
  const [basis, setBasis] = useState<'HOUR' | 'DAY'>(init?.rate_basis === 'DAY' ? 'DAY' : 'HOUR');
  const [rate, setRate] = useState(String(init?.rate ?? ''));
  const [idle, setIdle] = useState(String(init?.idle_hours ?? 0));
  const [gst, setGst] = useState(String(init?.gst_rate ?? 0));

  const effBasis: 'HOUR' | 'DAY' | 'TRIP' = mode === 'TRIP' ? 'TRIP' : mode === 'HR' ? 'HOUR' : basis;
  const s = mode === 'TIME' ? start : `${date}T00:00`;
  const en = mode === 'TIME' ? end || null : mode === 'HR' ? addHours(s, Number(hours) || 0) : `${date}T23:59`;
  const c = calcHire({ entry: mode, start: s, end: en, basis: effBasis, rate: Number(rate) || 0, idle: Number(idle) || 0, gst: Number(gst) || 0, trips: Number(trips) || 0 });
  const ready = mode === 'TIME' ? !!end : mode === 'HR' ? Number(hours) > 0 : Number(trips) > 0;

  return (
    <>
      <div className="sm:col-span-2 lg:col-span-4">
        <span className="label">Hire type</span>
        <div className="flex flex-wrap gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          {HIRE_CATEGORIES.map((h) => (
            <label key={h.value} className="flex items-center gap-2"><input type="radio" name="category" value={h.value} checked={category === h.value} onChange={() => { setCategory(h.value); setEntry(h.value === 'TRANSPORT' ? 'TRIP' : 'HR'); }} />{h.label}</label>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="equipment">{transport ? 'Vehicle type' : category === 'JCB' ? 'Machine' : 'Machine type'}</label>
        {category === 'JCB' ? <input id="equipment" name="equipment" value="JCB" readOnly className="input bg-slate-50" /> : (
          <>
            <input id="equipment" name="equipment" list="eq-types" required defaultValue={init?.equipment && init.equipment !== 'JCB' ? init.equipment : ''} className="input" />
            <datalist id="eq-types">{(transport ? TRANSPORT_TYPES : MACHINE_TYPES).map((t) => <option key={t} value={t} />)}</datalist>
          </>
        )}
      </div>
      <div>
        <label className="label" htmlFor="entry">Entry by</label>
        <select id="entry" name="entry" value={mode} onChange={(e) => setEntry(e.target.value)} className="input">
          {transport ? <><option value="TRIP">Trips</option><option value="DAY">Days (start–end)</option></> : <><option value="HR">Date + HR (hours)</option><option value="TIME">Start – end time</option></>}
        </select>
      </div>
      {mode === 'TIME' || mode === 'DAY' ? (
        <>
          <div><label className="label" htmlFor="start_at">Start (date & time)</label><input id="start_at" name="start_at" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} className="input" /></div>
          <div><label className="label" htmlFor="end_at">End (blank = still running)</label><input id="end_at" name="end_at" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className="input" /></div>
          <div><label className="label" htmlFor="rate_basis">Rate per</label>
            <select id="rate_basis" name="rate_basis" value={mode === 'DAY' ? 'DAY' : basis} disabled={mode === 'DAY'} onChange={(e) => setBasis(e.target.value as 'HOUR' | 'DAY')} className="input"><option value="HOUR">Hour</option><option value="DAY">Day</option></select>
            {mode === 'DAY' && <input type="hidden" name="rate_basis" value="DAY" />}</div>
        </>
      ) : (
        <>
          <div><label className="label" htmlFor="work_date">Date</label><input id="work_date" name="work_date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="input" /></div>
          {mode === 'HR'
            ? <div><label className="label" htmlFor="hours">HR (hours worked)</label><input id="hours" name="hours" type="number" step="any" min={0} required value={hours} onChange={(e) => setHours(e.target.value)} className="input" /></div>
            : <div><label className="label" htmlFor="trips">Number of trips</label><input id="trips" name="trips" type="number" step="any" min={0} required value={trips} onChange={(e) => setTrips(e.target.value)} className="input" /></div>}
          <input type="hidden" name="rate_basis" value={effBasis} />
        </>
      )}
      <div><label className="label" htmlFor="rate">Rate per {effBasis === 'TRIP' ? 'trip' : effBasis === 'DAY' ? 'day' : 'hour'} (₹)</label><input id="rate" name="rate" type="number" step="any" min={0} required value={rate} onChange={(e) => setRate(e.target.value)} className="input" /></div>
      {mode !== 'TRIP' && <div><label className="label" htmlFor="idle_hours">Idle / breakdown hours</label><input id="idle_hours" name="idle_hours" type="number" step="any" min={0} value={idle} onChange={(e) => setIdle(e.target.value)} className="input" /></div>}
      <div><label className="label" htmlFor="gst_rate">GST %</label>
        <select id="gst_rate" name="gst_rate" value={gst} onChange={(e) => setGst(e.target.value)} className="input">{[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}</select></div>
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm sm:col-span-2 lg:col-span-2">
        <div className="text-xs uppercase tracking-wide text-slate-500">Bill preview</div>
        {ready && c.total > 0 ? (
          <div className="font-semibold tabular-nums">
            {effBasis === 'HOUR' ? fmtHours(c.hours) : effBasis === 'TRIP' ? `${c.qty} trip${c.qty === 1 ? '' : 's'}` : `${c.qty} day${c.qty === 1 ? '' : 's'}`} × {amt(Number(rate) || 0)} = {amt(c.amount)} + GST {amt(c.gst)} = <span className="text-amber-700">{amt(c.total)}</span>
          </div>
        ) : <div className="text-slate-500">{mode === 'TIME' ? 'Enter an end time to see the bill.' : 'Enter the quantity and rate to see the bill.'}</div>}
      </div>
    </>
  );
}
