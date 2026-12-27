'use server';

import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { CONTRACT_MODES, contractTotals } from '../contracts';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

// Keep this list the same as UNITS in components/ContractFields.tsx.
const UNITS = ['Square Metre', 'Square Feet', 'Meter', 'Inch', 'Feet'];

/** Rate contract with a vendor / subcontractor: a named rate per unit, quantity, advance and payment mode. */
export async function saveContract(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const vendorId = optId(fd, 'vendor_id');
  if (!vendorId || !(await byId('vendors', vendorId))) return fail('Select the vendor / subcontractor.');
  const name = str(fd, 'contract_name');
  if (!name) return fail('Enter the contract rate name.');
  const existing = id ? await byId<any>('rate_contracts', id) : null;
  if (id && !existing) return fail('Contract not found.');
  const unit = str(fd, 'unit');
  // An old contract may keep the unit it was saved with.
  if (!UNITS.includes(unit) && !(existing && unit === existing.unit)) return fail('Choose Square Metre, Square Feet, Meter, Inch or Feet.');
  const rate = num(fd, 'rate');
  const quantity = Math.max(0, num(fd, 'quantity'));
  if (!(rate > 0)) return fail('Enter the rate.');
  const advance = Math.max(0, num(fd, 'advance_amount'));
  const mode = str(fd, 'mode_of_payment') || 'Bank';
  if (!(CONTRACT_MODES as readonly string[]).includes(mode)) return fail('Choose a mode of payment.');
  const date = str(fd, 'contract_date');
  const advDate = str(fd, 'advance_date');
  if (date && !isDate(date)) return fail('Enter a valid contract date.');
  if (advDate && !isDate(advDate)) return fail('Enter a valid advance date.');
  const projectId = optId(fd, 'project_id');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');
  const payments = existing?.payments ?? [];
  const t = contractTotals({ quantity, rate, advance_amount: advance, payments });
  if (quantity > 0 && advance > t.amount + 0.001) return fail('Advance cannot be more than the contract amount.');
  const p = {
    vendor_id: vendorId, project_id: projectId, contract_name: name, unit, rate, quantity, amount: t.amount, advance_amount: advance, advance_date: nul(advDate),
    mode_of_payment: mode, contract_date: nul(date), status: str(fd, 'status') === 'Closed' ? 'Closed' : 'Active', remarks: nul(str(fd, 'remarks')), payments,
  };
  if (id) await updateOne('rate_contracts', id, p);
  else await insert('rate_contracts', p);
  refresh('/vendors/contracts');
  return ok(id ? 'Contract updated' : 'Contract saved');
}

export async function addContractPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const c = await byId<any>('rate_contracts', optId(fd, 'contract_id'));
  if (!c) return fail('Contract not found.');
  const amount = num(fd, 'amount');
  const date = str(fd, 'pay_date');
  if (!(amount > 0)) return fail('Enter the amount paid.');
  if (!isDate(date)) return fail('Enter a valid date.');
  const bal = contractTotals(c).balance;
  if (c.quantity > 0 && amount > bal + 0.01) return fail(`Amount is more than the balance of ₹${bal.toLocaleString('en-IN')}.`);
  const mode = str(fd, 'mode') || c.mode_of_payment;
  const payments = [...(c.payments ?? []), { id: Math.max(0, ...(c.payments ?? []).map((x: any) => x.id)) + 1, pay_date: date, amount, mode, ref: nul(str(fd, 'ref')) }];
  await updateOne('rate_contracts', c.id, { payments });
  refresh('/vendors/contracts');
  return ok('Payment recorded');
}

export async function deleteContractPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const c = await byId<any>('rate_contracts', optId(fd, 'contract_id'));
  if (!c) return fail('Contract not found.');
  await updateOne('rate_contracts', c.id, { payments: (c.payments ?? []).filter((x: any) => x.id !== optId(fd, 'id')) });
  refresh('/vendors/contracts');
  return ok();
}

export async function deleteContract(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('rate_contracts', { id: optId(fd, 'id') });
  refresh('/vendors/contracts');
  return ok();
}c