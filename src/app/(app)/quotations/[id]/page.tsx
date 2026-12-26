import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import { ActionForm, DeleteButton, PrintButton } from '@/components/forms';
import { Badge } from '@/components/ui';
import { deleteQuotation, setQuotationStatus } from '@/lib/actions/quotations';
import { byId } from '@/lib/db';
import { getCompany } from '@/lib/queries';
import { DEFAULT_DECLARATION, buyerState, hsnSummary, quoteTotals } from '@/lib/quotes';
import { amountInWords as words, amt, fmtDate, qtyFmt, stateName } from '@/lib/utils';

const amountInWords = (v: number) => words(v).replace(/^Rupees\s+/, 'INR ');

export const metadata = { title: 'Quotation' };

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = await byId<any>('quotations', Number(id));
  if (!q) notFound();
  const co = await getCompany();
  const bState = buyerState(q, co.state_code);
  const t = quoteTotals(q, bState);
  const hsn = hsnSummary(q, t.intra);
  const buyer = { name: q.buyer_name || co.name, address: q.buyer_name ? q.buyer_address : co.address, gstin: q.buyer_name ? q.buyer_gstin : co.gstin, phone: q.buyer_phone };
  const proj = q.project_id ? await byId<any>('projects', q.project_id) : null;
  const st = q.state_code || (q.agency_gstin ? q.agency_gstin.slice(0, 2) : '');
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/quotations" className="btn-ghost">← All quotations</Link>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={q.status === 'Accepted' ? 'green' : q.status === 'Rejected' ? 'red' : 'slate'}>{q.status}</Badge>
          {['Accepted', 'Rejected'].filter((s) => s !== q.status).map((s) => (
            <ActionForm key={s} action={setQuotationStatus} submitLabel={`Mark ${s}`} submitClass="btn-ghost"><input type="hidden" name="id" value={q.id} /><input type="hidden" name="status" value={s} /></ActionForm>
          ))}
          <Link href={`/quotations/new?edit=${q.id}`} className="btn-ghost">Edit</Link>
          <Link href={`/quotations/new?work=${encodeURIComponent(q.work_name)}`} className="btn-ghost">Add another for this work</Link>
          <a href={`/api/pdf/quotation/${q.id}`} className="btn-ghost"><Download className="h-4 w-4" /> PDF</a>
          <PrintButton label="Print" />
          <DeleteButton action={deleteQuotation} id={q.id} label="Delete" message={`Delete ${q.quote_name}?`} />
        </div>
      </div>
      <article className="mx-auto max-w-4xl bg-white text-[13px] text-slate-900 print:max-w-none">
        <h1 className="mb-1 text-center text-sm font-bold">Quotation <span className="font-normal text-slate-500">· Tax Invoice format</span></h1>
        <div className="border border-slate-900">
          <div className="grid grid-cols-[1.3fr_1fr] border-b border-slate-900">
            <div className="border-r border-slate-900">
              <div className="min-h-32 p-2">
                <div className="text-sm font-bold">{q.agency_name}</div>
                {q.agency_address && <div className="whitespace-pre-line">{q.agency_address}</div>}
                {q.agency_gstin && <div>GSTIN/UIN: {q.agency_gstin}</div>}
                {st && <div>State Name : {stateName(st)}, Code : {st}</div>}
              </div>
              <div className="border-t border-slate-900 p-2">
                <div>Buyer (Bill to)</div>
                <div className="font-bold">{buyer.name}</div>
                {buyer.address && <div className="whitespace-pre-line">{buyer.address}</div>}
                {buyer.phone && <div>MB:- {buyer.phone}</div>}
                {buyer.gstin && <div>GSTIN/UIN : {buyer.gstin}</div>}
                {bState && <div>State Name : {stateName(bState)}, Code : {bState}</div>}
              </div>
            </div>
            <div className="grid grid-cols-2 [&>div]:border-b [&>div]:border-slate-900 [&>div]:p-1.5 [&>div:nth-child(odd)]:border-r">
              <div><div className="text-[11px] text-slate-500">Invoice No.</div><b>{q.quote_no || q.quote_name}</b></div>
              <div><div className="text-[11px] text-slate-500">Dated</div><b>{fmtDate(q.quote_date)}</b></div>
              <div><div className="text-[11px] text-slate-500">Mode/Terms of Payment</div>{q.payment_terms}</div>
              <div><div className="text-[11px] text-slate-500">Valid until</div>{q.valid_until ? fmtDate(q.valid_until) : ''}</div>
              <div><div className="text-[11px] text-slate-500">Reference No. & Date.</div>{q.reference}</div>
              <div><div className="text-[11px] text-slate-500">Other References</div>{q.other_refs}</div>
              <div className="col-span-2 !border-b-0 min-h-24"><div className="text-[11px] text-slate-500">Terms of Delivery</div>{q.delivery_terms}<div className="mt-2 text-[11px] text-slate-500">Work: {q.work_name}{proj && ` · Project ${proj.code}`}</div></div>
            </div>
          </div>
          <table className="w-full border-collapse">
            <thead><tr className="border-b border-slate-900 text-center text-[12px]"><th className="w-8 border-r border-slate-900 p-1">Sl No.</th><th className="border-r border-slate-900 p-1">Description of Goods</th><th className="w-20 border-r border-slate-900 p-1">HSN/SAC</th><th className="w-24 border-r border-slate-900 p-1">Quantity</th><th className="w-20 border-r border-slate-900 p-1">Rate</th><th className="w-12 border-r border-slate-900 p-1">per</th><th className="w-28 p-1">Amount</th></tr></thead>
            <tbody className="align-top">
              {q.lines.map((l: any, i: number) => (
                <tr key={i}><td className="border-r border-slate-900 p-1 text-center">{i + 1}</td><td className="border-r border-slate-900 p-1 font-bold">{l.material_name}</td><td className="border-r border-slate-900 p-1">{l.hsn ?? ''}</td>
                  <td className="border-r border-slate-900 p-1 text-right font-bold">{qtyFmt(l.qty)} {l.unit}</td><td className="border-r border-slate-900 p-1 text-right">{amt(l.rate)}</td><td className="border-r border-slate-900 p-1">{l.unit}</td><td className="p-1 text-right font-bold">{amt(l.qty * l.rate)}</td></tr>
              ))}
              <tr className="h-40"><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right font-bold italic">{t.intra ? <>CGST<br />SGST</> : <>IGST</>}</td><td className="border-r border-slate-900" /><td className="border-r border-slate-900" /><td className="border-r border-slate-900" /><td className="border-r border-slate-900" />
                <td className="p-1 text-right font-bold">{t.intra ? <>{amt(t.cgst)}<br />{amt(t.sgst)}</> : amt(t.igst)}</td></tr>
            </tbody>
            <tfoot><tr className="border-t border-slate-900"><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right">Total</td><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right font-bold">{qtyFmt(q.lines.reduce((s: number, l: any) => s + l.qty, 0))}</td><td className="border-r border-slate-900" /><td className="border-r border-slate-900" /><td className="p-1 text-right text-base font-bold">₹ {amt(t.total)}</td></tr></tfoot>
          </table>
          <div className="flex justify-between border-t border-slate-900 px-2 pt-1 text-[12px]"><span>Amount Chargeable (in words)</span><i>E. &amp; O.E</i></div>
          <div className="border-b border-slate-900 px-2 pb-1 font-bold">{amountInWords(t.total)}</div>
          <table className="w-full border-collapse text-center text-[12px]">
            <thead><tr className="border-b border-slate-900"><th rowSpan={2} className="border-r border-slate-900 p-1 text-left">HSN/SAC</th><th rowSpan={2} className="border-r border-slate-900 p-1">Taxable Value</th>
              {t.intra ? <><th colSpan={2} className="border-r border-slate-900 p-1">CGST</th><th colSpan={2} className="border-r border-slate-900 p-1">SGST/UTGST</th></> : <th colSpan={2} className="border-r border-slate-900 p-1">IGST</th>}<th rowSpan={2} className="p-1">Total Tax Amount</th></tr>
              <tr className="border-b border-slate-900">{(t.intra ? [1, 2] : [1]).flatMap((k) => [<th key={k + 'r'} className="border-r border-slate-900 p-1">Rate</th>, <th key={k + 'a'} className="border-r border-slate-900 p-1">Amount</th>])}</tr></thead>
            <tbody>
              {hsn.map((h) => <tr key={h.hsn} className="border-b border-slate-300"><td className="border-r border-slate-900 p-1 text-left">{h.hsn}</td><td className="border-r border-slate-900 p-1 text-right">{amt(h.taxable)}</td>
                {t.intra ? <><td className="border-r border-slate-900 p-1">{h.rate / 2}%</td><td className="border-r border-slate-900 p-1 text-right">{amt(h.cgst)}</td><td className="border-r border-slate-900 p-1">{h.rate / 2}%</td><td className="border-r border-slate-900 p-1 text-right">{amt(h.sgst)}</td></> : <><td className="border-r border-slate-900 p-1">{h.rate}%</td><td className="border-r border-slate-900 p-1 text-right">{amt(h.igst)}</td></>}<td className="p-1 text-right">{amt(h.tax)}</td></tr>)}
              <tr className="border-t border-slate-900 font-bold"><td className="border-r border-slate-900 p-1 text-right">Total</td><td className="border-r border-slate-900 p-1 text-right">{amt(t.taxable)}</td>{t.intra ? <><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right">{amt(t.cgst)}</td><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right">{amt(t.sgst)}</td></> : <><td className="border-r border-slate-900" /><td className="border-r border-slate-900 p-1 text-right">{amt(t.igst)}</td></>}<td className="p-1 text-right">{amt(t.gst)}</td></tr>
            </tbody>
          </table>
          <div className="border-t border-slate-900 p-2 text-[12px]">Tax Amount (in words) : <b>{amountInWords(t.gst)}</b></div>
          <div className="grid min-h-24 grid-cols-[1fr_1fr] border-t border-slate-900">
            <div className="p-2 text-[12px]"><u>Declaration</u><div>{q.declaration || DEFAULT_DECLARATION}</div>{q.notes && <div className="mt-2 whitespace-pre-line text-slate-600">{q.notes}</div>}</div>
            <div className="flex flex-col justify-between border-l border-slate-900 p-2 text-right text-[12px]"><b>for {q.agency_name}</b><span>Authorised Signatory</span></div>
          </div>
        </div>
        <p className="mt-2 text-center text-[12px]">{q.jurisdiction ? `SUBJECT TO ${String(q.jurisdiction).toUpperCase()} JURISDICTION` : 'SUBJECT TO LOCAL JURISDICTION'}</p>
        <p className="text-center text-[12px] text-slate-500">This is a Computer Generated Quotation</p>
      </article>
    </>
  );
}
