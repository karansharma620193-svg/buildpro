import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { byId } from '@/lib/db';
import { Pdf, pdfResponse } from '@/lib/pdf';
import { getCompany } from '@/lib/queries';
import { DEFAULT_DECLARATION, buyerState, hsnSummary, quoteTotals } from '@/lib/quotes';
import { amountInWords as words, fmtDate, qtyFmt, stateName } from '@/lib/utils';

const amountInWords = (v: number) => words(v).replace(/^Rupees\s+/, 'INR ');

export const dynamic = 'force-dynamic';

const n2 = (n: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Quotation printed in the Tax Invoice layout: agency block, invoice no./date boxes, buyer, item table, tax lines, words, HSN summary, declaration, jurisdiction. */
export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const q = await byId<any>('quotations', Number(id));
  if (!q) return new NextResponse('Not found', { status: 404 });
  const co = await getCompany();
  const bState = buyerState(q, co.state_code);
  const t = quoteTotals(q, bState);
  const hsn = hsnSummary(q, t.intra);
  const st = q.state_code || (q.agency_gstin ? q.agency_gstin.slice(0, 2) : '');
  const buyer = { name: q.buyer_name || co.name, address: q.buyer_name ? q.buyer_address : co.address, gstin: q.buyer_name ? q.buyer_gstin : co.gstin, phone: q.buyer_phone };

  const pdf = new Pdf();
  const d = pdf.doc;
  const X = 36, W = pdf.width, PAGE_BOTTOM = d.page.height - 48;
  type O = { bold?: boolean; italic?: boolean; size?: number; align?: 'left' | 'right' | 'center'; color?: string };
  const font = (o: O) => (o.bold ? (o.italic ? 'Helvetica-BoldOblique' : 'Helvetica-Bold') : o.italic ? 'Helvetica-Oblique' : 'Helvetica');
  const txt = (s: string, x: number, y: number, w: number, o: O = {}) => { d.font(font(o)).fontSize(o.size ?? 8).fillColor(o.color ?? '#000').text(String(s ?? '').replace(/\r/g, ''), x + 3, y + 2.5, { width: w - 6, align: o.align ?? 'left' }); };
  const hl = (x1: number, y: number, x2: number) => d.moveTo(x1, y).lineTo(x2, y).lineWidth(0.7).strokeColor('#000').stroke();
  const vl = (x: number, y1: number, y2: number) => d.moveTo(x, y1).lineTo(x, y2).lineWidth(0.7).strokeColor('#000').stroke();
  const box = (x: number, y: number, w: number, h: number) => d.rect(x, y, w, h).lineWidth(0.7).strokeColor('#000').stroke();
  const hOf = (s: string, w: number, size = 8, bold = false) => d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).heightOfString(s || ' ', { width: w - 6 });
  let y = 36;
  const ensure = (h: number) => { if (y + h > PAGE_BOTTOM) { d.addPage(); y = 36; } };

  txt('Quotation', X, y, W, { bold: true, size: 11, align: 'center' });
  y += 20;

  // ---- top block: agency + buyer on the left, invoice boxes on the right
  const Lw = Math.round(W * 0.56), Rw = W - Lw;
  const agencyLines = [q.agency_name, q.agency_address, q.agency_gstin && `GSTIN/UIN: ${q.agency_gstin}`, st && `State Name : ${stateName(st)}, Code : ${st}`].filter(Boolean).join('\n');
  const buyerLines = [buyer.address, buyer.phone && `MB:- ${buyer.phone}`, buyer.gstin && `GSTIN/UIN : ${buyer.gstin}`, bState && `State Name : ${stateName(bState)}, Code : ${bState}`].filter(Boolean).join('\n');
  const hAgency = Math.max(84, hOf(agencyLines, Lw) + 8);
  const hBuyer = Math.max(86, 12 + 11 + hOf(buyerLines, Lw) + 8);
  const hTop = hAgency + hBuyer;
  box(X, y, W, hTop); vl(X + Lw, y, y + hTop); hl(X, y + hAgency, X + Lw);
  txt(q.agency_name, X, y, Lw, { bold: true, size: 9 });
  txt([q.agency_address, q.agency_gstin && `GSTIN/UIN: ${q.agency_gstin}`, st && `State Name : ${stateName(st)}, Code : ${st}`].filter(Boolean).join('\n'), X, y + 12, Lw);
  txt('Buyer (Bill to)', X, y + hAgency, Lw);
  txt(buyer.name, X, y + hAgency + 11, Lw, { bold: true, size: 9 });
  txt(buyerLines, X, y + hAgency + 23, Lw);
  const cell = (label: string, value: string, cx: number, cy: number, cw: number, ch: number, bold = false) => {
    d.font('Helvetica').fontSize(6.5).fillColor('#555').text(label, cx + 3, cy + 2, { width: cw - 6 });
    d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#000').text(value || '', cx + 3, cy + 11, { width: cw - 6, height: ch - 12 });
  };
  const rx = X + Lw, half = Rw / 2, rh = 30;
  cell('Invoice No.', q.quote_no || q.quote_name, rx, y, half, rh, true); cell('Dated', fmtDate(q.quote_date), rx + half, y, half, rh, true);
  cell('Mode/Terms of Payment', q.payment_terms ?? '', rx, y + rh, half, rh); cell('Valid until', q.valid_until ? fmtDate(q.valid_until) : '', rx + half, y + rh, half, rh);
  cell('Reference No. & Date.', q.reference ?? '', rx, y + rh * 2, half, rh); cell('Other References', q.other_refs ?? '', rx + half, y + rh * 2, half, rh);
  cell('Terms of Delivery', q.delivery_terms ?? '', rx, y + rh * 3, Rw, hTop - rh * 3);
  d.font('Helvetica').fontSize(7).fillColor('#555').text(`Work: ${q.work_name}`, rx + 3, y + hTop - 14, { width: Rw - 6, height: 10, ellipsis: true });
  for (let i = 1; i <= 3; i++) hl(rx, y + rh * i, X + W);
  vl(rx + half, y, y + rh * 3);
  y += hTop;

  // ---- items
  const cw = [24, 188, 55, 66, 52, 34, 104];
  const cx = cw.reduce<number[]>((a, w, i) => [...a, a[i] + w], [X]);
  const headH = 18;
  const rowsH = q.lines.map((l: any) => Math.max(16, hOf(l.material_name, cw[1], 8, true) + 5));
  const taxRows = t.intra ? 2 : 1;
  const bodyH = Math.max(190, rowsH.reduce((s: number, h: number) => s + h, 0) + taxRows * 14 + 24);
  ensure(headH + bodyH + 20 + 60);
  box(X, y, W, headH + bodyH + 20);
  const labels = ['Sl No.', 'Description of Goods', 'HSN/SAC', 'Quantity', 'Rate', 'per', 'Amount'];
  labels.forEach((lb, i) => txt(lb, cx[i], y + 3, cw[i], { size: 7.5, align: 'center' }));
  hl(X, y + headH, X + W);
  for (let i = 1; i < 7; i++) vl(cx[i], y, y + headH + bodyH + 20);
  let ry = y + headH + 3;
  q.lines.forEach((l: any, i: number) => {
    txt(String(i + 1), cx[0], ry, cw[0], { align: 'center' }); txt(l.material_name, cx[1], ry, cw[1], { bold: true });
    txt(l.hsn ?? '', cx[2], ry, cw[2]); txt(`${qtyFmt(l.qty)} ${l.unit}`, cx[3], ry, cw[3], { bold: true, align: 'right' });
    txt(n2(l.rate), cx[4], ry, cw[4], { align: 'right' }); txt(l.unit, cx[5], ry, cw[5]); txt(n2(l.qty * l.rate), cx[6], ry, cw[6], { bold: true, align: 'right' });
    ry += rowsH[i];
  });
  ry += 10;
  const taxLines: [string, number][] = t.intra ? [['CGST', t.cgst], ['SGST', t.sgst]] : [['IGST', t.igst]];
  for (const [nm, v] of taxLines) { txt(nm, cx[1], ry, cw[1], { bold: true, italic: true, align: 'right' }); txt(n2(v), cx[6], ry, cw[6], { bold: true, align: 'right' }); ry += 14; }
  const ty = y + headH + bodyH;
  hl(X, ty, X + W);
  txt('Total', cx[1], ty + 4, cw[1], { align: 'right' });
  txt(`${qtyFmt(q.lines.reduce((s: number, l: any) => s + l.qty, 0))}`, cx[3], ty + 4, cw[3], { bold: true, align: 'right' });
  txt(`Rs. ${n2(t.total)}`, cx[6] - 30, ty + 3, cw[6] + 30, { bold: true, size: 10, align: 'right' });
  y = ty + 20;

  // ---- amount in words
  ensure(40);
  box(X, y, W, 34);
  txt('Amount Chargeable (in words)', X, y, W / 2, { size: 7 }); txt('E. & O.E', X + W / 2, y, W / 2, { italic: true, size: 7, align: 'right' });
  txt(amountInWords(t.total), X, y + 13, W, { bold: true, size: 9 });
  y += 34;

  // ---- HSN / SAC tax summary
  const cols = t.intra ? [150, 80, 35, 60, 35, 60, 103] : [190, 100, 50, 90, 93];
  const hx = cols.reduce<number[]>((a, w, i) => [...a, a[i] + w], [X]);
  const hh = 16 + 14 + hsn.length * 14 + 14;
  ensure(hh + 80);
  box(X, y, W, hh);
  const head1 = t.intra ? ['HSN/SAC', 'Taxable Value', 'CGST', '', 'SGST/UTGST', '', 'Total Tax Amount'] : ['HSN/SAC', 'Taxable Value', 'IGST', '', 'Total Tax Amount'];
  const spans = t.intra ? [[0, 0], [1, 1], [2, 3], null, [4, 5], null, [6, 6]] : [[0, 0], [1, 1], [2, 3], null, [4, 4]];
  spans.forEach((sp, i) => { if (sp) { const [a, b] = sp as number[]; txt(head1[i], hx[a], y, hx[b + 1] - hx[a], { size: 7, align: i === 0 ? 'left' : 'center' }); } });
  hl(hx[2], y + 14, t.intra ? hx[6] : hx[4]);
  const sub = t.intra ? ['Rate', 'Amount', 'Rate', 'Amount'] : ['Rate', 'Amount'];
  sub.forEach((s2, i) => txt(s2, hx[2 + i], y + 15, cols[2 + i], { size: 7, align: 'center' }));
  hl(X, y + 29, X + W);
  const groupEdges = t.intra ? [1, 2, 4, 6] : [1, 2, 4];
  for (let i = 1; i < cols.length; i++) vl(hx[i], groupEdges.includes(i) ? y : y + 14, y + hh);
  let hy = y + 31;
  const money = (v: number) => n2(v);
  const rowVals = (h: any) => t.intra ? [h.hsn, money(h.taxable), `${h.rate / 2}%`, money(h.cgst), `${h.rate / 2}%`, money(h.sgst), money(h.tax)] : [h.hsn, money(h.taxable), `${h.rate}%`, money(h.igst), money(h.tax)];
  for (const h of hsn) { rowVals(h).forEach((v, i) => txt(String(v), hx[i], hy, cols[i], { size: 7.5, align: i === 0 ? 'left' : i === 2 || (t.intra && i === 4) ? 'center' : 'right' })); hy += 14; }
  hl(X, hy, X + W);
  const totVals = t.intra ? ['Total', money(t.taxable), '', money(t.cgst), '', money(t.sgst), money(t.gst)] : ['Total', money(t.taxable), '', money(t.igst), money(t.gst)];
  totVals.forEach((v, i) => txt(v, hx[i], hy + 1, cols[i], { size: 7.5, bold: true, align: 'right' }));
  y += hh;

  // ---- tax words
  box(X, y, W, 24);
  txt('Tax Amount (in words) :', X, y + 4, 110, { size: 7.5 });
  txt(amountInWords(t.gst), X + 105, y + 3, W - 105, { bold: true, size: 9 });
  y += 24;

  // ---- declaration + signature
  const decl = q.declaration || DEFAULT_DECLARATION;
  const extra = q.notes ? `\n\n${q.notes}` : '';
  const dh = Math.max(72, hOf(decl + extra, W / 2 - 10, 7.5) + 24);
  ensure(dh + 40);
  box(X, y, W, dh); vl(X + W / 2 + 20, y + 0, y + dh);
  d.font('Helvetica').fontSize(7.5).fillColor('#000').text('Declaration', X + 3, y + 3, { underline: true });
  d.font('Helvetica').fontSize(7.5).text((decl + extra).replace(/\r/g, ''), X + 3, y + 14, { width: W / 2 + 20 - 10 });
  txt(`for ${q.agency_name}`, X + W / 2 + 20, y + 3, W / 2 - 20, { bold: true, align: 'right', size: 8 });
  txt('Authorised Signatory', X + W / 2 + 20, y + dh - 14, W / 2 - 20, { align: 'right', size: 7.5 });
  y += dh + 6;
  txt(q.jurisdiction ? `SUBJECT TO ${String(q.jurisdiction).toUpperCase()} JURISDICTION` : 'SUBJECT TO LOCAL JURISDICTION', X, y, W, { align: 'center', size: 7.5 });
  txt('This is a Computer Generated Quotation', X, y + 14, W, { align: 'center', size: 7.5 });
  return pdfResponse(await pdf.end(), `${q.quote_no || q.quote_name}.pdf`);
}
