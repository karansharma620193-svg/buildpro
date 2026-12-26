import { r2 } from './utils';

export const CONTRACT_UNITS = ['Square Feet', 'Flat Feet', 'Meter'] as const;
export const CONTRACT_MODES = ['Bank', 'Cash', 'UPI', 'Cheque', 'NEFT/RTGS'] as const;

/** Contract amount = quantity × rate. Balance = amount − advance − payments made so far. */
export function contractTotals(c: { quantity?: number; rate?: number; advance_amount?: number; payments?: { amount: number }[] }) {
  const amount = r2((c.quantity ?? 0) * (c.rate ?? 0));
  const advance = c.advance_amount ?? 0;
  const paid = r2((c.payments ?? []).reduce((s, p) => s + p.amount, 0));
  return { amount, advance, paid, balance: r2(amount - advance - paid) };
}
