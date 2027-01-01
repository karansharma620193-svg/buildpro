import { find, updateOne } from './db';
import { r2 } from './utils';

/** Salaried staff are paid their FULL monthly salary for every month in which they worked at least one day
 *  (a Present or Half-day entry), never salary / days. A month with only Absent entries earns nothing.
 *  The month's salary is shared over the worked days (Present = 1, Half day = 0.5) so the sites they worked on carry it
 *  in proportion to the days marked there; Absent days carry 0. Overtime pay is added on top of each day.
 *  The shares always add up to exactly the monthly salary. */
export async function rebalanceSalary(worker: any, month: string) {
  if (!worker || worker.pay_type !== 'SALARY') return;
  const rows = (await find<any>('attendance', { worker_id: worker.id }))
    .filter((a) => String(a.att_date).startsWith(month))
    .sort((a, b) => (a.att_date < b.att_date ? -1 : a.att_date > b.att_date ? 1 : a.id - b.id));
  if (!rows.length) return;
  const monthly = worker.monthly_salary ?? 0;
  const weight = (st: string) => (st === 'P' ? 1 : st === 'H' ? 0.5 : 0);
  const totalW = rows.reduce((s, r) => s + weight(r.status), 0);
  const lastWorked = rows.reduce((idx, r, i) => (weight(r.status) > 0 ? i : idx), -1);
  let given = 0;
  for (let i = 0; i < rows.length; i++) {
    const w = weight(rows[i].status);
    let share = 0;
    if (totalW > 0 && w > 0) {
      share = i === lastWorked ? r2(monthly - given) : r2((monthly * w) / totalW);
      given = r2(given + share);
    }
    const wage = r2(share + (rows[i].status === 'A' ? 0 : (rows[i].ot_hours ?? 0) * (worker.ot_rate ?? 0)));
    // A salaried worker with a fixed project is charged to that project, wherever attendance was marked.
    const fix: Record<string, unknown> = {};
    if (wage !== rows[i].wage) fix.wage = wage;
    if (worker.project_id && rows[i].project_id !== worker.project_id) fix.project_id = worker.project_id;
    if (Object.keys(fix).length) await updateOne('attendance', rows[i].id, fix);
  }
}

/** Re-works every month of a salaried worker (after the salary or overtime rate changes). */
export async function rebalanceWorker(worker: any) {
  if (!worker || worker.pay_type !== 'SALARY') return;
  const months = new Set((await find<any>('attendance', { worker_id: worker.id })).map((a) => String(a.att_date).slice(0, 7)));
  for (const m of months) await rebalanceSalary(worker, m);
}

/** A worker switched from monthly salary back to a daily wage: restore per-day pay on their attendance rows. */
export async function recomputeDaily(worker: any) {
  for (const a of await find<any>('attendance', { worker_id: worker.id })) {
    const base = a.status === 'P' ? worker.daily_wage : a.status === 'H' ? worker.half_day_wage || worker.daily_wage / 2 : 0;
    const wage = r2(base + (a.status === 'A' ? 0 : (a.ot_hours ?? 0) * (worker.ot_rate ?? 0)));
    if (wage !== a.wage) await updateOne('attendance', a.id, { wage });
  }
}

/** A worker with a fixed project: all their attendance is charged to it (daily-wage workers; salaried ones are handled while re-working the month). */
export async function assignWorkerProject(worker: any) {
  if (!worker?.project_id) return;
  for (const a of await find<any>('attendance', { worker_id: worker.id })) {
    if (a.project_id !== worker.project_id) await updateOne('attendance', a.id, { project_id: worker.project_id });
  }
}

let lastHeal = 0;
/** Self-repair:
 *  1. attendance saved before the "full monthly salary" rule — re-works every salaried worker's months;
 *  2. orphan attendance rows (worker_id no longer exists in workers) — these can never be paid, so their
 *     stale wage is zeroed; otherwise they show up as a phantom Labour cost on the dashboard.
 *  Only rows whose amount is wrong are written, so it is safe to call often; it runs at most once every 20 seconds per server. */
export async function healSalaries(force = false) {
  if (!force && Date.now() - lastHeal < 20000) return;
  lastHeal = Date.now();

  const workers = await find<any>('workers');

  // (1) rebalance salaried workers
  for (const w of workers.filter((w) => w.pay_type === 'SALARY')) await rebalanceWorker(w);

  // (2) zero orphan attendance (worker deleted / attendance imported without a worker master)
  const ids = new Set(workers.map((w) => w.id));
  for (const a of await find<any>('attendance')) {
    if (!ids.has(a.worker_id) && (a.wage ?? 0) !== 0) {
      await updateOne('attendance', a.id, { wage: 0 });
    }
  }
}