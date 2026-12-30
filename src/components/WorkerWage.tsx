"use client";

import { useState } from "react";
import { amt } from "@/lib/utils";

/** Worker wage entry: choose Full day or Half day as the typed rate; the other is calculated from the half-day share. */
export function WorkerWageFields({
  daily,
  half,
  payType: pt,
  monthly: ms,
  projects = [],
  projectId,
}: {
  daily?: number;
  half?: number;
  payType?: string;
  monthly?: number;
  projects?: { id: number; label: string }[];
  projectId?: number | null;
}) {
  const [payType, setPayType] = useState<"DAILY" | "SALARY">(
    pt === "SALARY" ? "SALARY" : "DAILY",
  );
  const [monthly, setMonthly] = useState(ms ? String(ms) : "");
  const initPct = daily && half ? Math.round((half / daily) * 100) : 50;
  const [basis, setBasis] = useState<"FULL" | "HALF">("FULL");
  const [pct, setPct] = useState(String(initPct));
  const [val, setVal] = useState(daily ? String(daily) : "");
  const p = Math.min(100, Math.max(1, Number(pct) || 50));
  const v = Number(val) || 0;
  const full = basis === "FULL" ? v : Math.round(((v * 100) / p) * 100) / 100;
  const hlf = basis === "HALF" ? v : Math.round(((v * p) / 100) * 100) / 100;
  const typeBox = (
    <div className="lg:col-span-2">
      <span className="label">Pay type</span>
      <div className="flex gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
        {(
          [
            ["DAILY", "Daily wage"],
            ["SALARY", "Salary (monthly)"],
          ] as const
        ).map(([v, l]) => (
          <label key={v} className="flex items-center gap-2">
            <input
              type="radio"
              name="pay_type"
              value={v}
              checked={payType === v}
              onChange={() => setPayType(v)}
            />
            {l}
          </label>
        ))}
      </div>
    </div>
  );
  const projectBox = (
    <div className="lg:col-span-2">
      <label className="label" htmlFor="worker_project">
        Project (wages are charged to)
      </label>
      <select
        id="worker_project"
        name="project_id"
        defaultValue={projectId ?? ""}
        className="input"
      >
        <option value="">— Site where attendance is marked —</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </div>
  );
  if (payType === "SALARY") {
    return (
      <>
        {typeBox}
        {projectBox}
        <div>
          <label className="label" htmlFor="monthly_salary">
            Monthly salary (₹)
          </label>
          <input
            id="monthly_salary"
            name="monthly_salary"
            type="number"
            step="any"
            min={0}
            required
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
            className="input"
          />
        </div>
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm lg:col-span-2">
          <div className="text-xs uppercase tracking-wide text-slate-500">
            How it is charged
          </div>
          <div className="font-semibold">
            Full {amt(Number(monthly) || 0)} every month with attendance. Not
            divided into days.
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {typeBox}
      {projectBox}
      <div className="lg:col-span-2">
        <span className="label">Wage rate is for</span>
        <div className="flex gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          {(["FULL", "HALF"] as const).map((b) => (
            <label key={b} className="flex items-center gap-2">
              <input
                type="radio"
                name="wage_basis"
                value={b}
                checked={basis === b}
                onChange={() => {
                  setBasis(b);
                  setVal(String(b === "FULL" ? full || "" : hlf || ""));
                }}
              />
              {b === "FULL" ? "Full day" : "Half day"}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="wage_amount">
          {basis === "FULL" ? "Full-day wage (₹)" : "Half-day wage (₹)"}
        </label>
        <input
          id="wage_amount"
          name="wage_amount"
          type="number"
          step="any"
          min={0}
          required
          value={val}
          onChange={(e) => setVal(e.target.value)}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="half_pct">
          Half day = % of full
        </label>
        <input
          id="half_pct"
          name="half_pct"
          type="number"
          min={1}
          max={100}
          value={pct}
          onChange={(e) => setPct(e.target.value)}
          className="input"
        />
      </div>
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm lg:col-span-2">
        <div className="text-xs uppercase tracking-wide text-slate-500">
          Calculated
        </div>
        <div className="font-semibold tabular-nums">
          Full day {amt(full)} · Half day {amt(hlf)}
        </div>
      </div>
    </>
  );
}
