'use client';

import { useState } from 'react';
import { CONTRACT_MODES, CONTRACT_UNITS, contractTotals } from '@/lib/contracts';
import { inr } from '@/lib/utils';

/** Rate, quantity, advance and payment mode with a live amount / balance preview. */
export function ContractFields({ init }: { init?: any }) {
  const [unit, setUnit] = useState<string>(init?.unit ?? CONTRACT_UNITS[0]);
  const [rate, setRate] = useState(String(init?.rate ?? ''));
  const [qty, setQty] = useState(String(init?.quantity ?? ''));
  const [adv, setAdv] = useState(String(init?.advance_amount ?? 0));
  const [mode, setMode] = useState<string>(init?.mode_of_payment ?? 'Bank');
  const t = contractTotals({ quantity: Number(qty) || 0, rate: Number(rate) || 0, advance_amount: Number(adv) || 0, payments: init?.payments });
  return (
    <>
      <div><label className="label" htmlFor="c_unit">Rate unit</label>
        <select id="c_unit" name="unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="input">{CONTRACT_UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
      <div><label className="label" htmlFor="c_rate">Rate per {unit} (₹)</label>
        <input id="c_rate" name="rate" type="number" step="any" min={0} required value={rate} onChange={(e) => setRate(e.target.value)} className="input" /></div>
      <div><label className="label" htmlFor="c_qty">Quantity ({unit})</label>
        <input id="c_qty" name="quantity" type="number" step="any" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="input" /></div>
      <div><label className="label" htmlFor="c_adv">Advance amount (₹)</label>
        <input id="c_adv" name="advance_amount" type="number" step="any" min={0} value={adv} onChange={(e) => setAdv(e.target.value)} className="input" /></div>
      <div><label className="label" htmlFor="c_mode">Mode of payment</label>
        <select id="c_mode" name="mode_of_payment" value={mode} onChange={(e) => setMode(e.target.value)} className="input">{CONTRACT_MODES.map((m) => <option key={m}>{m}</option>)}</select></div>
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm sm:col-span-2 lg:col-span-3">
        <div className="text-xs uppercase tracking-wide text-slate-500">Calculated</div>
        <div className="font-semibold tabular-nums">{qty || 0} {unit} × {inr(Number(rate) || 0)} = {inr(t.amount)} · advance {inr(t.advance)} by {mode} · balance <span className="text-amber-700">{inr(t.balance)}</span></div>
      </div>
    </>
  );
}
