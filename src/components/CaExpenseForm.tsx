"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { saveCaExpense } from "@/lib/actions/deptExpenses";
import { CA_SERVICES, amountPct, type CaRow } from "@/lib/deptExp";
import { PAYMENT_MODES, inr } from "@/lib/utils";

const inp =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const sm =
  "w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs focus:border-slate-500 focus:outline-none";
const cell = "px-2 py-1.5";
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

/** CA expenses of one project: one amount per service. The % of the estimate cost is worked out for each row. */
export default function CaExpenseForm({
  projects,
  estimates,
  initial,
  today,
  defaultProject,
  savedReceipts = 0,
}: {
  projects: { id: number; label: string }[];
  estimates: Record<number, number>;
  initial?: any;
  today: string;
  defaultProject?: number | null;
  savedReceipts?: number;
}) {
  const room = Math.max(0, 9 - savedReceipts);
  const [rcptRows, setRcptRows] = useState(room > 0 ? 1 : 0);
  // An entry saved before the service table existed shows its amount on the "Other" line.
  const saved: CaRow[] =
    initial?.rows ??
    (initial
      ? [
          {
            key: "other",
            label: initial.work ?? "Other",
            amount: initial.amount,
            pct: initial.pct,
            remark: initial.particulars ?? null,
          },
        ]
      : []);
  const keys = [...CA_SERVICES.map((s) => s.key), "other"] as string[];
  const [projectId, setProjectId] = useState(
    String(initial?.project_id ?? defaultProject ?? ""),
  );
  const [est, setEst] = useState(
    String(
      initial?.estimate_cost ??
        (defaultProject ? (estimates[defaultProject] ?? "") : ""),
    ),
  );
  const [amts, setAmts] = useState<string[]>(() =>
    keys.map((k) => String(saved.find((r) => r.key === k)?.amount || "")),
  );
  const total = Math.round(amts.reduce((s, a) => s + n(a), 0) * 100) / 100;
  const lines = [
    ...CA_SERVICES.map((s) => ({
      key: s.key as string,
      label: s.label as string,
    })),
    { key: "other", label: "Other" },
  ];
  return (
    <ActionForm
      action={saveCaExpense}
      submitLabel={initial ? "Save changes" : "Save CA expenses"}
      resetOnSuccess={!initial}
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Project *" className="lg:col-span-2">
          <select
            name="project_id"
            required
            className={inp}
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              const v = estimates[Number(e.target.value)];
              if (v) setEst(String(v));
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
        <F label="Estimate cost value (₹)">
          <input
            name="estimate_cost"
            type="number"
            min={0}
            step="any"
            className={inp}
            value={est}
            onChange={(e) => setEst(e.target.value)}
          />
        </F>
        <F label="CA / firm name *" className="lg:col-span-2">
          <input
            name="ca_name"
            required
            className={inp}
            defaultValue={initial?.ca_name ?? ""}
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
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-left text-[11px] text-slate-500">
            <tr>
              <th className={cell}>#</th>
              <th className={cell}>Service</th>
              <th className={`${cell} text-right`}>Amount (₹)</th>
              <th className={`${cell} text-right`}>% of estimate</th>
              <th className={cell}>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.key} className="border-t border-slate-100">
                <td className={`${cell} text-slate-400`}>{i + 1}</td>
                <td className={`${cell} font-medium`}>
                  {l.key === "other" ? (
                    <input
                      name="ca_other_name"
                      className={sm}
                      placeholder="Other service (name)"
                      defaultValue={
                        saved.find((r) => r.key === "other")?.label === "Other"
                          ? ""
                          : (saved.find((r) => r.key === "other")?.label ?? "")
                      }
                    />
                  ) : (
                    l.label
                  )}
                </td>
                <td className={cell}>
                  <input
                    name={`ca_${l.key}_amount`}
                    type="number"
                    min={0}
                    step="any"
                    className={`${sm} text-right`}
                    value={amts[i]}
                    onChange={(e) =>
                      setAmts((x) =>
                        x.map((y, k) => (k === i ? e.target.value : y)),
                      )
                    }
                  />
                </td>
                <td
                  className={`${cell} text-right tabular-nums text-slate-500`}
                >
                  {n(est) > 0 && n(amts[i]) > 0
                    ? `${amountPct(n(est), n(amts[i]))}%`
                    : "—"}
                </td>
                <td className={cell}>
                  <input
                    name={`ca_${l.key}_remark`}
                    className={sm}
                    defaultValue={
                      saved.find((r) => r.key === l.key)?.remark ?? ""
                    }
                  />
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
              <td className={cell} />
              <td className={cell}>Total CA expenses</td>
              <td className={`${cell} text-right tabular-nums`}>
                {inr(total)}
              </td>
              <td className={`${cell} text-right tabular-nums`}>
                {n(est) > 0 ? `${amountPct(n(est), total)}%` : "—"}
              </td>
              <td className={cell} />
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Payment receipts (date + department + file) · up to 9 per entry
            {savedReceipts > 0 ? ` · ${savedReceipts} already saved` : ""}
          </div>
          {rcptRows < room && (
            <button
              type="button"
              onClick={() => setRcptRows((x) => Math.min(room, x + 1))}
              className="rounded border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50"
            >
              + Add receipt
            </button>
          )}
        </div>
        {room === 0 ? (
          <p className="text-xs text-slate-500">
            All 9 receipts are stored. Delete one in the receipt history below
            to add another.
          </p>
        ) : (
          <div className="space-y-2">
            {Array.from({ length: rcptRows }, (_, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <F label={`${savedReceipts + i + 1}. Receipt date`}>
                  <input
                    name={`rcpt_date_${i}`}
                    type="date"
                    className={inp}
                    defaultValue={today}
                  />
                </F>
                <F label="Department name">
                  <input
                    name={`rcpt_dept_${i}`}
                    className={inp}
                    placeholder="e.g. Income Tax / ROC / GST"
                  />
                </F>
                <F label="Remarks">
                  <input name={`rcpt_remarks_${i}`} className={inp} />
                </F>
                <F label="Receipt file (PDF / image)" className="lg:col-span-2">
                  <input
                    name={`rcpt_file_${i}`}
                    type="file"
                    accept="application/pdf,image/*"
                    className={inp}
                  />
                </F>
              </div>
            ))}
          </div>
        )}
      </div>
      <F label="Remarks" className="mt-4">
        <input
          name="remarks"
          className={inp}
          defaultValue={initial?.remarks ?? ""}
        />
      </F>
    </ActionForm>
  );
}
