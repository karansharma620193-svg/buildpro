"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Minus, Plus } from "lucide-react";
import { saveAttendance } from "@/lib/actions/labour";

type W = {
  id: number;
  name: string;
  trade: string;
  pay: string;
  status: string;
  ot: number;
  elsewhere: boolean;
};
type Opt = { id: number; label: string };

const BTN = [
  {
    v: "P",
    label: "Present",
    on: "bg-emerald-600 text-white ring-emerald-600",
    off: "text-emerald-700 ring-emerald-200",
  },
  {
    v: "H",
    label: "Half",
    on: "bg-amber-500 text-white ring-amber-500",
    off: "text-amber-700 ring-amber-200",
  },
  {
    v: "A",
    label: "Absent",
    on: "bg-red-600 text-white ring-red-600",
    off: "text-red-700 ring-red-200",
  },
] as const;

/** Phone-friendly daily attendance: big Present / Half / Absent buttons per worker, overtime stepper, one Save. */
export default function PhoneAttendance({
  date,
  projectId,
  projects,
  workers,
}: {
  date: string;
  projectId: number;
  projects: Opt[];
  workers: W[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Record<number, string>>(() =>
    Object.fromEntries(workers.map((w) => [w.id, w.status])),
  );
  const [ot, setOt] = useState<Record<number, number>>(() =>
    Object.fromEntries(workers.map((w) => [w.id, w.ot])),
  );
  const [state, run, pending] = useActionState(saveAttendance, null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulkOt, setBulkOt] = useState(0);
  const toggleSel = (id: number) =>
    setSel((x) => {
      const n = new Set(x);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const applyBulk = (st: string) => {
    setStatus((s) => ({
      ...s,
      ...Object.fromEntries([...sel].map((id) => [id, st])),
    }));
    if (st === "P" || st === "H")
      setOt((o) => ({
        ...o,
        ...Object.fromEntries([...sel].map((id) => [id, bulkOt])),
      }));
    else
      setOt((o) => ({
        ...o,
        ...Object.fromEntries([...sel].map((id) => [id, 0])),
      }));
    setSel(new Set());
  };
  const go = (d: string, p: number) =>
    router.push(`/attendance?date=${d}&project=${p}`);
  const marked = workers.filter((w) => status[w.id]).length;
  const count = (s: string) => workers.filter((w) => status[w.id] === s).length;
  const shown = workers.filter(
    (w) => !q || `${w.name} ${w.trade}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => run(new FormData(e.currentTarget)));
      }}
      className={sel.size > 0 ? "pb-56" : "pb-24"}
    >
      <input type="hidden" name="att_date" value={date} />
      <input type="hidden" name="project_id" value={projectId} />
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Date
          </span>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && go(e.target.value, projectId)}
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Site
          </span>
          <select
            value={projectId}
            onChange={(e) => go(date, Number(e.target.value))}
            className="input"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mb-3 flex items-center gap-2 text-xs">
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-800">
          P {count("P")}
        </span>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
          H {count("H")}
        </span>
        <span className="rounded-full bg-red-100 px-2.5 py-1 font-semibold text-red-700">
          A {count("A")}
        </span>
        <span className="text-slate-500">
          {marked}/{workers.length} marked
        </span>
        <button
          type="button"
          className="ml-auto rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
          onClick={() =>
            setStatus((s) => ({
              ...s,
              ...Object.fromEntries(
                workers.filter((w) => !s[w.id]).map((w) => [w.id, "P"]),
              ),
            }))
          }
        >
          Mark rest Present
        </button>
      </div>
      <div className="mb-3 flex items-center gap-2 text-xs">
        <button
          type="button"
          className="rounded-lg bg-white px-3 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-300"
          onClick={() =>
            setSel(
              sel.size === shown.length
                ? new Set()
                : new Set(shown.map((w) => w.id)),
            )
          }
        >
          {sel.size === shown.length && shown.length > 0
            ? "Unselect all"
            : "Select all"}
        </button>
        <button
          type="button"
          className="rounded-lg bg-white px-3 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-300"
          onClick={() =>
            setSel(new Set(shown.filter((w) => !status[w.id]).map((w) => w.id)))
          }
        >
          Select unmarked
        </button>
        <span className="text-slate-500">{sel.size} selected</span>
      </div>
      {workers.length > 8 && (
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search worker"
          className="input mb-3"
        />
      )}

      <div className="space-y-2.5">
        {shown.map((w) => {
          const st = status[w.id] ?? "";
          return (
            <div
              key={w.id}
              className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200"
            >
              <input type="hidden" name={`status_${w.id}`} value={st} />
              <input
                type="hidden"
                name={`ot_${w.id}`}
                value={st === "P" || st === "H" ? ot[w.id] || 0 : 0}
              />
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <input
                  type="checkbox"
                  checked={sel.has(w.id)}
                  onChange={() => toggleSel(w.id)}
                  aria-label={`Select ${w.name}`}
                  className="mr-2 h-5 w-5 shrink-0 self-center rounded border-slate-300"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900">
                    {w.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {w.trade} · {w.pay}
                    {w.elsewhere && (
                      <span className="text-amber-600">
                        {" "}
                        · marked on another site
                      </span>
                    )}
                  </div>
                </div>
                {st && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {BTN.map((b) => (
                  <button
                    key={b.v}
                    type="button"
                    onClick={() =>
                      setStatus((s) => ({
                        ...s,
                        [w.id]: s[w.id] === b.v ? "" : b.v,
                      }))
                    }
                    className={`rounded-lg py-3 text-sm font-semibold ring-1 transition active:scale-95 ${st === b.v ? b.on : `bg-white ${b.off}`}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              {(st === "P" || st === "H") && (
                <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    Overtime hours
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Less overtime"
                      className="rounded-full bg-white p-1.5 ring-1 ring-slate-300"
                      onClick={() =>
                        setOt((o) => ({
                          ...o,
                          [w.id]: Math.max(0, (o[w.id] || 0) - 0.5),
                        }))
                      }
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-base font-semibold tabular-nums">
                      {ot[w.id] || 0}
                    </span>
                    <button
                      type="button"
                      aria-label="More overtime"
                      className="rounded-full bg-white p-1.5 ring-1 ring-slate-300"
                      onClick={() =>
                        setOt((o) => ({
                          ...o,
                          [w.id]: Math.min(16, (o[w.id] || 0) + 0.5),
                        }))
                      }
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto max-w-2xl">
          {sel.size > 0 && (
            <div className="mb-2 rounded-xl bg-slate-900 p-2.5 text-white">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {sel.size} selected - mark all as:
                </span>
                <span className="flex items-center gap-2">
                  OT
                  <button
                    type="button"
                    aria-label="Less bulk overtime"
                    className="rounded-full bg-slate-700 p-1"
                    onClick={() => setBulkOt((v) => Math.max(0, v - 0.5))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <b className="w-6 text-center tabular-nums">{bulkOt}</b>
                  <button
                    type="button"
                    aria-label="More bulk overtime"
                    className="rounded-full bg-slate-700 p-1"
                    onClick={() => setBulkOt((v) => Math.min(16, v + 0.5))}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => applyBulk("P")}
                  className="rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold"
                >
                  Present
                </button>
                <button
                  type="button"
                  onClick={() => applyBulk("H")}
                  className="rounded-lg bg-amber-500 py-2.5 text-sm font-semibold"
                >
                  Half
                </button>
                <button
                  type="button"
                  onClick={() => applyBulk("A")}
                  className="rounded-lg bg-red-600 py-2.5 text-sm font-semibold"
                >
                  Absent
                </button>
                <button
                  type="button"
                  onClick={() => applyBulk("")}
                  className="rounded-lg bg-slate-600 py-2.5 text-sm font-semibold"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          {state?.error && (
            <div className="alert-error mb-2" role="alert">
              {state.error}
            </div>
          )}
          {state?.ok && !state.error && (
            <div className="alert-ok mb-2" role="status">
              {state.ok}
            </div>
          )}
          <button
            type="submit"
            disabled={pending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-base font-bold text-white active:scale-[0.99] disabled:opacity-60"
          >
            {pending && <Loader2 className="h-5 w-5 animate-spin" />} Save
            attendance
          </button>
        </div>
      </div>
    </form>
  );
}
