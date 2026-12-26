import { r2 } from './utils';

export const BANK_CATEGORIES = ['Client receipt', 'Vendor payment', 'Salary / wages', 'Site expense', 'Tax / GST / TDS', 'Loan / EMI', 'Security deposit / EMD', 'Cash deposit / withdrawal', 'Opening / manual balance', 'Other'];

/** Opening balance + credits − debits for one account. */
export const balanceOf = (acc: { id: number; opening_balance?: number }, txns: { account_id: number; type: string; amount: number }[]) =>
  r2((acc.opening_balance ?? 0) + txns.filter((t) => t.account_id === acc.id).reduce((s, t) => s + (t.type === 'Credit' ? t.amount : -t.amount), 0));