'use client';

import { useState } from 'react';
import Link from 'next/link';

const STATUSES = ['Planning', 'Active', 'On Hold', 'Maintenance', 'Completed'];

/** Project status. Choosing Maintenance asks for the maintenance cost and links the site to the Management Plan. */
export function StatusFields({ status, budget, since, note }: { status: string; budget?: number; since?: string; note?: string }) {
  const [s, setS] = useState(status);
  return (
    <>
      <div>
        <label className="label" htmlFor="status">Status</label>
        <select id="status" name="status" required value={s} onChange={(e) => setS(e.target.value)} className="input">{STATUSES.map((x) => <option key={x}>{x}</option>)}</select>
      </div>
      {s === 'Maintenance' && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4 sm:col-span-2 lg:col-span-3">
          <p className="mb-3 text-sm text-amber-900">This site will be moved to the <Link href="/management-plan" className="link font-semibold">Management Plan</Link>, where maintenance costs are tracked.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label" htmlFor="maintenance_budget">Maintenance cost (₹)</label><input id="maintenance_budget" name="maintenance_budget" type="number" min={0} step="any" defaultValue={budget ?? 0} className="input" /></div>
            <div><label className="label" htmlFor="maintenance_since">Maintenance from</label><input id="maintenance_since" name="maintenance_since" type="date" defaultValue={since ?? new Date().toISOString().slice(0, 10)} className="input" /></div>
            <div><label className="label" htmlFor="maintenance_note">Maintenance scope / note</label><input id="maintenance_note" name="maintenance_note" defaultValue={note ?? ''} className="input" /></div>
          </div>
        </div>
      )}
    </>
  );
}
