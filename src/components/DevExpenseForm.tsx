"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { saveDevExpense } from "@/lib/actions/deptExpenses";
import { DEV_HEADS, amountPct, pctAmount } from "@/lib/deptExp";
import { PAYMENT_MODES } from "@/lib/utils";

const inp =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const n = (v: string) => Number(v) || 0;
function F({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

/** Development expense of one project. Type the amount, or type the % of the estimate cost and the amount is worked out (and the other way round). */
export default function DevExpenseForm({
  projects,
  estimates,
  initial,
  today,
  defaultProject,
}: {
  projects: { id: number; label: string }[];
  estimates: Record<number, number>;
  initial?: any;
  today: string;
  defaultProject?: number | null;
}) {
  const [projectId, setProjectId] = useState(
    String(initial?.project_id ?? defaultProject ?? ""),
  );
  const [est, setEst] = useState(
    String(
      initial?.estimate_cost ??
        (defaultProject ? (estimates[defaultProject] ?? "") : ""),
    ),
  );
  const [amount, setAmount] = useState(String(initial?.amount ?? ""));
  const [pct, setPct] = useState(initial?.pct ? String(initial.pct) : "");
  const onEst = (v: string) => {
    setEst(v);
    if (n(pct) > 0) setAmount(String(pctAmount(n(v), n(pct))));
    else
      setPct(
        n(amount) > 0 && n(v) > 0 ? String(amountPct(n(v), n(amount))) : "",
      );
  };
  return (
    <ActionForm
      action={saveDevExpense}
      submitLabel={initial ? "Save changes" : "Save development expense"}
      resetOnSuccess={!initial}
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <F label="Project *" className="lg:col-span-2">
          <select
            name="project_id"
            required
            className={inp}
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              const v = estimates[Number(e.target.value)];
              if (v) onEst(String(v));
            }}
          >
            <option value="">— Select —</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </F>
        <F label="Date *">
          <input
            name="exp_date"
            type="date"
            required
            className={inp}
            defaultValue={initial?.exp_date ?? today}
          />
        </F>
        <F label="Development expense head *" className="lg:col-span-2">
          <select
            name="head"
            required
            className={inp}
            defaultValue={initial?.head ?? ""}
          >
            <option value="">— Select —</option>
            {DEV_HEADS.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </F>
        <F label="Paid to (person / vendor)">
          <input
            name="paid_to"
            className={inp}
            defaultValue={initial?.paid_to ?? ""}
          />
        </F>
        <F label="Estimate cost value (₹)">
          <input
            name="estimate_cost"
            type="number"
            min={0}
            step="any"
            className={inp}
            value={est}
            onChange={(e) => onEst(e.target.value)}
          />
        </F>
        <F label="% of estimate cost">
          <input
            type="number"
            min={0}
            step="any"
            className={inp}
            value={pct}
            onChange={(e) => {
              setPct(e.target.value);
              if (n(est) > 0)
                setAmount(String(pctAmount(n(est), n(e.target.value))));
            }}
          />
        </F>
        <F label="Development expense amount (₹) *">
          <input
            name="amount"
            type="number"
            min={0}
            step="any"
            required
            className={inp}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setPct(
                n(est) > 0 ? String(amountPct(n(est), n(e.target.value))) : "",
              );
            }}
          />
        </F>
        <F label="Payment mode">
          <select
            name="paid_mode"
            className={inp}
            defaultValue={initial?.paid_mode ?? "Bank"}
          >
            {PAYMENT_MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </F>
        <F label="Cheque / UTR / ref.">
          <input name="ref" className={inp} defaultValue={initial?.ref ?? ""} />
        </F>
        <F label="Particulars" className="lg:col-span-3">
          <input
            name="particulars"
            className={inp}
            defaultValue={initial?.particulars ?? ""}
            placeholder="e.g. levelling of plot, 2 JCB days"
          />
        </F>
        <F label="Remarks" className="lg:col-span-3">
          <input
            name="remarks"
            className={inp}
            defaultValue={initial?.remarks ?? ""}
          />
        </F>
      </div>
    </ActionForm>
  );
}
