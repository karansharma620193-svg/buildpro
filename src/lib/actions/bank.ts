'use server';

import { byId, find, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { r2 } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

export async function saveBankAccount(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Enter an account name (e.g. "SBI Current A/c").');
  const p = {
    name, bank_name: nul(str(fd, 'bank_name')), account_no: nul(str(fd, 'account_no')), ifsc: nul(str(fd, 'ifsc')), branch: nul(str(fd, 'branch')),
    opening_balance: num(fd, 'opening_balance'), opening_date: nul(str(fd, 'opening_date')), active: fd.get('active') === 'off' ? 0 : 1,
  };
  if (p.opening_date && !isDate(p.opening_date)) return fail('Enter a valid opening date.');
  if (id) await updateOne('bank_accounts', id, p);
  else await insert('bank_accounts', p);
  refresh('/bank');
  return ok(id ? 'Account updated' : 'Account added');
}

export async function deleteBankAccount(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if ((await find('bank_transactions', { account_id: id })).length) return fail('This account has transactions. Delete them first.');
  await remove('bank_accounts', { id });
  refresh('/bank');
  return ok();
}

/** One entry: Credit (money in), Debit (money out) or Transfer (out of this account, into another one). */
export async function saveBankTransaction(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const accountId = optId(fd, 'account_id');
  const type = str(fd, 'type');
  const date = str(fd, 'txn_date');
  const amount = num(fd, 'amount');
  if (!accountId || !(await byId('bank_accounts', accountId))) return fail('Select the bank account.');
  if (!['Credit', 'Debit', 'Transfer'].includes(type)) return fail('Choose Credit, Debit or Transfer.');
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!(amount > 0)) return fail('Enter the amount.');
  const projectId = optId(fd, 'project_id');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');
  const common = {
    txn_date: date, mode: str(fd, 'mode') || 'NEFT/RTGS', ref: nul(str(fd, 'ref')), party: nul(str(fd, 'party')), category: nul(str(fd, 'category')),
    project_id: projectId, remarks: nul(str(fd, 'remarks')),
  };
  if (type === 'Transfer') {
    const toId = optId(fd, 'to_account_id');
    if (!toId || !(await byId('bank_accounts', toId))) return fail('Select the account the money goes to.');
    if (toId === accountId) return fail('Pick a different account for the transfer.');
    const link = `T${Date.now()}`;
    await insert('bank_transactions', { ...common, account_id: accountId, type: 'Debit', amount, transfer_ref: link, counter_account_id: toId });
    await insert('bank_transactions', { ...common, account_id: toId, type: 'Credit', amount, transfer_ref: link, counter_account_id: accountId });
    refresh('/bank');
    return ok('Transfer recorded');
  }
  await insert('bank_transactions', { ...common, account_id: accountId, type, amount, transfer_ref: null, counter_account_id: null });
  refresh('/bank');
  return ok(`${type} recorded`);
}

export async function deleteBankTransaction(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('bank_transactions', optId(fd, 'id'));
  if (!t) return fail('Entry not found.');
  await remove('bank_transactions', t.transfer_ref ? { transfer_ref: t.transfer_ref } : { id: t.id });
  refresh('/bank');
  return ok();
}
