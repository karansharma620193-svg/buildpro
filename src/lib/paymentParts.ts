// Seven billing / payment parts for an Active or Maintenance site. Not a 'use server' file.
export const PAYMENT_PART_COUNT = 7;
export const PART_LABELS = ['1st payment', '2nd payment', '3rd payment', '4th payment', '5th payment', '6th payment', '7th payment'] as const;
export type PaymentPart = { no: number; amount: number; date: string | null };

/** Always returns 7 slots (empty ones have amount 0 and no date). */
export function partsOf(raw: any): PaymentPart[] {
  const list: PaymentPart[] = Array.isArray(raw) ? raw : [];
  return PART_LABELS.map((_, i) => {
    const f = list.find((p) => p.no === i + 1);
    return { no: i + 1, amount: f?.amount ?? 0, date: f?.date ?? null };
  });
}
export const partsTotal = (parts: PaymentPart[]) => Math.round(parts.reduce((s, p) => s + (p.amount || 0), 0) * 100) / 100;