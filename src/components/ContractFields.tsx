"use client";

import { useState } from "react";
import { CONTRACT_MODES, contractTotals } from "@/lib/contracts";
import { inr } from "@/lib/utils";

const UNITS = ["Square Metre", "Square Feet", "Meter", "Inch", "Feet"];

/** Rate, quantity, advance and payment mode with a live amount / balance preview. */
export function ContractFields({ init }: { init?: any }) {
  const [unit, setUnit] = useState<string>(init?.unit ?? "Square Feet");
  // Keep an old contract's unit selectable so editing does not change it.
  const units =
    init?.unit && !UNITS.includes(init.unit) ? [init.unit, ...UNITS] : UNITS;
  const [rate, setRate] = useState(String(init?.rate ?? ""));
  const [qty, setQty] = useState(String(init?.quantity ?? ""));
  const [adv, setAdv] = useState(String(init?.advance_amount ?? 0));
  const [mode, setMode] = useState<string>(init?.mode_of_payment ?? "Bank");
  const t = contractTotals({
    quantity: Number(qty) || 0,
    rate: Number(rate) || 0,
    advance_amount: Number(adv) || 0,
    payments: init?.payments,
  });
  return (
    <>
      <div>
        <label className="label" htmlFor="c_unit">
          Rate unit
        </label>
        <select
          id="c_unit"
          name="unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          className="input"
        >
          {units.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="c_rate">
          Rate per {unit} (₹)
        </label>
        <input
          id="c_rate"
          name="rate"
          type="number"
          step="any"
          min={0}
          required
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="c_qty">
          Quantity ({unit})
        </label>
        <input
          id="c_qty"
          name="quantity"
          type="number"
          step="any"
          min={0}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="c_adv">
          Advance amount (₹)
        </label>
        <input
          id="c_adv"
          name="advance_amount"
          type="number"
          step="any"
          min={0}
          value={adv}
          onChange={(e) => setAdv(e.target.value)}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="c_mode">
          Mode of payment
        </label>
        <select
          id="c_mode"
          name="mode_of_payment"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          className="input"
        >
          {CONTRACT_MODES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div className="col-span-full rounded-xl border-2 border-amber-400 bg-amber-50 p-5">
        <div className="text-sm font-bold uppercase tracking-wide text-slate-600">
          Calculated
        </div>
        <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
          {qty || 0} {unit} × {inr(Number(rate) || 0)} = {inr(t.amount)}
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
          Advance {inr(t.advance)} by {mode} · Balance{" "}
          <span className="text-amber-700">{inr(t.balance)}</span>
        </div>
      </div>
    </>
  );
}
