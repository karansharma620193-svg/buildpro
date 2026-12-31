"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { saveDeptExpense } from "@/lib/actions/deptExpenses";
import {
  DEPT_HEADS,
  isOtherHead,
  pctAmount,
  type DeptRow,
} from "@/lib/deptExp";
import { inr } from "@/lib/utils";

const inp =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const sm =
  "w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs focus:border-slate-500 focus:outline-none";
const cell = "px-2 py-1.5";
const n = (v: string) => Number(v) || 0;

/** Departmental office expenses of one project: each head is a % of the estimate cost value, with the person's name. */
export default function DeptExpenseForm({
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
  const rows: DeptRow[] = initial?.rows ?? [];
  const [projectId, setProjectId] = useState(
    String(initial?.project_id ?? defaultProject ?? ""),
  );
  const [est, setEst] = useState(
    String(
      initial?.estimate_cost ??
        (defaultProject ? (estimates[defaultProject] ?? "") : ""),
    ),
  );
  const [pcts, setPcts] = useState<string[]>(() =>
    DEPT_HEADS.map((h) => String(rows.find((r) => r.key === h.key)?.pct || "")),
  );
  const [advs, setAdvs] = useState<string[]>(() =>
    DEPT_HEADS.map((h) =>
      String(rows.find((r) => r.key === h.key)?.advance || ""),
    ),
  );
  const calc = DEPT_HEADS.map((h, i) => ({
    ...h,
    pct: n(pcts[i]),
    amount: pctAmount(n(est), n(pcts[i])),
  }));
  const totalPct = Math.round(calc.reduce((s, r) => s + r.pct, 0) * 100) / 100;
  const total = Math.round(calc.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const totalAdv = Math.round(advs.reduce((s, a) => s + n(a), 0) * 100) / 100;

  return (
    <ActionForm
      action={saveDeptExpense}
      submitLabel={initial ? "Save changes" : "Save expenses"}
      resetOnSuccess={!initial}
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block lg:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Project *
          </span>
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
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Date *
          </span>
          <input
            name="exp_date"
            type="date"
            required
            className={inp}
            defaultValue={initial?.exp_date ?? today}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Estimate cost value (₹) *
          </span>
          <input
            name="estimate_cost"
            type="number"
            min={0}
            step="any"
            required
            className={inp}
            value={est}
            onChange={(e) => setEst(e.target.value)}
          />
        </label>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-left text-[11px] text-slate-500">
            <tr>
              <th className={cell}>#</th>
              <th className={cell}>Expenses</th>
              <th className={cell}>% of estimate cost</th>
              <th className={`${cell} text-right`}>Amount (₹)</th>
              <th className={cell}>Advance (₹)</th>
              <th className={cell}>Advance date</th>
              <th className={cell}>Person name</th>
            </tr>
          </thead>
          <tbody>
            {calc.map((r, i) => (
              <tr key={r.key} className="border-t border-slate-100">
                <td className={`${cell} text-slate-400`}>{i + 1}</td>
                <td className={`${cell} font-medium`}>{r.label}</td>
                <td className={cell}>
                  <div className="flex items-center gap-1">
                    <input
                      name={`dept_${r.key}_pct`}
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      className={`${sm} !w-20`}
                      value={pcts[i]}
                      onChange={(e) =>
                        setPcts((x) =>
                          x.map((y, k) => (k === i ? e.target.value : y)),
                        )
                      }
                    />
                    %
                  </div>
                </td>
                <td className={`${cell} text-right tabular-nums`}>
                  {inr(r.amount)}
                </td>
                <td className={cell}>
                  <input
                    name={`dept_${r.key}_advance`}
                    type="number"
                    min={0}
                    step="any"
                    className={`${sm} !w-24`}
                    value={advs[i]}
                    onChange={(e) =>
                      setAdvs((x) =>
                        x.map((y, k) => (k === i ? e.target.value : y)),
                      )
                    }
                  />
                </td>
                <td className={cell}>
                  <input
                    name={`dept_${r.key}_advance_date`}
                    type="date"
                    className={`${sm} !w-32`}
                    defaultValue={
                      rows.find((x) => x.key === r.key)?.advance_date ?? ""
                    }
                  />
                </td>
                <td className={cell}>
                  <input
                    name={`dept_${r.key}_person`}
                    className={sm}
                    placeholder="Person name"
                    defaultValue={
                      rows.find((x) => x.key === r.key)?.person ?? ""
                    }
                  />
                  {isOtherHead(r.key) && (
                    <input
                      name={`dept_${r.key}_where`}
                      className={`${sm} mt-1`}
                      placeholder="Where / for what"
                      defaultValue={
                        rows.find((x) => x.key === r.key)?.where ?? ""
                      }
                    />
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
              <td className={cell} />
              <td className={cell}>Total</td>
              <td className={`${cell} ${totalPct > 100 ? "text-red-600" : ""}`}>
                {totalPct}%
              </td>
              <td className={`${cell} text-right tabular-nums`}>
                {inr(total)}
              </td>
              <td className={cell}>{inr(totalAdv)}</td>
              <td className={cell} colSpan={2}>
                Balance {inr(total - totalAdv)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <label className="mt-4 block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Remarks
        </span>
        <input
          name="remarks"
          className={inp}
          defaultValue={initial?.remarks ?? ""}
        />
      </label>
    </ActionForm>
  );
}
