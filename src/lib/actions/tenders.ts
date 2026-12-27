'use server';

import { redirect } from 'next/navigation';
import { byId, find, findOne, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { rankBidders } from '../utils';
import { DEDUCTIONS, MAX_EXTENSIONS, MB_DED_COUNT, PAYMENT_DURATIONS, QUALIFICATIONS, RATE_TYPES, extensionsOf, isLimited, memoCalc, memosOf, moneyRows, settleRows, tenderValue, type ExtRow, type MbDed, type MemoDoc, type MoneyRow, type SettleRow } from '../tenderMemo';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

const STATUSES = ['Draft', 'Submitted', 'Opened', 'Won', 'Lost', 'Cancelled'];
const EMD_KEEP = ['Paid', 'Adjusted', 'Forfeited'];
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Repeating rows (EMD / APG deposits, settlements) are posted as <prefix>_<field>_<index> plus <prefix>_count. */
function rows(fd: FormData, prefix: string, fields: string[]) {
  const count = Math.min(50, Math.max(0, Math.floor(num(fd, `${prefix}_count`))));
  const out: Record<string, string>[] = [];
  for (let i = 0; i < count; i++) out.push(Object.fromEntries(fields.map((f) => [f, str(fd, `${prefix}_${f}_${i}`)])));
  return out;
}

export async function saveTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const tenderNo = str(fd, 'tender_no');
  const name = str(fd, 'name');
  if (!tenderNo || !name) return fail('Tender number and name are required.');

  const qualification = str(fd, 'qualification') || 'Pending';
  if (!QUALIFICATIONS.some((q) => q.value === qualification)) return fail('Invalid qualification.');
  // Only a tender qualified with LOE shows the full form. Pending, Disqualified and Tender cancel show just the EMD refund box.
  const limited = isLimited(qualification);
  // Disqualified and Cancelled clear the hidden sections. Pending keeps whatever was saved, so nothing is lost by accident.
  const clear = qualification === 'Disqualified' || qualification === 'Cancelled';
  const existing = id ? await byId<any>('tenders', id) : null;
  const m = (k: string) => Math.max(0, num(fd, k));
  const only = (k: string) => (limited ? '' : str(fd, k));

  const dates: Record<string, string> = {
    submission_date: str(fd, 'submission_date'), opening_date: str(fd, 'opening_date'), refund_date: limited ? str(fd, 'refund_date') : '',
    work_order_date: only('work_order_date'), start_date: only('start_date'), expiry_date: only('expiry_date'),
  };
  for (const v of Object.values(dates)) if (v && !isDate(v)) return fail('Enter valid dates.');
  if (dates.start_date && dates.expiry_date && dates.expiry_date < dates.start_date) return fail('Expiry date must be on or after the start date.');
  if (dates.work_order_date && dates.start_date && dates.start_date < dates.work_order_date) return fail('Start date cannot be before the work order date.');

  const rateType = str(fd, 'rate_type') || existing?.rate_type || 'At Par';
  if (!(RATE_TYPES as readonly string[]).includes(rateType)) return fail('Select Above, Below or At Par.');
  const ratePct = limited ? (existing?.rate_pct ?? 0) : rateType === 'At Par' ? 0 : num(fd, 'rate_pct');
  if (ratePct < 0 || (rateType === 'Below' && ratePct > 100)) return fail('Enter a valid percentage.');
  const estimated = m('estimated_cost');

  // EMD and APG: any number of deposits.
  let emds: MoneyRow[] = moneyRows(existing, 'emd');
  let apgs: MoneyRow[] = moneyRows(existing, 'apg');
  const toMoney = (list: Record<string, string>[], label: string): MoneyRow[] | string => {
    const out: MoneyRow[] = [];
    for (const r of list) {
      const amount = Math.max(0, Number(r.amount) || 0);
      if (!(amount > 0) && !r.ref && !r.date) continue;
      if (r.date && !isDate(r.date)) return `Enter a valid ${label} date.`;
      out.push({ amount, mode: nul(r.mode), ref: nul(r.ref), date: nul(r.date), status: amount <= 0 ? 'None' : EMD_KEEP.includes(r.status) ? r.status : 'Paid' });
    }
    return out;
  };
  const settle = (list: Record<string, string>[], label: string): SettleRow[] | string => {
    const out: SettleRow[] = [];
    for (const r of list) {
      const amount = Math.max(0, Number(r.amount) || 0);
      if (!(amount > 0) && !r.date && !r.ref) continue;
      if (r.date && !isDate(r.date)) return `Enter a valid ${label} settlement date.`;
      out.push({ date: nul(r.date), amount, ref: nul(r.ref) });
    }
    return out;
  };
  let emdSettle: SettleRow[] = settleRows(existing, 'emd');
  let apgSettle: SettleRow[] = settleRows(existing, 'apg');
  if (!limited) {
    const e = toMoney(rows(fd, 'emd', ['amount', 'mode', 'ref', 'date', 'status']), 'EMD'); if (typeof e === 'string') return fail(e); emds = e;
    const a = toMoney(rows(fd, 'apg', ['amount', 'mode', 'ref', 'date', 'status']), 'APG'); if (typeof a === 'string') return fail(a); apgs = a;
    const es = settle(rows(fd, 'emd_settle', ['date', 'amount', 'ref']), 'EMD'); if (typeof es === 'string') return fail(es); emdSettle = es;
    const as = settle(rows(fd, 'apg_settle', ['date', 'amount', 'ref']), 'APG'); if (typeof as === 'string') return fail(as); apgSettle = as;
  } else if (clear) {
    apgs = []; emdSettle = []; apgSettle = [];
  }
  const knownEmd = r2(moneyRows(existing, 'emd').reduce((t, r) => t + r.amount, 0)); // the EMD boxes are hidden in the limited view

  // LOE: no refund at all. Pending / Disqualified / Cancelled: EMD refund allowed.
  let loeValue = 0, refundAmt = 0, refundDate: string | null = null;
  let processingFee = 0, tenderFee = 0;
  if (qualification === 'LOE') {
    loeValue = m('loe_value');
    if (!(loeValue > 0)) return fail('Enter the LOE value.');
    if (num(fd, 'refund_amount') > 0) return fail('Refund is not possible once the tender is qualified (LOE).');
  } else {
    refundAmt = m('refund_amount');
    if (knownEmd > 0 && refundAmt > knownEmd) return fail('EMD refund amount cannot be more than the EMD.');
    if (refundAmt > 0 && !dates.refund_date) return fail('Enter the EMD refund date.');
    refundDate = refundAmt > 0 ? dates.refund_date : null;
    if (qualification === 'Cancelled') { processingFee = m('tender_processing_fee'); tenderFee = m('tender_fee'); }
  }
  if (limited && refundAmt > 0 && knownEmd > 0) emds = emds.map((r) => ({ ...r, status: 'Refunded' }));

  const duration = only('payment_duration');
  if (duration && !(PAYMENT_DURATIONS as readonly string[]).includes(duration)) return fail('Select a valid payment duration.');

  // Memo of payment (any number) and time extension / withdrawal records (up to 7).
  let memos: MemoDoc[] = memosOf(existing);
  let extensions: ExtRow[] = extensionsOf(existing);
  if (!limited) {
    memos = [];
    const mc = Math.min(20, Math.max(0, Math.floor(num(fd, 'memo_count'))));
    for (let i = 0; i < mc; i++) {
      const mb = Math.max(0, num(fd, `memo_${i}_mb`));
      const cheque = Math.max(0, num(fd, `memo_${i}_cheque`));
      const credit = str(fd, `memo_${i}_credit`);
      if (!(mb > 0) && !(cheque > 0) && !credit && !(num(fd, `memo_${i}_extval`) > 0)) continue;
      if (credit && !isDate(credit)) return fail('Enter a valid cheque credit date.');
      const deductions = DEDUCTIONS.map((d, j) => {
        const raw = str(fd, `memo_${i}_d${j}`);
        const v = raw === '' ? d.def : Math.max(0, num(fd, `memo_${i}_d${j}`));
        return { key: d.key, value: d.kind === 'pct' ? Math.min(100, v) : v, remark: null };
      });
      const mbDeductions: MbDed[] = [];
      for (let j = 0; j < MB_DED_COUNT; j++) {
        const name = str(fd, `memo_${i}_mbd${j}_name`), remark = str(fd, `memo_${i}_mbd${j}_remark`), amount = Math.max(0, num(fd, `memo_${i}_mbd${j}_amount`));
        if (!name && !remark && !(amount > 0)) continue;
        mbDeductions.push({ name: nul(name), amount, remark: nul(remark) });
      }
      const doc: MemoDoc = { mb_amount: mb, mb_deductions: mbDeductions, deductions, cheque_amount: cheque, credit_date: nul(credit), ext_value: Math.max(0, num(fd, `memo_${i}_extval`)) };
      const calc = memoCalc(doc);
      if (mb > 0 && calc.mbFinal < 0) return fail(`MB Book ${i + 1}: deductions are more than the MB Book amount.`);
      if (mb > 0 && calc.final < 0) return fail(`Memo of payment ${i + 1}: deductions are more than the MB Final amount.`);
      memos.push(doc);
    }
    extensions = [];
    const ec = Math.min(MAX_EXTENSIONS, Math.max(0, Math.floor(num(fd, 'ext_count'))));
    for (let i = 0; i < ec; i++) {
      const from = str(fd, `ext_from_${i}`), to = str(fd, `ext_to_${i}`), wd = str(fd, `ext_wdate_${i}`), amount = Math.max(0, num(fd, `ext_amount_${i}`));
      if (!from && !to && !wd && !(amount > 0)) continue;
      for (const v of [from, to, wd]) if (v && !isDate(v)) return fail('Enter valid time extension dates.');
      if (from && to && to < from) return fail(`Time extension ${i + 1}: end date is before the start date.`);
      extensions.push({ from: nul(from), to: nul(to), amount, withdrawal_date: nul(wd) });
    }
  } else if (clear) {
    memos = []; extensions = [];
  }

  const clash = await findOne<{ id: number }>('tenders', { tender_no: tenderNo });
  if (clash && clash.id !== id) return fail('A tender with this number already exists.');

  const sum = (l: { amount: number }[]) => r2(l.reduce((t, r) => t + r.amount, 0));
  const first = <T,>(l: T[]) => l[0];
  const flat = (p: 'emd' | 'apg', l: MoneyRow[]) => ({
    [`${p}s`]: l, [`${p}_amount`]: sum(l), [`${p}_mode`]: first(l)?.mode ?? null, [`${p}_ref`]: first(l)?.ref ?? null, [`${p}_date`]: first(l)?.date ?? null,
    [`${p}_status`]: l.length === 0 || sum(l) <= 0 ? 'None' : l.some((r) => r.status === 'Paid') ? 'Paid' : l.every((r) => r.status === 'Refunded') ? 'Refunded' : first(l).status,
  });
  const flatSettle = (p: 'emd' | 'apg', l: SettleRow[]) => ({
    [`${p}_settlements`]: l, [`${p}_settlement_amount`]: sum(l), [`${p}_settlement_date`]: l.map((r) => r.date).filter(Boolean).sort().pop() ?? null,
  });

  const p: Record<string, any> = {
    tender_no: tenderNo, nit_no: nul(str(fd, 'nit_no')), group_no: nul(str(fd, 'group_no')), name, department: nul(str(fd, 'department')), location: nul(str(fd, 'location')),
    agency_name: nul(str(fd, 'agency_name')), agency_address: nul(str(fd, 'agency_address')),
    qualification, loe_value: loeValue, refund_amount: refundAmt, refund_date: refundDate, emd_refund_date: refundDate,
    tender_processing_fee: processingFee, tender_fee: tenderFee,
    ...flat('emd', emds), ...flat('apg', apgs), ...flatSettle('emd', emdSettle), ...flatSettle('apg', apgSettle),
    estimated_cost: estimated, rate_type: rateType, rate_pct: ratePct, tender_value: tenderValue(estimated, rateType, ratePct),
    submission_date: nul(dates.submission_date), opening_date: nul(dates.opening_date),
  };
  if (!limited || clear) {
    Object.assign(p, {
      work_order_no: limited ? null : nul(str(fd, 'work_order_no')), work_order_date: nul(dates.work_order_date), start_date: nul(dates.start_date), expiry_date: nul(dates.expiry_date),
      payment_duration: nul(duration),
    });
  }
  if (!limited || clear) p.memos = memos, p.extensions = extensions;
  if (!limited) p.notes = nul(str(fd, 'notes'));
  const defaults = { notes: null };
  let tid = id;
  try {
    if (id) await updateOne('tenders', id, p);
    else tid = await insert('tenders', { ...defaults, ...p, our_quote: 0, status: 'Draft', project_id: null, bidders: [] });
  } catch (e) {
    return fail(uniqueError(e, 'A tender with this number already exists.') ?? 'Could not save the tender.');
  }
  refresh('/tenders');
  redirect(`/tenders/${tid}`);
}

export async function deleteTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('tenders', { id: optId(fd, 'id') });
  refresh('/tenders');
  redirect('/tenders');
}

/** Adds a bidder to the tender with the amount they quoted and the security money (EMD) they deposited. */
export async function addBidder(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const tender = await byId<any>('tenders', optId(fd, 'tender_id'));
  if (!tender) return fail('Tender not found.');
  const name = str(fd, 'bidder_name');
  const amount = num(fd, 'quoted_amount');
  if (!name) return fail('Enter the bidder name.');
  if (!(amount > 0)) return fail('Enter the quoted amount.');
  const security = Math.max(0, num(fd, 'security_money'));
  const bidders: any[] = tender.bidders ?? [];
  if (bidders.some((b) => b.bidder_name.toLowerCase() === name.toLowerCase())) return fail('This bidder is already in the list. Remove it first to change the quote.');
  const isOurs = fd.get('is_ours') === 'on';
  if (isOurs && bidders.some((b) => b.is_ours)) return fail('Your own bid is already entered.');
  const next = [...bidders, { id: Math.max(0, ...bidders.map((b) => b.id)) + 1, bidder_name: name, quoted_amount: amount, security_money: security, security_ref: nul(str(fd, 'security_ref')), is_ours: isOurs ? 1 : 0, note: nul(str(fd, 'note')) }];
  await updateOne('tenders', tender.id, { bidders: next, ...(isOurs ? { our_quote: amount } : {}) });
  refresh(`/tenders/${tender.id}`);
  const rank = rankBidders(next).find((b) => b.bidder_name === name)!.rank;
  return ok(`${name} added — currently L${rank}`);
}

export async function removeBidder(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const tender = await byId<any>('tenders', optId(fd, 'tender_id'));
  const bid = optId(fd, 'id');
  if (!tender) return fail('Tender not found.');
  const gone = (tender.bidders ?? []).find((b: any) => b.id === bid);
  await updateOne('tenders', tender.id, { bidders: (tender.bidders ?? []).filter((b: any) => b.id !== bid), ...(gone?.is_ours ? { our_quote: 0 } : {}) });
  refresh(`/tenders/${tender.id}`);
  return ok();
}

export async function setTenderStatus(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const status = str(fd, 'status');
  if (!id || !STATUSES.includes(status)) return fail('Invalid status.');
  await updateOne('tenders', id, { status });
  refresh(`/tenders/${id}`);
  return ok(`Status: ${status}`);
}

/** Closes the tender using the bid ranking: Won if we are L1, otherwise Lost. */
export async function awardTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('tenders', optId(fd, 'id'));
  if (!t) return fail('Tender not found.');
  const ranked = rankBidders<any>(t.bidders ?? []);
  if (!ranked.length) return fail('Add the bidders and their quoted amounts first.');
  const l1 = ranked[0];
  await updateOne('tenders', t.id, { status: l1.is_ours ? 'Won' : 'Lost', awarded_to: l1.bidder_name, awarded_amount: l1.quoted_amount });
  refresh(`/tenders/${t.id}`);
  return ok(l1.is_ours ? 'We are L1 — tender marked Won' : `${l1.bidder_name} is L1 — tender marked Lost`);
}

/** Won tender → new project. Contract value = the L1 amount. */
export async function convertTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('tenders', optId(fd, 'id'));
  if (!t) return fail('Tender not found.');
  if (t.status !== 'Won') return fail('Only a Won tender can be converted to a project.');
  if (t.project_id) redirect(`/projects/${t.project_id}`);
  const clientName = t.agency_name || t.department;
  let clientId: number | null = null;
  if (clientName) {
    const hit = (await find<any>('clients')).find((c) => c.name.toLowerCase() === clientName.toLowerCase());
    clientId = hit ? hit.id : await insert('clients', { name: clientName, address: t.agency_address ?? null });
  }
  const code = `PRJ-${String(Math.max(0, ...(await find<any>('projects')).map((p) => p.id)) + 1).padStart(3, '0')}`;
  const pid = await insert('projects', {
    code, name: t.name, client_id: clientId, location: t.location, state_code: null, start_date: t.start_date ?? null, end_date: t.expiry_date ?? null,
    contract_value: t.awarded_amount ?? (t.our_quote || t.tender_value || 0),
    other_budget: 0, status: 'Planning', gst_rate: 18, retention_pct: 5, tds_pct: 2, advance_recovery_pct: 10, notes: `From tender ${t.tender_no}`,
  });
  await updateOne('tenders', t.id, { project_id: pid });
  refresh('/tenders', '/projects');
  redirect(`/projects/${pid}`);
}