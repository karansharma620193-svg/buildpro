'use server';

import { byId, find, updateOne } from '../db';
import { writer } from '../auth';
import { r2 } from '../utils';
import { purchaseStock } from './inventory';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

const MODES = ['Cash', 'UPI', 'Bank', 'Cheque'];

/** Records the purchase as before, then adds the payment entered on the same form. */
export async function purchaseStockWithPayment(prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const mode = str(fd, 'pay_mode');
  const typed = str(fd, 'pay_amount');
  const amount = r2(num(fd, 'pay_amount'));
  if (mode && !MODES.includes(mode)) return fail('Choose a payment type.');
  if (typed && !(amount > 0)) return fail('Enter a valid amount paid.');
  if (!mode && typed) return fail('Choose a payment type for the amount paid.');

  const before = new Set((await find<any>('stock_moves')).map((m) => m.id));
  const result = await purchaseStock(prev, fd);
  if (!mode) return result;

  const materialId = optId(fd, 'material_id');
  const added = (await find<any>('stock_moves')).filter(
    (m) => !before.has(m.id) && m.type === 'RECEIPT' && m.ref_type !== 'bill' && (!materialId || m.material_id === materialId),
  );
  // Nothing new means the purchase was not saved, so show its own message.
  if (added.length === 0) return result;
  if (added.length > 1) return ok('Purchase recorded. Add its payment in the table below.');
  const m = added[0];
  const total = r2(m.total_amount ?? m.qty * m.rate);
  const paid = typed ? amount : total; // blank amount = paid in full
  if (paid > total + 0.01) return ok('Purchase recorded, but payment was more than the total. Add it in the table below.');
  await updateOne('stock_moves', m.id, { payments: [{ id: 1, pay_date: m.move_date, amount: paid, mode, ref: nul(str(fd, 'pay_ref')) }] });
  refresh('/inventory');
  return ok('Purchase and payment recorded');
}

/** Payment against a purchase recorded in Material Inventory. Vendor-bill purchases are paid in Vendor Bills. */
export async function addStockPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const m = await byId<any>('stock_moves', optId(fd, 'move_id'));
  if (!m || m.type !== 'RECEIPT') return fail('Purchase not found.');
  if (m.ref_type === 'bill') return fail('Pay this purchase in Vendor Bills.');
  const amount = r2(num(fd, 'amount'));
  const date = str(fd, 'pay_date');
  const mode = str(fd, 'mode');
  if (!(amount > 0)) return fail('Enter the amount paid.');
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!MODES.includes(mode)) return fail('Choose a payment type.');
  const payments: any[] = m.payments ?? [];
  const total = r2(m.total_amount ?? m.qty * m.rate);
  const due = r2(total - payments.reduce((s, p) => s + p.amount, 0));
  if (amount > due + 0.01) return fail(`Amount is more than the due of ₹${due.toLocaleString('en-IN')}.`);
  const id = Math.max(0, ...payments.map((p) => p.id)) + 1;
  await updateOne('stock_moves', m.id, { payments: [...payments, { id, pay_date: date, amount, mode, ref: nul(str(fd, 'ref')) }] });
  refresh('/inventory');
  return ok('Payment recorded');
}

export async function deleteStockPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const m = await byId<any>('stock_moves', optId(fd, 'move_id'));
  if (!m) return fail('Purchase not found.');
  await updateOne('stock_moves', m.id, { payments: (m.payments ?? []).filter((p: any) => p.id !== optId(fd, 'id')) });
  refresh('/inventory');
  return ok();
}