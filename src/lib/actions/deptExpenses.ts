'use server';

import { redirect } from 'next/navigation';
import { byId, count, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { CA_SERVICES, DEPT_HEADS, DEV_HEADS, amountPct, isOtherHead, pctAmount, type CaRow, type DeptRow } from '../deptExp';
import { PAYMENT_MODES } from '../utils';
import { MAX_CA_RECEIPTS, checkUpload, deleteDocs, saveUpload } from '../files';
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
    const where = isOtherHead(h.key) ? str(fd, `dept_${h.key}_where`) : '';
    const advance = Math.max(0, num(fd, `dept_${h.key}_advance`));
    const advDate = str(fd, `dept_${h.key}_advance_date`);
    if (pct > 100) return fail(`${h.label}: percentage cannot be more than 100.`);
    if (advDate && !isDate(advDate)) return fail(`${h.label}: enter a valid advance date.`);
    if (advance > 0 && !advDate) return fail(`${h.label}: enter the date of the advance.`);
    if (!(pct > 0) && !person && !where && !(advance > 0)) continue;
    const amount = pctAmount(estimate, pct);
    if (advance > amount + 0.005 && amount > 0) return fail(`${h.label}: the advance is more than the expense amount.`);
    rows.push({ key: h.key, label: h.label, pct, amount, person: nul(person), where: nul(where), advance, advance_date: advance > 0 ? advDate : null });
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

/** CA expenses of a project: one amount per service (Audit, ITR, Company Audit, ROC, Turnover Certificate, Other), saved as one sheet. */
export async function saveCaExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  // CA expenses are no longer tied to a project; an entry saved earlier keeps the project it already had.
  const editId = optId(fd, 'id');
  const projectId: number | null = editId ? ((await byId<any>('ca_expenses', editId))?.project_id ?? null) : null;
  const date = str(fd, 'exp_date');
  if (!isDate(date)) return fail('Enter a valid date.');
  const caName = str(fd, 'ca_name');
  if (!caName) return fail('Enter the CA / firm name.');
  const estimate = Math.max(0, num(fd, 'estimate_cost'));
  const mode = str(fd, 'paid_mode') || 'Bank';
  if (!(PAYMENT_MODES as readonly string[]).includes(mode)) return fail('Select a valid payment mode.');
  const rows: CaRow[] = [];
  for (const sv of [...CA_SERVICES, { key: 'other', label: 'Other' }]) {
    const amount = Math.max(0, num(fd, `ca_${sv.key}_amount`));
    const remark = str(fd, `ca_${sv.key}_remark`);
    const label = sv.key === 'other' ? str(fd, 'ca_other_name') || 'Other' : sv.label;
    if (!(amount > 0)) continue;
    rows.push({ key: sv.key, label, amount, pct: amountPct(estimate, amount), remark: nul(remark) });
  }
  if (rows.length === 0) return fail('Enter the amount for at least one service.');
  const total = r2(rows.reduce((t, r) => t + r.amount, 0));
  const p = {
    project_id: projectId, exp_date: date, ca_name: caName, rows, estimate_cost: estimate, pct: amountPct(estimate, total), amount: total,
    paid_mode: mode, ref: nul(str(fd, 'ref')), remarks: nul(str(fd, 'remarks')),
  };
  const id = optId(fd, 'id');

  // Payment receipts (date + department + file), up to 9 per entry. Checked first so a bad file saves nothing.
  const slots: { i: number; file: File; date: string; dept: string | null; remarks: string | null }[] = [];
  for (let i = 0; i < MAX_CA_RECEIPTS; i++) {
    const file = fd.get(`rcpt_file_${i}`);
    if (!file || typeof file === 'string' || file.size === 0) continue;
    const err = await checkUpload(file);
    if (err) return fail(err);
    const rd = str(fd, `rcpt_date_${i}`) || date;
    if (!isDate(rd)) return fail(`Receipt ${i + 1}: enter a valid date.`);
    slots.push({ i, file, date: rd, dept: nul(str(fd, `rcpt_dept_${i}`)), remarks: nul(str(fd, `rcpt_remarks_${i}`)) });
  }
  const existing = id ? await count('documents', { ref_type: 'ca_expense', ref_id: id }) : 0;
  if (existing + slots.length > MAX_CA_RECEIPTS) return fail(`Only ${MAX_CA_RECEIPTS} receipts can be stored per entry (${existing} already saved).`);

  const saved = id ?? (await insert('ca_expenses', p));
  if (id) await updateOne('ca_expenses', id, p);
  for (const s of slots) {
    const err = await saveUpload(s.file, { project_id: projectId, kind: 'CA_RECEIPT', ref_type: 'ca_expense', ref_id: saved, title: `${caName} · receipt`, doc_date: s.date, department: s.dept, remarks: s.remarks, uploaded_by: user.name });
    if (err) return fail(`Entry saved, but receipt ${s.i + 1} was not attached: ${err}`);
  }
  refresh('/expenses/ca', '/documents');
  redirect('/expenses/ca');
}

export async function deleteCaExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  await remove('ca_expenses', { id });
  await deleteDocs({ ref_type: 'ca_expense', ref_id: id });
  refresh('/expenses/ca', '/documents');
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