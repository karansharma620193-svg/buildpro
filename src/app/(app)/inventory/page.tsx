import Link from "next/link";
import { Fragment } from "react";
import { ActionForm, DeleteButton } from "@/components/forms";
import {
  Badge,
  Card,
  Empty,
  Field,
  FilterBar,
  PageHeader,
  Pill,
  SelectField,
} from "@/components/ui";
import { PurchaseFields } from "@/components/RateCalc";
import type { ActionState } from "@/lib/actions/common";
import { deleteMove, recordMove, siteReturn } from "@/lib/actions/inventory";
import {
  addStockPayment,
  purchaseStockWithPayment,
  deleteStockPayment,
} from "@/lib/actions/stock-payments";
import { find } from "@/lib/db";
import {
  materialList,
  projectOptions,
  stockBalances,
  vendorOptions,
} from "@/lib/queries";
import { amt, fmtDate, qtyFmt, r2, today } from "@/lib/utils";

export const metadata = { title: "Material Inventory" };

const TYPE_LABEL: Record<
  string,
  [string, "green" | "blue" | "amber" | "red" | "slate"]
> = {
  RECEIPT: ["Purchase / stock-in", "green"],
  ISSUE_OUT: ["Issued out", "blue"],
  ISSUE_IN: ["Issued in", "blue"],
  CONSUMED: ["Consumed", "amber"],
  RETURN_OUT: ["Returned to store", "slate"],
  RETURN_IN: ["Returned in", "slate"],
  SITE_RET_OUT: ["Site return out", "red"],
  SITE_RET_IN: ["Site return in", "blue"],
};

// Size in mm is typed freely and saved at the start of the note.
function addSize(fd: FormData) {
  const size = String(fd.get("size_mm") ?? "");
  if (!size) return;
  const note = String(fd.get("note") ?? "").trim();
  fd.set("note", note ? `${size} mm · ${note}` : `${size} mm`);
}

async function purchaseWithSize(prev: ActionState, fd: FormData) {
  "use server";
  addSize(fd);
  return purchaseStockWithPayment(prev, fd);
}

async function moveWithSize(prev: ActionState, fd: FormData) {
  "use server";
  addSize(fd);
  return recordMove(prev, fd);
}

async function returnWithSize(prev: ActionState, fd: FormData) {
  "use server";
  addSize(fd);
  return siteReturn(prev, fd);
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    project?: string;
    material?: string;
    from?: string;
    to?: string;
    tab?: string;
  }>;
}) {
  const sp = await searchParams;
  const TABS = [
    {
      id: "stock-in",
      n: 1,
      label: "Purchase / Stock-In",
      on: "bg-emerald-700 text-white border-emerald-700",
      off: "text-emerald-800 border-emerald-300 hover:bg-emerald-50",
    },
    {
      id: "site-return",
      n: 2,
      label: "Site-to-Site Return",
      on: "bg-indigo-700 text-white border-indigo-700",
      off: "text-indigo-800 border-indigo-300 hover:bg-indigo-50",
    },
    {
      id: "consumption",
      n: 3,
      label: "Daily Consumption",
      on: "bg-amber-700 text-white border-amber-700",
      off: "text-amber-800 border-amber-300 hover:bg-amber-50",
    },
    {
      id: "ledger",
      n: 4,
      label: "Stock / Ledger Summary",
      on: "bg-sky-700 text-white border-sky-700",
      off: "text-sky-800 border-sky-300 hover:bg-sky-50",
    },
  ] as const;
  // Only the chosen section is shown. A material or site link from the ledger opens the ledger tab.
  const tab =
    TABS.find((t) => t.id === sp.tab)?.id ??
    (sp.material ? "ledger" : "stock-in");
  const projectId = sp.project ? Number(sp.project) : null;
  const materialId = sp.material ? Number(sp.material) : null;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : "";
  const [mats, projects, vendors, balRaw, allMoves, docs] = await Promise.all([
    materialList(),
    projectOptions(),
    vendorOptions(),
    stockBalances(),
    find<any>("stock_moves"),
    find<any>("documents", { ref_type: "stock_move" }),
  ]);
  // `stockBalances()` rows carry `size_mm` at runtime even though the
  // `StockRow` type doesn't declare it yet — cast so the size-aware
  // aggregations below type-check.
  const bal: any[] = balRaw as any[];
  const matMap = new Map(mats.map((m) => [m.id, m]));
  const projMap = new Map(projects.map((p) => [p.id, p]));
  const sites = projects.filter(
    (p) =>
      bal.some((b) => b.project_id === p.id && b.qty > 0) || p.id === projectId,
  );
  const loc = (id: number | null) =>
    id ? (projMap.get(id)?.code ?? "—") : "Central store";

  const inRange = (m: any) =>
    (!from || m.move_date >= from) && (!to || m.move_date <= to);
  const view = allMoves
    .filter(
      (m) =>
        (!projectId || m.project_id === projectId) &&
        (!materialId || m.material_id === materialId) &&
        inRange(m),
    )
    .map((m) => ({
      ...m,
      material: matMap.get(m.material_id)?.name,
      unit: matMap.get(m.material_id)?.unit,
      docs: docs.filter((d) => d.ref_id === m.id),
    }));
  const newest = (a: any, b: any) =>
    b.move_date.localeCompare(a.move_date) || b.id - a.id;

  // 1 · purchases / stock-in
  const purchases = view
    .filter((m) => m.type === "RECEIPT")
    .sort(newest)
    .slice(0, 100);
  // Payment position of a purchase made here (vendor-bill ones are paid in Vendor Bills).
  const payOf = (m: any) => {
    const total = r2(m.total_amount ?? m.qty * m.rate);
    const paid = r2(
      (m.payments ?? []).reduce((s: number, p: any) => s + p.amount, 0),
    );
    return { paid, due: r2(Math.max(0, total - paid)) };
  };
  const totalDue = view
    .filter((m) => m.type === "RECEIPT" && m.ref_type !== "bill")
    .reduce((s, m) => s + payOf(m).due, 0);
  // 2 · site-to-site returns (show the sending side once)
  const returns = view
    .filter((m) => m.type === "SITE_RET_OUT")
    .sort(newest)
    .slice(0, 100);
  // 3 · daily consumption
  const consumed = view
    .filter((m) => m.type === "CONSUMED")
    .sort(newest)
    .slice(0, 200);
  const dayTotals = new Map<string, number>();
  for (const m of consumed)
    dayTotals.set(
      m.move_date,
      r2((dayTotals.get(m.move_date) ?? 0) + Math.abs(m.qty) * m.rate),
    );

  // 4 · stock / ledger
  // size undefined = all sizes together
  const qty = (m: number, p: number | null, size?: number | null) =>
    r2(
      bal
        .filter(
          (b) =>
            b.material_id === m &&
            b.project_id === p &&
            (size === undefined || b.size_mm === size),
        )
        .reduce((s, b) => s + b.qty, 0),
    );
  const sizesOf = (m: number) => {
    const all = [
      ...new Set(
        bal.filter((b) => b.material_id === m && b.qty).map((b) => b.size_mm),
      ),
    ].sort((a, b) => (a ?? 0) - (b ?? 0));
    return all.some((v) => v !== null) ? all : [];
  };
  const totalValue = bal
    .filter((b) => b.qty > 0)
    .reduce((s, b) => s + b.value, 0);
  let ledger: any[] = [];
  if (materialId) {
    const rows = allMoves
      .filter(
        (m) =>
          m.material_id === materialId &&
          (!projectId || m.project_id === projectId),
      )
      .sort((a, b) => a.move_date.localeCompare(b.move_date) || a.id - b.id);
    let run = 0;
    ledger = rows
      .map((m) => {
        run = r2(run + m.qty);
        return { ...m, running: run };
      })
      .filter(inRange)
      .reverse();
  }

  const siteOpts = projects.map((p) => ({
    value: p.id,
    label: `${p.code} · ${p.name}`,
  }));
  const matOpts = mats.map((m) => ({
    value: m.id,
    label: `${m.name} (${m.unit})`,
  }));
  const Sec = ({ n, title }: { n: number; title: string }) => (
    <span className="text-xl font-extrabold text-slate-900">
      <span className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-base font-extrabold text-amber-300">
        {n}
      </span>
      {title}
    </span>
  );
  const qs = (t: string) => {
    const q = new URLSearchParams({ tab: t });
    if (projectId) q.set("project", String(projectId));
    if (materialId) q.set("material", String(materialId));
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    return `/inventory?${q}`;
  };

  return (
    <>
      <PageHeader
        title="Material Inventory"
        subtitle={`Stock value on hand ${amt(totalValue)} · moving-average valuation`}
        actions={
          <Link href="/inventory/materials" className="btn-ghost">
            Manage materials
          </Link>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={qs(t.id)}
            scroll={false}
            className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-lg font-extrabold shadow-sm transition ${tab === t.id ? t.on : `bg-white ${t.off}`}`}
          >
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base ${tab === t.id ? "bg-white/20" : "bg-slate-900 text-amber-300"}`}
            >
              {t.n}
            </span>
            {t.label}
          </Link>
        ))}
      </div>
      <FilterBar reset={`/inventory?tab=${tab}`}>
        <input type="hidden" name="tab" value={tab} />
        <SelectField
          label="Site"
          name="project"
          placeholder="All sites"
          defaultValue={projectId ?? ""}
          options={siteOpts}
        />
        <SelectField
          label="Material"
          name="material"
          placeholder="All materials"
          defaultValue={materialId ?? ""}
          options={matOpts}
        />
        <Field label="From" name="from" type="date" defaultValue={from} />
        <Field label="To" name="to" type="date" defaultValue={to} />
      </FilterBar>

      {/* 1 */}
      {tab === "stock-in" && (
        <section id="stock-in" className="scroll-mt-4">
          <Card
            title={<Sec n={1} title="Purchase / Stock-In" />}
            className="mb-6"
          >
            <ActionForm
              action={purchaseWithSize}
              submitLabel="Record purchase"
              resetOnSuccess
            >
              <PurchaseFields
                materials={mats}
                projects={projects}
                vendors={vendors.map((v) => v.name)}
                today={today()}
                defaultProject={projectId ?? undefined}
              />
              <div className="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
                <div className="mb-3 text-lg font-bold text-slate-900">
                  Payment
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <SelectField
                    label="Payment type"
                    name="pay_mode"
                    options={[
                      { value: "", label: "Not paid (Due)" },
                      ...["Cash", "UPI", "Bank", "Cheque"].map((v) => ({
                        value: v,
                        label: v,
                      })),
                    ]}
                  />
                  <Field
                    label="Amount paid (₹) · blank = full"
                    name="pay_amount"
                    type="number"
                    min={0}
                    step="any"
                  />
                  <Field label="UPI / ref. no." name="pay_ref" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Total = quantity × rate + GST. You can type the total and the
                rate is worked out. Stock bought on a vendor bill is received
                automatically.
              </p>
            </ActionForm>
          </Card>
          <Card
            title={
              <span className="text-lg font-extrabold text-slate-900">
                Purchase / stock-in table · Due {amt(totalDue)}
              </span>
            }
            className="mb-8"
            pad={false}
          >
            {purchases.length === 0 ? (
              <Empty>No purchases recorded.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Material</th>
                      <th>Received at</th>
                      <th className="num">Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Total amount</th>
                      <th>Vendor / note</th>
                      <th>Payment</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {purchases.map((m) => (
                      <tr key={m.id}>
                        <td className="whitespace-nowrap">
                          {fmtDate(m.move_date)}
                        </td>
                        <td className="font-medium">{m.material}</td>
                        <td>{loc(m.project_id)}</td>
                        <td className="num">
                          {qtyFmt(m.qty)} {m.unit}
                        </td>
                        <td className="num">{amt(m.rate)}</td>
                        <td className="num">
                          {amt(m.total_amount ?? m.qty * m.rate)}
                        </td>
                        <td className="max-w-56 text-slate-500">
                          {m.vendor_name && (
                            <span className="font-medium text-slate-700">
                              {m.vendor_name}{" "}
                            </span>
                          )}
                          {m.note}
                          {m.docs.map((d: any) => (
                            <a
                              key={d.id}
                              href={`/api/files/${d.id}`}
                              target="_blank"
                              className="link ml-2 text-xs"
                            >
                              {d.kind === "GST_BILL" ? "GST bill" : "Challan"}
                            </a>
                          ))}
                        </td>
                        <td className="min-w-64">
                          {m.ref_type === "bill" ? (
                            <Badge tone="blue">In Vendor Bills</Badge>
                          ) : (
                            <>
                              <Badge
                                tone={
                                  payOf(m).due <= 0.01
                                    ? "green"
                                    : payOf(m).paid > 0
                                      ? "amber"
                                      : "red"
                                }
                              >
                                {payOf(m).due <= 0.01
                                  ? "Paid"
                                  : payOf(m).paid > 0
                                    ? "Partly paid"
                                    : "Due"}
                              </Badge>
                              <div className="text-xs">
                                Paid {amt(payOf(m).paid)} ·{" "}
                                <b>Due {amt(payOf(m).due)}</b>
                              </div>
                              {(m.payments ?? []).map((p: any) => (
                                <div
                                  key={p.id}
                                  className="flex items-center gap-2 text-xs text-slate-500"
                                >
                                  <span>
                                    {fmtDate(p.pay_date)} · {p.mode} ·{" "}
                                    {amt(p.amount)}
                                    {p.ref ? " · " + p.ref : ""}
                                  </span>
                                  <ActionForm
                                    action={deleteStockPayment}
                                    submitLabel="Remove"
                                    submitClass="link-danger text-xs"
                                  >
                                    <input
                                      type="hidden"
                                      name="move_id"
                                      value={m.id}
                                    />
                                    <input
                                      type="hidden"
                                      name="id"
                                      value={p.id}
                                    />
                                  </ActionForm>
                                </div>
                              ))}
                              {payOf(m).due > 0.01 && (
                                <details className="mt-1">
                                  <summary className="link cursor-pointer text-xs">
                                    Add payment
                                  </summary>
                                  <ActionForm
                                    action={addStockPayment}
                                    submitLabel="Save payment"
                                    resetOnSuccess
                                  >
                                    <input
                                      type="hidden"
                                      name="move_id"
                                      value={m.id}
                                    />
                                    <div className="grid gap-2">
                                      <Field
                                        label="Date"
                                        name="pay_date"
                                        type="date"
                                        required
                                        defaultValue={today()}
                                      />
                                      <Field
                                        label="Amount (₹)"
                                        name="amount"
                                        type="number"
                                        min={0}
                                        step="any"
                                        required
                                      />
                                      <SelectField
                                        label="Payment type"
                                        name="mode"
                                        options={[
                                          "Cash",
                                          "UPI",
                                          "Bank",
                                          "Cheque",
                                        ].map((v) => ({ value: v, label: v }))}
                                      />
                                      <Field
                                        label="UPI / ref. no."
                                        name="ref"
                                      />
                                    </div>
                                  </ActionForm>
                                </details>
                              )}
                            </>
                          )}
                        </td>
                        <td className="text-right">
                          {m.ref_type !== "bill" && (
                            <DeleteButton action={deleteMove} id={m.id} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card
            title={
              <span className="text-lg font-extrabold text-slate-900">
                Issue store → site / return site → store
              </span>
            }
            className="mb-8"
          >
            <ActionForm
              action={moveWithSize}
              submitLabel="Record"
              resetOnSuccess
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <SelectField
                  label="Type"
                  name="type"
                  required
                  options={[
                    { value: "ISSUE", label: "Issue store → site" },
                    { value: "RETURN", label: "Return site → store" },
                  ]}
                />
                <SelectField
                  label="Material"
                  name="material_id"
                  required
                  placeholder="— Select —"
                  options={matOpts}
                  className="lg:col-span-2"
                />
                <SelectField
                  label="Site"
                  name="project_id"
                  required
                  placeholder="— Select —"
                  defaultValue={projectId ?? ""}
                  options={siteOpts}
                  className="lg:col-span-2"
                />
                <Field
                  label="Date"
                  name="move_date"
                  type="date"
                  required
                  defaultValue={today()}
                />
                <Field
                  label="Quantity"
                  name="qty"
                  type="number"
                  min={0}
                  step="any"
                  required
                />
                <Field
                  label="Size (mm)"
                  name="size_mm"
                  type="number"
                  step="any"
                  min={0.1}
                  placeholder="Any size"
                />
                <Field
                  label="Note"
                  name="note"
                  className="lg:col-span-4"
                  placeholder="Challan no., vehicle, remarks…"
                />
              </div>
            </ActionForm>
          </Card>
        </section>
      )}

      {/* 2 */}
      {tab === "site-return" && (
        <section id="site-return" className="scroll-mt-4">
          <Card
            title={<Sec n={2} title="Site-to-Site Purchase Return" />}
            className="mb-6"
          >
            <ActionForm
              action={returnWithSize}
              submitLabel="Record return"
              resetOnSuccess
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <Field
                  label="Date"
                  name="move_date"
                  type="date"
                  required
                  defaultValue={today()}
                />
                <SelectField
                  label="Material"
                  name="material_id"
                  required
                  placeholder="— Select —"
                  options={matOpts}
                  className="lg:col-span-2"
                />
                <Field
                  label="Size (mm)"
                  name="size_mm"
                  type="number"
                  step="any"
                  min={0.1}
                  placeholder="Any size"
                />
                <SelectField
                  label="From site (returning)"
                  name="from_project_id"
                  required
                  placeholder="— Select —"
                  options={siteOpts}
                  className="lg:col-span-2"
                />
                <SelectField
                  label="To site (receiving)"
                  name="to_project_id"
                  required
                  placeholder="— Select —"
                  options={siteOpts}
                />
                <Field
                  label="Quantity"
                  name="qty"
                  type="number"
                  min={0}
                  step="any"
                  required
                />
                <Field
                  label="Vendor (if bought from)"
                  name="vendor_name"
                  className="lg:col-span-2"
                />
                <Field
                  label="Reason / remarks"
                  name="note"
                  className="lg:col-span-3"
                />
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Stock is reduced at the returning site and added at the
                receiving site, valued at the returning site's average rate.
              </p>
            </ActionForm>
          </Card>
          <Card
            title={
              <span className="text-lg font-extrabold text-slate-900">
                Site-to-site purchase return table
              </span>
            }
            className="mb-8"
            pad={false}
          >
            {returns.length === 0 ? (
              <Empty>No site-to-site returns recorded.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Material</th>
                      <th>From site</th>
                      <th>To site</th>
                      <th className="num">Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Amount</th>
                      <th>Vendor / reason</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {returns.map((m) => (
                      <tr key={m.id}>
                        <td className="whitespace-nowrap">
                          {fmtDate(m.move_date)}
                        </td>
                        <td className="font-medium">{m.material}</td>
                        <td>{loc(m.project_id)}</td>
                        <td>{loc(m.counter_project_id)}</td>
                        <td className="num">
                          {qtyFmt(-m.qty)} {m.unit}
                        </td>
                        <td className="num">{amt(m.rate)}</td>
                        <td className="num">{amt(m.total_amount)}</td>
                        <td className="text-slate-500">
                          {m.vendor_name && (
                            <span className="font-medium text-slate-700">
                              {m.vendor_name}{" "}
                            </span>
                          )}
                          {m.note}
                        </td>
                        <td className="text-right">
                          <DeleteButton
                            action={deleteMove}
                            id={m.id}
                            message="Delete this return (both sides)?"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* 3 */}
      {tab === "consumption" && (
        <section id="consumption" className="scroll-mt-4">
          <Card
            title={<Sec n={3} title="Daily Consumption" />}
            className="mb-6"
          >
            <ActionForm
              action={moveWithSize}
              submitLabel="Record consumption"
              resetOnSuccess
            >
              <input type="hidden" name="type" value="CONSUME" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <Field
                  label="Date"
                  name="move_date"
                  type="date"
                  required
                  defaultValue={today()}
                />
                <SelectField
                  label="Site"
                  name="project_id"
                  required
                  placeholder="— Select —"
                  defaultValue={projectId ?? ""}
                  options={siteOpts}
                  className="lg:col-span-2"
                />
                <SelectField
                  label="Material"
                  name="material_id"
                  required
                  placeholder="— Select —"
                  options={matOpts}
                  className="lg:col-span-2"
                />
                <Field
                  label="Size (mm)"
                  name="size_mm"
                  type="number"
                  step="any"
                  min={0.1}
                  placeholder="Any size"
                />
                <Field
                  label="Quantity used"
                  name="qty"
                  type="number"
                  min={0}
                  step="any"
                  required
                />
                <Field
                  label="Work / remarks"
                  name="note"
                  className="lg:col-span-6"
                  placeholder="e.g. slab casting, first floor"
                />
              </div>
            </ActionForm>
          </Card>
          <Card
            title={
              <span className="text-lg font-extrabold text-slate-900">
                Daily consumption table
              </span>
            }
            className="mb-8"
            pad={false}
          >
            {consumed.length === 0 ? (
              <Empty>No consumption recorded.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Site</th>
                      <th>Material</th>
                      <th className="num">Qty used</th>
                      <th className="num">Rate</th>
                      <th className="num">Value</th>
                      <th>Work / remarks</th>
                      <th className="num">Day total</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {consumed.map((m, i) => (
                      <tr key={m.id}>
                        <td className="whitespace-nowrap">
                          {fmtDate(m.move_date)}
                        </td>
                        <td>{loc(m.project_id)}</td>
                        <td className="font-medium">{m.material}</td>
                        <td className="num">
                          {qtyFmt(-m.qty)} {m.unit}
                        </td>
                        <td className="num">{amt(m.rate)}</td>
                        <td className="num">{amt(-m.qty * m.rate)}</td>
                        <td className="text-slate-500">{m.note}</td>
                        <td className="num text-slate-500">
                          {i === 0 || consumed[i - 1].move_date !== m.move_date
                            ? amt(dayTotals.get(m.move_date))
                            : ""}
                        </td>
                        <td className="text-right">
                          <DeleteButton action={deleteMove} id={m.id} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* 4 */}
      {tab === "ledger" && (
        <section id="ledger" className="scroll-mt-4">
          <Card
            title={<Sec n={4} title="Stock / Ledger Summary" />}
            className="mb-6"
            pad={false}
          >
            {mats.length === 0 ? (
              <Empty>Add materials first.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th className="num">Central store</th>
                      {sites.map((s) => (
                        <th key={s.id} className="num">
                          <Link
                            href={`/inventory?tab=ledger&project=${s.id}`}
                            className="hover:underline"
                          >
                            {s.code}
                          </Link>
                        </th>
                      ))}
                      <th className="num">Total</th>
                      <th className="num">Min.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mats.map((m) => {
                      const store = qty(m.id, null);
                      const total = bal
                        .filter((b) => b.material_id === m.id)
                        .reduce((s, b) => s + b.qty, 0);
                      const low = m.min_stock > 0 && store < m.min_stock;
                      return (
                        <Fragment key={m.id}>
                          <tr>
                            <td className="font-medium">
                              <Link
                                href={`/inventory?tab=ledger&material=${m.id}`}
                                className="hover:underline"
                              >
                                {m.name}
                              </Link>
                              <span className="ml-1 text-xs text-slate-400">
                                {m.unit}
                              </span>
                            </td>
                            <td
                              className={`num ${low ? "font-semibold text-red-600" : ""}`}
                            >
                              {qtyFmt(store)}
                              {low && <Badge tone="red"> low</Badge>}
                            </td>
                            {sites.map((s) => (
                              <td key={s.id} className="num">
                                {qty(m.id, s.id) ? (
                                  qtyFmt(qty(m.id, s.id))
                                ) : (
                                  <span className="text-slate-300">–</span>
                                )}
                              </td>
                            ))}
                            <td className="num font-semibold">
                              {qtyFmt(total)}
                            </td>
                            <td className="num text-slate-400">
                              {m.min_stock ? qtyFmt(m.min_stock) : "—"}
                            </td>
                          </tr>
                          {sizesOf(m.id).map((size) => (
                            <tr key={size ?? "none"} className="text-slate-500">
                              <td className="pl-8">
                                ↳ {size ? `${size} mm` : "Size not set"}
                              </td>
                              <td className="num">
                                {qtyFmt(qty(m.id, null, size))}
                              </td>
                              {sites.map((s) => (
                                <td key={s.id} className="num">
                                  {qty(m.id, s.id, size)
                                    ? qtyFmt(qty(m.id, s.id, size))
                                    : "–"}
                                </td>
                              ))}
                              <td className="num">
                                {qtyFmt(
                                  r2(
                                    bal
                                      .filter(
                                        (b) =>
                                          b.material_id === m.id &&
                                          b.size_mm === size,
                                      )
                                      .reduce((s, b) => s + b.qty, 0),
                                  ),
                                )}
                              </td>
                              <td />
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card
            title={
              <span className="text-lg font-extrabold text-slate-900">
                {materialId
                  ? `Ledger · ${matMap.get(materialId)?.name}${projectId ? " · " + loc(projectId) : " · all locations"}`
                  : "Stock ledger"}
              </span>
            }
            className="mb-6"
            pad={false}
          >
            {!materialId ? (
              <Empty>
                Pick a material in the filter above (or click a material name)
                to see its ledger with running balance.
              </Empty>
            ) : ledger.length === 0 ? (
              <Empty>No movements.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Particulars</th>
                      <th>Location</th>
                      <th className="num">In</th>
                      <th className="num">Out</th>
                      <th className="num">Balance</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((m) => {
                      const [label, tone] = TYPE_LABEL[m.type] ?? [
                        m.type,
                        "slate" as const,
                      ];
                      return (
                        <tr key={m.id}>
                          <td className="whitespace-nowrap">
                            {fmtDate(m.move_date)}
                          </td>
                          <td>
                            <Badge tone={tone}>{label}</Badge>
                          </td>
                          <td>{loc(m.project_id)}</td>
                          <td className="num">
                            {m.qty > 0 ? qtyFmt(m.qty) : ""}
                          </td>
                          <td className="num text-red-600">
                            {m.qty < 0 ? qtyFmt(-m.qty) : ""}
                          </td>
                          <td className="num font-semibold">
                            {qtyFmt(m.running)}
                          </td>
                          <td className="max-w-56 truncate text-slate-500">
                            {m.vendor_name} {m.note}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}
    </>
  );
}
