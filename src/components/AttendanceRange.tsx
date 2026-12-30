"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { saveAttendanceRange } from "@/lib/actions/labour";

type Opt = { id: number; label: string };

/** Mark Present / Half day / Absent (or clear) for several workers over any date range. */
export default function AttendanceRange({
  workers,
  projects,
  defaultDate,
  defaultProject,
}: {
  workers: Opt[];
  projects: Opt[];
  defaultDate: string;
  defaultProject: number;
}) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState("P");
  const all = picked.size === workers.length && workers.length > 0;
  const toggle = (id: number) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <ActionForm
      action={saveAttendanceRange}
      submitLabel="Apply to date range"
      className="p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="rg_from">
            From date
          </label>
          <input
            id="rg_from"
            name="from"
            type="date"
            defaultValue={defaultDate}
            required
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="rg_to">
            To date
          </label>
          <input
            id="rg_to"
            name="to"
            type="date"
            defaultValue={defaultDate}
            required
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="rg_status">
            Mark as
          </label>
          <select
            id="rg_status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input"
          >
            <option value="P">Present</option>
            <option value="H">Half day</option>
            <option value="A">Absent</option>
            <option value="CLEAR">Clear (not marked)</option>
          </select>
        </div>
        {status !== "CLEAR" && (
          <div>
            <label className="label" htmlFor="rg_project">
              Site
            </label>
            <select
              id="rg_project"
              name="project_id"
              defaultValue={defaultProject}
              className="input"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {(status === "P" || status === "H") && (
          <div>
            <label className="label" htmlFor="rg_ot">
              OT hours each day (optional)
            </label>
            <input
              id="rg_ot"
              name="ot_hours"
              type="number"
              min={0}
              step="0.5"
              placeholder="0"
              className="input"
            />
          </div>
        )}
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
          <input
            type="checkbox"
            name="skip_sun"
            className="h-4 w-4 rounded border-slate-300"
          />{" "}
          Skip Sundays
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
          <input
            type="checkbox"
            name="keep_existing"
            className="h-4 w-4 rounded border-slate-300"
          />{" "}
          Keep days already marked
        </label>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <span className="label !mb-0">Workers ({picked.size} selected)</span>
          <button
            type="button"
            className="link text-xs"
            onClick={() =>
              setPicked(all ? new Set() : new Set(workers.map((w) => w.id)))
            }
          >
            {all ? "Clear all" : "Select all"}
          </button>
        </div>
        <div className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {workers.map((w) => (
            <label key={w.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="worker_ids"
                value={w.id}
                checked={picked.has(w.id)}
                onChange={() => toggle(w.id)}
                className="h-4 w-4 rounded border-slate-300"
              />{" "}
              {w.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Existing marks in the range are replaced unless “Keep days already
          marked” is ticked. Salaried workers still get their full monthly
          salary, shared over the days marked.
        </p>
      </div>
    </ActionForm>
  );
}
