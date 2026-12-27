// Shared by the form (live preview), the server action (what gets saved) and the detail page.
// Not a 'use server' file, so it can export constants and plain functions.
export const RATE_TYPES = ['Above', 'Below', 'At Par'] as const;
export const PAYMENT_DURATIONS = ['6 months', '1 year', '2 years', '3 years', '5 years', '7 years'] as const;
export const QUALIFICATIONS = [
  { value: 'Pending', label: 'Pending' },
  { value: 'LOE', label: 'LOE (Letter of Extension)' },
  { value: 'Disqualified', label: 'Disqualified' },
  { value: 'Cancelled', label: 'Tender cancel' },
] as const;
/** Pending, Disqualified and Cancelled show only the EMD refund box; everything else is hidden. */
export const isLimited = (q?: string | null) => q !== 'LOE';

export type MoneyRow = { amount: number; mode: string | null; ref: string | null; date: string | null; status: string };
export type SettleRow = { date: string | null; amount: number; ref: string | null };

/** EMD / APG deposits. Old tenders only have the single flat fields, so they are turned into one row. */
export function moneyRows(t: any, p: 'emd' | 'apg'): MoneyRow[] {
  const list = t?.[`${p}s`];
  if (Array.isArray(list) && list.length) return list;
  const amount = t?.[`${p}_amount`] ?? (p === 'apg' ? t?.additional_performance_security : 0) ?? 0;
  if (!(amount > 0) && !t?.[`${p}_ref`] && !t?.[`${p}_date`]) return [];
  return [{ amount, mode: t?.[`${p}_mode`] ?? null, ref: t?.[`${p}_ref`] ?? null, date: t?.[`${p}_date`] ?? null, status: t?.[`${p}_status`] && !['None'].includes(t[`${p}_status`]) ? t[`${p}_status`] : 'Paid' }];
}
export function settleRows(t: any, p: 'emd' | 'apg'): SettleRow[] {
  const list = t?.[`${p}_settlements`];
  if (Array.isArray(list) && list.length) return list;
  const amount = t?.[`${p}_settlement_amount`] ?? (p === 'emd' ? t?.settlement_amount : 0) ?? 0;
  const date = t?.[`${p}_settlement_date`] ?? (p === 'emd' ? t?.settlement_date : null) ?? null;
  return amount > 0 || date ? [{ date, amount, ref: null }] : [];
}
export const MEMO_DEFAULTS = { sd_pct: 8, it_pct: 1, cgst_pct: 1, sgst_pct: 1, cess_pct: 1, s_fee: 0, royalty: 0 };
export type Memo = typeof MEMO_DEFAULTS;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Estimated cost adjusted by the Above / Below / At Par percentage. */
export function tenderValue(estimated: number, type: string, pct: number) {
  const p = type === 'At Par' ? 0 : Math.max(0, pct || 0);
  const f = type === 'Above' ? 1 + p / 100 : type === 'Below' ? 1 - p / 100 : 1;
  return r2(Math.max(0, estimated || 0) * f);
}

/** Memo of Payment: percentage deductions on the MB Book Amount, then S.FEE and Royalty; the balance is paid By Cheque. */
export function memoOfPayment(base: number, m: Partial<Memo> = {}) {
  const v = { ...MEMO_DEFAULTS, ...m };
  const b = Math.max(0, base || 0);
  const rows = ([['S.D.', 'sd_pct'], ['I.T.', 'it_pct'], ['CGST', 'cgst_pct'], ['SGST', 'sgst_pct'], ['CESS', 'cess_pct']] as const).map(([label, key]) => ({
    label, key, pct: v[key], amount: r2((b * v[key]) / 100),
  }));
  const deductions = r2(rows.reduce((s, r) => s + r.amount, 0) + v.s_fee + v.royalty);
  return { rows, s_fee: v.s_fee, royalty: v.royalty, deductions, byCheque: r2(b - deductions) };
}

// ---- Memo of payment: any number of memos, each with an MB Book amount and 8 numbered deductions ----
export const DEDUCTIONS = [
  { key: 'sd', label: 'S.D.', kind: 'pct', def: 8 },
  { key: 'it', label: 'I.T.', kind: 'pct', def: 1 },
  { key: 'cgst', label: 'CGST', kind: 'pct', def: 1 },
  { key: 'sgst', label: 'SGST', kind: 'pct', def: 1 },
  { key: 'cess', label: 'CESS', kind: 'pct', def: 1 },
  { key: 's_fee', label: 'S.FEE.', kind: 'pct', def: 0 },
  { key: 'tax', label: 'TAX AMOUNT', kind: 'pct', def: 0 },
  { key: 'royalty', label: 'ROYALTY', kind: 'pct', def: 0 },
] as const;
export type MemoDed = { key: string; value: number; remark: string | null };
/** Deductions taken straight off the MB Book amount (table 1, numbered 1 to 7), each with a remark saying what it was deducted for. */
export type MbDed = { name: string | null; amount: number; remark: string | null };
export const MB_DED_COUNT = 7;
export type MemoDoc = { mb_amount: number; mb_deductions?: MbDed[]; deductions: MemoDed[]; cheque_amount: number; credit_date: string | null; ext_value?: number };
export const MAX_EXTENSIONS = 7;
export type ExtRow = { from: string | null; to: string | null; amount: number; withdrawal_date: string | null };

/**
 * Table 1 (MB Book): MB Book amount − numbered deductions = MB Final amount.
 * Table 2 (Memo of payment): percent rows are taken on the MB Final amount; what is left is paid by cheque.
 * With no MB Book deductions the MB Final amount equals the MB Book amount.
 * Time extension (ext_value) is also a percentage of the MB Final amount and is deducted.
 */
export function memoCalc(m: Pick<MemoDoc, 'mb_amount' | 'deductions'> & { mb_deductions?: MbDed[]; ext_value?: number }) {
  const mb = Math.max(0, m.mb_amount || 0);
  const mbRows = (m.mb_deductions ?? []).map((d, i) => ({ no: i + 1, name: d.name, amount: d.amount || 0, remark: d.remark }));
  const mbTotal = r2(mbRows.reduce((s, r) => s + r.amount, 0));
  const mbFinal = r2(mb - mbTotal);
  const base = Math.max(0, mbFinal);
  const rows = DEDUCTIONS.map((d, i) => {
    const f = m.deductions.find((x) => x.key === d.key);
    const value = f?.value ?? d.def;
    return { no: i + 1, key: d.key, label: d.label, kind: d.kind, value, amount: d.kind === 'pct' ? r2((base * value) / 100) : value, remark: f?.remark ?? null };
  });
  const extAmount = r2((base * (m.ext_value || 0)) / 100);
  const total = r2(rows.reduce((s, r) => s + r.amount, 0) + extAmount);
  return { mbRows, mbTotal, mbFinal, rows, extAmount, total, final: r2(base - total) };
}

/** Saved memos. Old tenders only have the single MB Book fields, so they are turned into one memo. */
export function memosOf(t: any): MemoDoc[] {
  if (Array.isArray(t?.memos)) return t.memos;
  if (!(t?.mb_book_amount > 0)) return [];
  const o = t.memo ?? {};
  // Old tenders saved S.FEE and Royalty in rupees: turn them into percentages so the amounts stay the same.
  const asPct = (v?: number) => (v == null ? v : (v * 100) / t.mb_book_amount);
  const val: Record<string, number | undefined> = { sd: o.sd_pct, it: o.it_pct, cgst: o.cgst_pct, sgst: o.sgst_pct, cess: o.cess_pct, s_fee: asPct(o.s_fee), royalty: asPct(o.royalty) };
  return [{ mb_amount: t.mb_book_amount, deductions: DEDUCTIONS.filter((d) => val[d.key] != null).map((d) => ({ key: d.key, value: val[d.key]!, remark: null })), cheque_amount: 0, credit_date: null }];
}

export function extensionsOf(t: any): ExtRow[] {
  if (Array.isArray(t?.extensions)) return t.extensions;
  if (t?.extension_from || t?.extension_to || t?.extension_time_amount > 0) return [{ from: t.extension_from ?? null, to: t.extension_to ?? null, amount: t.extension_time_amount ?? 0, withdrawal_date: null }];
  return [];
}