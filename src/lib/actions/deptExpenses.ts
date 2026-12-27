'use server';

import { redirect } from 'next/navigation';
import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { CA_WORK, DEPT_HEADS, DEV_HEADS, amountPct, pctAmount, type DeptRow } from '../deptExp';
import { PAYMENT_MODES } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** One departmental office expense sheet for a project: each head as a % of the estimate cost value, with the person's name. */
export async function saveDeptExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the project.');
  const date = str(fd, 'exp_date');
  if (!isDate(date)) return fail('Enter a valid date.');
  const estimate = Math.max(0, num(fd, 'estimate_cost'));
  if (!(estimate > 0)) return fail('Enter the estimate cost value.');
  const rows: DeptRow[] = [];
  for (const h of DEPT_HEADS) {
    const pct = Math.max(0, num(fd, `dept_${h.key}_pct`));
    const person = str(fd, `dept_${h.key}_person`);
    const where = h.key === 'other' ? str(fd, 'dept_other_where') : '';
    if (pct > 100) return fail(`${h.label}: percentage cannot be more than 100.`);
    if (!(pct > 0) && !person && !where) continue;
    rows.push({ key: h.key, label: h.label, pct, amount: pctAmount(estimate, pct), person: nul(person), where: nul(where) });
  }
  if (!rows.some((r) => r.pct > 0)) return fail('Enter the percentage for at least one expense.');
  const totalPct = r2(rows.reduce((s, r) => s + r.pct, 0));
  if (totalPct > 100) return fail('The percentages add up to more than 100.');
  const p = { project_id: projectId, exp_date: date, estimate_cost: estimate, rows, total_pct: totalPct, total: r2(rows.reduce((s, r) => s + r.amount, 0)), remarks: nul(str(fd, 'remarks')) };
  const id = optId(fd, 'id');
  if (id) await updateOne('dept_expenses', id, p);
  else await insert('dept_expenses', p);
  refresh('/expenses/departmental');
  redirect('/expenses/departmental');
}

export async function deleteDeptExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('dept_expenses', { id: optId(fd, 'id') });
  refresh('/expenses/departmental');
  return ok();
}

/** One CA (chartered accountant) expense for a project. The amount may be typed directly or worked out from a % of the estimate cost. */
export async function saveCaExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the project.');
  const date = str(fd, 'exp_date');
  if (!isDate(date)) return fail('Enter a valid date.');
  const caName = str(fd, 'ca_name');
  if (!caName) return fail('Enter the CA / firm name.');
  const work = str(fd, 'work');
  if (work && !(CA_WORK as readonly string[]).includes(work)) return fail('Select a valid type of work.');
  const estimate = Math.max(0, num(fd, 'estimate_cost'));
  const amount = Math.max(0, num(fd, 'amount'));
  if (!(amount > 0)) return fail('Enter the CA expense amount.');
  const mode = str(fd, 'paid_mode') || 'Bank';
  if (!(PAYMENT_MODES as readonly string[]).includes(mode)) return fail('Select a valid payment mode.');
  const p = {
    project_id: projectId, exp_date: date, ca_name: caName, work: nul(work), particulars: nul(str(fd, 'particulars')),
    estimate_cost: estimate, pct: amountPct(estimate, amount), amount, paid_mode: mode, ref: nul(str(fd, 'ref')), remarks: nul(str(fd, 'remarks')),
  };
  const id = optId(fd, 'id');
  if (id) await updateOne('ca_expenses', id, p);
  else await insert('ca_expenses', p);
  refresh('/expenses/ca');
  redirect('/expenses/ca');
}

export async function deleteCaExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('ca_expenses', { id: optId(fd, 'id') });
  refresh('/expenses/ca');
  return ok();
}

/** One development expense of a project (site development, levelling, approach road, temporary services...). */
export async function saveDevExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the project.');
  const date = str(fd, 'exp_date');
  if (!isDate(date)) return fail('Enter a valid date.');
  const head = str(fd, 'head');
  if (!(DEV_HEADS as readonly string[]).includes(head)) return fail('Select the development expense head.');
  const estimate = Math.max(0, num(fd, 'estimate_cost'));
  const amount = Math.max(0, num(fd, 'amount'));
  if (!(amount > 0)) return fail('Enter the development expense amount.');
  const mode = str(fd, 'paid_mode') || 'Bank';
  if (!(PAYMENT_MODES as readonly string[]).includes(mode)) return fail('Select a valid payment mode.');
  const p = {
    project_id: projectId, exp_date: date, head, paid_to: nul(str(fd, 'paid_to')), particulars: nul(str(fd, 'particulars')),
    estimate_cost: estimate, pct: amountPct(estimate, amount), amount, paid_mode: mode, ref: nul(str(fd, 'ref')), remarks: nul(str(fd, 'remarks')),
  };
  const id = optId(fd, 'id');
  if (id) await updateOne('dev_expenses', id, p);
  else await insert('dev_expenses', p);
  refresh('/expenses/development');
  redirect('/expenses/development');
}

export async function deleteDevExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('dev_expenses', { id: optId(fd, 'id') });
  refresh('/expenses/development');
  return ok();
}