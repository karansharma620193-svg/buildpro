'use server';

import { byId, find, insert, remove, updateOne } from '../db';
import { attendanceWriter, writer } from '../auth';
import { workerBalances } from '../queries';
import { r2 } from '../utils';
import { rebalanceSalary } from '../salary';

import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

/** Save a whole day's attendance. Fields: status_<workerId> (P/H/A/''), ot_<workerId>.
 *  Present = full-day wage, Half day = the worker's half-day wage, Absent = nothing; overtime is added on top. */
export async function saveAttendance(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await attendanceWriter())) return fail(NO_WRITE);
  const date = str(fd, 'att_date');
  const projectId = optId(fd, 'project_id');
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the site these workers were on.');
  const workers = await find<any>('workers', { active: 1 });
  const existing = await find<any>('attendance', { att_date: date });
  let saved = 0;
  const salaried: any[] = [];
  for (const w of workers) {
    const status = str(fd, `status_${w.id}`);
    const prev = existing.find((a) => a.worker_id === w.id);
    if (!status) {
      if (prev) { await remove('attendance', { id: prev.id }); if (w.pay_type === 'SALARY') salaried.push(w); }
      continue;
    }
    if (!['P', 'H', 'A'].includes(status)) continue;
    const ot = status === 'A' ? 0 : Math.max(0, num(fd, `ot_${w.id}`));
    if (ot > 16) return fail(`${w.name}: overtime of ${ot} hours in one day is not possible. Enter the overtime HOURS for the day (0 to 16), not an amount.`);
    // Daily-wage workers earn their own rate per day. Salaried staff get their FULL monthly salary (see lib/salary.ts), so no per-day amount here.
    const base = w.pay_type === 'SALARY' ? 0 : status === 'P' ? w.daily_wage : status === 'H' ? w.half_day_wage || w.daily_wage / 2 : 0;
    const doc = { worker_id: w.id, project_id: w.project_id ? w.project_id : projectId, att_date: date, status, ot_hours: ot, wage: r2(base + ot * (w.ot_rate ?? 0)) };
    if (prev) await updateOne('attendance', prev.id, doc);
    else await insert('attendance', doc);
    if (w.pay_type === 'SALARY') salaried.push(w);
    saved++;
  }
  for (const w of salaried) await rebalanceSalary(w, date.slice(0, 7));
  refresh('/labour');
  return ok(`Attendance saved for ${saved} worker${saved === 1 ? '' : 's'}`);
}

export async function addAdvance(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const workerId = optId(fd, 'worker_id');
  const personName = str(fd, 'person_name');
  const amount = num(fd, 'amount');
  const date = str(fd, 'adv_date');
  // Any person on the roll (active or not) or anyone else, by name.
  if (workerId && !(await byId('workers', workerId))) return fail('Worker not found.');
  if (!workerId && !personName) return fail('Select a person from the list or type the name of the person.');
  if (!(amount > 0)) return fail('Enter the advance amount.');
  if (!isDate(date)) return fail('Enter a valid date.');
  await insert('labour_advances', { worker_id: workerId, person_name: workerId ? null : personName, mode: str(fd, 'mode') || 'Cash', project_id: optId(fd, 'project_id'), adv_date: date, amount, note: nul(str(fd, 'note')) });
  refresh('/labour');
  return ok('Advance recorded');
}

export async function deleteAdvance(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const a = await byId<any>('labour_advances', id);
  if (!a) return fail('Entry not found.');
  const bal = a.worker_id ? (await workerBalances('9999-12-31')).find((w) => w.id === a.worker_id) : null;
  if (bal && bal.advance_balance < a.amount - 0.01) return fail('Part of this advance was already recovered from wages, so it cannot be deleted.');
  await remove('labour_advances', { id });
  refresh('/labour');
  return ok();
}

/** Settle wages for the ticked workers up to a date, recovering advances. */
export async function settleWages(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const upto = str(fd, 'upto');
  const payDate = str(fd, 'pay_date');
  const mode = str(fd, 'mode') || 'Cash';
  if (!isDate(upto) || !isDate(payDate)) return fail('Enter valid dates.');
  const balances = await workerBalances(upto);
  const picked = balances.filter((w) => fd.get(`pay_${w.id}`) === 'on' && w.due > 0);
  if (!picked.length) return fail('Tick at least one worker who has wages due.');
  let total = 0;
  for (const w of picked) {
    const rec = r2(Math.min(Math.max(0, num(fd, `rec_${w.id}`)), w.advance_balance, w.due));
    const net = r2(w.due - rec);
    await insert('wage_payments', { worker_id: w.id, pay_date: payDate, upto_date: upto, gross: w.due, advance_recovered: rec, net_paid: net, mode, note: null });
    total += net;
  }
  refresh('/labour');
  return ok(`Paid ₹${total.toLocaleString('en-IN')} to ${picked.length} worker${picked.length > 1 ? 's' : ''}`);
}

export async function deleteWagePayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('wage_payments', { id: optId(fd, 'id') });
  refresh('/labour');
  return ok();
}

/** Mark (or clear) attendance for chosen workers across a date range. Fields: worker_ids (many), from, to, status (P/H/A/CLEAR), project_id, ot_hours, skip_sun, keep_existing. */
export async function saveAttendanceRange(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const from = str(fd, 'from');
  const to = str(fd, 'to');
  const status = str(fd, 'status');
  const projectId = optId(fd, 'project_id');
  const ids = new Set(fd.getAll('worker_ids').map((x) => Number(x)).filter((n) => n > 0));
  if (!isDate(from) || !isDate(to)) return fail('Enter a valid From and To date.');
  if (to < from) return fail('The To date must not be before the From date.');
  if (!['P', 'H', 'A', 'CLEAR'].includes(status)) return fail('Choose Present, Half day, Absent or Clear.');
  if (!ids.size) return fail('Tick at least one worker.');
  if (status !== 'CLEAR' && (!projectId || !(await byId('projects', projectId)))) return fail('Select the site for these days.');

  const dates: string[] = [];
  for (let d = new Date(from + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    if (fd.get('skip_sun') === 'on' && d.getUTCDay() === 0) continue;
    dates.push(d.toISOString().slice(0, 10));
    if (dates.length > 366) return fail('Choose a range of at most one year.');
  }
  if (!dates.length) return fail('No days left in that range.');
  const workers = (await find<any>('workers', {})).filter((w) => ids.has(w.id));
  if (!workers.length) return fail('Worker not found.');
  if (workers.length * dates.length > 4000) return fail('Too many entries at once. Use a shorter range or fewer workers.');

  const keep = fd.get('keep_existing') === 'on';
  const ot = status === 'A' || status === 'CLEAR' ? 0 : Math.max(0, num(fd, 'ot_hours'));
  if (ot > 16) return fail('Overtime per day must be between 0 and 16 hours. Enter hours, not an amount.');
  const existing = (await find<any>('attendance')).filter((a) => a.att_date >= from && a.att_date <= to && ids.has(a.worker_id));
  const key = (wid: number, d: string) => `${wid}|${d}`;
  const have = new Map(existing.map((a) => [key(a.worker_id, a.att_date), a]));
  let done = 0, skipped = 0;
  for (const w of workers) {
    const base = w.pay_type === 'SALARY' ? 0 : status === 'P' ? w.daily_wage : status === 'H' ? w.half_day_wage || w.daily_wage / 2 : 0;
    for (const d of dates) {
      const prev = have.get(key(w.id, d));
      if (status === 'CLEAR') { if (prev) { await remove('attendance', { id: prev.id }); done++; } continue; }
      if (prev && keep) { skipped++; continue; }
      const doc = { worker_id: w.id, project_id: w.project_id ? w.project_id : projectId, att_date: d, status, ot_hours: ot, wage: r2(base + ot * (w.ot_rate ?? 0)) };
      if (prev) await updateOne('attendance', prev.id, doc);
      else await insert('attendance', doc);
      done++;
    }
    if (w.pay_type === 'SALARY') for (const m of new Set(dates.map((d) => d.slice(0, 7)))) await rebalanceSalary(w, m);
  }
  refresh('/labour');
  const label = status === 'CLEAR' ? 'cleared' : status === 'P' ? 'marked present' : status === 'H' ? 'marked half day' : 'marked absent';
  return ok(`${done} day${done === 1 ? '' : 's'} ${label} for ${workers.length} worker${workers.length === 1 ? '' : 's'}${skipped ? ` (${skipped} already marked, kept)` : ''}`);
}