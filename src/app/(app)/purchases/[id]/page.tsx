import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Badge, Card, Field, PageHeader, SelectField, StatusBadge } from '@/components/ui';
import { attachBillFile, deleteBill } from '@/lib/actions/purchases';
import { DOC_KINDS } from '@/lib/files';
import { deleteDocument } from '@/lib/actions/documents';
import { byId, find } from '@/lib/db';
import { listBills } from '@/lib/queries';
import { amt, fmtDate, qtyFmt } from '@/lib/utils';

export const metadata = { title: 'Vendor bill' };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b0 = await byId<any>('vendor_bills', Number(id));
  if (!b0) notFound();
  const [v, projects, materials, payments] = await Promise.all([byId<any>('vendors', b0.vendor_id), find<any>('projects'), find<any>('materials'), find<any>('vendor_payments', { bill_id: b0.id })]);
  const bill = { ...b0, vendor: v?.name, gstin: v?.gstin };
  const lines: any[] = (b0.lines ?? []).map((l: any, i: number) => ({ id: i, ...l, project_code: projects.find((p) => p.id === l.project_id)?.code, material: materials.find((m) => m.id === l.material_id)?.name }));
  const files = (await find<any>('documents', { ref_type: 'bill', ref_id: b0.id })).sort((a, b) => a.id - b.id);
  payments.sort((x, y) => x.pay_date.localeCompare(y.pay_date));
  const status = (await listBills({ vendorId: bill.vendor_id })).find((x) => x.id === bill.id);
  return (
    <>
      <PageHeader title={`Bill ${bill.bill_no}`} subtitle={`${bill.vendor}${bill.gstin ? ' · ' + bill.gstin : ''} · ${fmtDate(bill.bill_date)}`}
        actions={<>{status && <StatusBadge status={status.status} />}<Link href="/purchases" className="btn-ghost">Back</Link><DeleteButton action={deleteBill} id={bill.id} label="Delete bill" message="Delete this bill and the stock it received?" /></>} />
      <Card pad={false} className="mb-6">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Description</th><th>Site</th><th>Head</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST</th><th className="num">Taxable</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}><td className="font-medium">{l.description}{l.hsn_sac && <span className="ml-2 text-xs text-slate-400">HSN {l.hsn_sac}</span>}</td><td>{l.project_code ?? (l.material_id ? 'Store' : '—')}</td><td>{l.cost_head}</td><td className="num">{qtyFmt(l.qty)} {l.unit}</td><td className="num">{amt(l.rate)}</td><td className="num">{l.gst_rate}%</td><td className="num">{amt(l.taxable)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={6}>Taxable</td><td className="num">{amt(bill.taxable)}</td></tr>
              <tr><td colSpan={6}>{bill.igst > 0 ? 'IGST' : 'CGST + SGST'}</td><td className="num">{amt(bill.cgst + bill.sgst + bill.igst)}</td></tr>
              <tr><td colSpan={6}>Bill total</td><td className="num">{amt(bill.total)}</td></tr>
              <tr><td colSpan={6}>Less TDS {bill.tds_pct}%</td><td className="num">−{amt(bill.tds_amount)}</td></tr>
              <tr><td colSpan={6}>Net payable</td><td className="num">{amt(bill.net_payable)}</td></tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <Card title="Bill copy & royalty challan (PDF)" className="mb-6">
        {files.length === 0 ? <p className="mb-3 text-sm text-slate-500">No files stored for this bill yet.</p> : (
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {files.map((f) => (
              <li key={f.id} className="flex items-center justify-between py-2">
                <span><Badge tone={f.kind === 'ROYALTY_CHALLAN' ? 'amber' : 'blue'}>{DOC_KINDS[f.kind] ?? f.kind}</Badge> <span className="ml-2 font-medium">{f.title || f.original_name}</span>
                  <span className="ml-2 text-xs text-slate-400">{projects.find((p) => p.id === f.project_id)?.code ?? 'No project'}</span></span>
                <span className="flex items-center gap-3"><a href={`/api/files/${f.id}`} target="_blank" className="link text-xs">Open</a><DeleteButton action={deleteDocument} id={f.id} message="Delete this file?" /></span>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={attachBillFile} submitLabel="Save PDF" resetOnSuccess>
          <input type="hidden" name="bill_id" value={bill.id} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <SelectField label="Type" name="kind" options={[{ value: 'BILL_COPY', label: 'Bill copy' }, { value: 'ROYALTY_CHALLAN', label: 'Royalty challan' }]} />
            <SelectField label="Project" name="project_id" required placeholder="— Select —" defaultValue={lines.find((l) => l.project_id)?.project_id ?? ''} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
            <Field label="Title / challan no." name="title" />
            <label className="block lg:col-span-2"><span className="label">PDF file</span><input type="file" name="file" required accept="application/pdf" className="input" /></label>
          </div>
        </ActionForm>
      </Card>
      <Card title="Payments">
        {payments.length === 0 ? <p className="text-sm text-slate-500">No payments recorded.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">{payments.map((p) => <li key={p.id} className="flex justify-between py-2"><span>{fmtDate(p.pay_date)} · {p.mode} {p.ref}</span><span className="tabular-nums">{amt(p.amount)}</span></li>)}</ul>
        )}
        <p className="mt-3 text-sm">Balance: <b>₹{amt(status?.balance ?? bill.net_payable)}</b> · ITC {bill.itc_eligible ? 'eligible' : 'not claimed'} · <Link href="/purchases" className="link">Record payment</Link></p>
      </Card>
    </>
  );
}
