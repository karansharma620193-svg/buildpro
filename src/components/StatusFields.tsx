"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import {
  PART_LABELS,
  PAYMENT_PART_COUNT,
  partsOf,
  type PaymentPart,
} from "@/lib/paymentParts";

const STATUSES = ["Planning", "Active", "On Hold", "Maintenance", "Completed"];

/** Project status. Choosing Maintenance asks for the maintenance cost and links the site to the Management Plan. */
export function StatusFields({
  status,
  budget,
  since,
  note,
  parts,
}: {
  status: string;
  budget?: number;
  since?: string;
  note?: string;
  parts?: PaymentPart[];
}) {
  const [s, setS] = useState(status);
  // Start with the saved payments only, or one empty row for a new project.
  const [rows, setRows] = useState(() => {
    const saved = (parts ?? partsOf(undefined))
      .filter((p) => p.amount > 0 || p.date)
      .map((p, i) => ({
        key: i,
        amount: p.amount ? String(p.amount) : "",
        date: p.date ?? "",
      }));
    return saved.length ? saved : [{ key: 0, amount: "", date: "" }];
  });
  const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const setRow = (key: number, k: "amount" | "date", v: string) =>
    setRows((r) => r.map((x) => (x.key === key ? { ...x, [k]: v } : x)));
  const addRow = () =>
    setRows((r) => [
      ...r,
      { key: Math.max(...r.map((x) => x.key)) + 1, amount: "", date: "" },
    ]);
  const removeRow = (key: number) =>
    setRows((r) =>
      r.length > 1
        ? r.filter((x) => x.key !== key)
        : [{ key: key + 1, amount: "", date: "" }],
    );
  return (
    <>
      <div>
        <label className="label" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          required
          value={s}
          onChange={(e) => setS(e.target.value)}
          className="input"
        >
          {STATUSES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {s === "Maintenance" && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4 sm:col-span-2 lg:col-span-3">
          <p className="mb-3 text-sm text-amber-900">
            This site will be moved to the{" "}
            <Link href="/management-plan" className="link font-semibold">
              Management Plan
            </Link>
            , where maintenance costs are tracked.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="maintenance_budget">
                Maintenance cost (₹)
              </label>
              <input
                id="maintenance_budget"
                name="maintenance_budget"
                type="number"
                min={0}
                step="any"
                defaultValue={budget ?? 0}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="maintenance_since">
                Maintenance from
              </label>
              <input
                id="maintenance_since"
                name="maintenance_since"
                type="date"
                defaultValue={since ?? new Date().toISOString().slice(0, 10)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="maintenance_note">
                Maintenance scope / note
              </label>
              <input
                id="maintenance_note"
                name="maintenance_note"
                defaultValue={note ?? ""}
                className="input"
              />
            </div>
          </div>
        </div>
      )}
      {(s === "Active" || s === "Maintenance") && (
        <div className="rounded-xl border-2 border-sky-200 bg-sky-50/50 p-4 sm:col-span-2 lg:col-span-3">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-sky-900">
              Payment parts{" "}
              <span className="font-normal text-sky-800">
                ({s === "Maintenance" ? "maintenance" : "project"} payment is
                received in up to {PAYMENT_PART_COUNT} parts)
              </span>
            </p>
            <p className="text-sm text-sky-900">
              Total:{" "}
              <b>
                ₹{total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </b>
            </p>
          </div>
          <div className="grid gap-3">
            {rows.map((row, i) => (
              <div
                key={row.key}
                className="grid items-end gap-3 sm:grid-cols-[9rem_1fr_1fr_6rem]"
              >
                <div className="pb-2 text-sm font-medium text-slate-700">
                  {PART_LABELS[i]}
                </div>
                <div>
                  <label className="label" htmlFor={`part_amount_${i + 1}`}>
                    Billing amount (₹)
                  </label>
                  <input
                    id={`part_amount_${i + 1}`}
                    name={`part_amount_${i + 1}`}
                    type="number"
                    min={0}
                    step="any"
                    className="input"
                    value={row.amount}
                    onChange={(e) => setRow(row.key, "amount", e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`part_date_${i + 1}`}>
                    Billing date
                  </label>
                  <input
                    id={`part_date_${i + 1}`}
                    name={`part_date_${i + 1}`}
                    type="date"
                    className="input"
                    value={row.date}
                    onChange={(e) => setRow(row.key, "date", e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  className="mb-2 flex items-center gap-1 text-sm text-red-600 hover:text-red-800"
                >
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              </div>
            ))}
          </div>
          {rows.length < PAYMENT_PART_COUNT && (
            <button
              type="button"
              onClick={addRow}
              className="btn-ghost btn-sm mt-3"
            >
              <Plus className="h-3.5 w-3.5" /> Add payment ({rows.length}/
              {PAYMENT_PART_COUNT})
            </button>
          )}
        </div>
      )}
    </>
  );
}
