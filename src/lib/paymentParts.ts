// Billing / payment parts for an Active or Maintenance site. Not a 'use server' file.
export const PAYMENT_PART_COUNT = 7; // slots the old form still expects
export type PaymentPart = { no: number; amount: number; date: string | null };

/** 1 → "1st payment", 12 → "12th payment", 22 → "22nd payment". */
export function partLabel(no: number): string {
  const teen = no % 100 >= 11 && no % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][no % 10] ?? 'th');
  return `${no}${suffix} payment`;
}
export const PART_LABELS = Array.from({ length: PAYMENT_PART_COUNT }, (_, i) => partLabel(i + 1));

/** At least 7 slots, more if more were saved (empty ones have amount 0 and no date). */
export function partsOf(raw: any): PaymentPart[] {
  const list: PaymentPart[] = Array.isArray(raw) ? raw : [];
  const count = Math.max(PAYMENT_PART_COUNT, ...list.map((p) => p.no));
  return Array.from({ length: count }, (_, i) => {
    const f = list.find((p) => p.no === i + 1);
    return { no: i + 1, amount: f?.amount ?? 0, date: f?.date ?? null };
  });
}

export const partsTotal = (parts: PaymentPart[]) =>
  Math.round(parts.reduce((s, p) => s + (p.amount || 0), 0) * 100) / 100;