import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import AutoRefresh from "@/components/AutoRefresh";
import { GroupedBars } from "@/components/charts";
import { COLORS } from "@/lib/colors";
import {
  Card,
  Empty,
  FilterBar,
  PageHeader,
  SelectField,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { find } from "@/lib/db";
import { dashboardData, type AgeBuckets } from "@/lib/queries";
import {
  amt,
  fmtDate,
  fyLabel,
  fyOptions,
  inr,
  inrShort,
  monthLabel,
  qtyFmt,
  resolvePeriod,
} from "@/lib/utils";

export const metadata = { title: "Dashboard" };

function Ageing({
  title,
  a,
  href,
}: {
  title: string;
  a: AgeBuckets;
  href: string;
}) {
  const rows: [string, number][] = [
    ["Not yet due", a.current],
    ["1–30 days", a.d30],
    ["31–60 days", a.d60],
    ["61–90 days", a.d90],
    ["90+ days", a.d90p],
  ];
  return (
    <Card
      title={title}
      actions={
        <Link href={href} className="link text-xs">
          Details →
        </Link>
      }
    >
      <div className="mb-3 break-words text-xl font-bold tabular-nums">
        {inr(a.total)}
      </div>
      <ul className="space-y-1.5 text-sm">
        {rows.map(([l, v], i) => (
          <li key={l} className="flex justify-between gap-3">
            <span
              className={i >= 3 && v > 0 ? "text-red-600" : "text-slate-500"}
            >
              {l}
            </span>
            <span className="break-all text-right tabular-nums font-medium">
              {inr(v)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string; project?: string }>;
}) {
  const sp = await searchParams;
  const period = resolvePeriod(sp);
  const d = await dashboardData(period.from, period.to);
  const fy = Number(period.fy);
  const pid = Number(sp.project) || null;
  const bank = await find<any>("bank_transactions");
  const bankBy = (id: number) => {
    const m = bank.filter(
      (t) =>
        t.project_id === id &&
        !t.transfer_ref &&
        t.txn_date >= period.from &&
        t.txn_date <= period.to,
    );
    return {
      in: m
        .filter((t) => t.type === "Credit")
        .reduce((a, t) => a + t.amount, 0),
      out: m
        .filter((t) => t.type === "Debit")
        .reduce((a, t) => a + t.amount, 0),
    };
  };
  const sel = pid ? d.sites.find((x) => x.id === pid) : undefined;
  const selBank = sel ? bankBy(sel.id) : null;

  const exportHref = `/api/dashboard/export?fy=${period.fy}${
    pid ? `&project=${pid}` : ""
  }`;
  const pdfHref = `/api/dashboard/export-pdf?fy=${period.fy}${
    pid ? `&project=${pid}` : ""
  }`;

  const siteData = d.sites
    .filter((s) => s.income > 0 || s.actual > 0)
    .slice(0, 8)
    .map((s) => ({
      name: s.code,
      Billed: Math.round(s.income),
      Cost: Math.round(s.actual),
    }));

  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader
        title="Dashboard"
        subtitle={`Financial year ${fyLabel(fy)} · amounts exclude GST unless stated`}
        actions={
          <span className="flex items-center gap-2">
            <a
              href={pdfHref}
              className="btn-ghost"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Download PDF report
            </a>
            <a
              href={exportHref}
              className="btn-ghost"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Excel
            </a>
          </span>
        }
      />
      <FilterBar reset="/">
        <SelectField
          label="Financial year"
          name="fy"
          options={fyOptions()}
          defaultValue={period.fy}
        />
        <SelectField
          key={pid ?? "all"}
          label="Project"
          name="project"
          placeholder="All projects"
          defaultValue={pid ?? ""}
          options={d.sites.map((x) => ({
            value: x.id,
            label: `${x.code} · ${x.name}`,
          }))}
        />
      </FilterBar>

      {sel && selBank && (
        <Card
          title={`Project · ${sel.code} — ${sel.name}`}
          className="mb-6"
          actions={
            <span className="flex items-center gap-3 text-xs">
              <StatusBadge status={sel.status} />
              <Link href={`/projects/${sel.id}`} className="link">
                Open project →
              </Link>
              <Link href={`/bank?project=${sel.id}`} className="link">
                Bank statement →
              </Link>
            </span>
          }
        >
          <div className="mb-4 text-xs text-slate-500">
            Client: <b className="text-slate-700">{sel.client_name ?? "—"}</b> ·
            figures for FY {fyLabel(fy)}, ex-GST
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Contract value"
              value={inrShort(sel.contract_value)}
            />
            <StatCard label="Billed" value={inrShort(sel.income)} />
            <StatCard
              label="Received"
              value={inrShort(sel.received)}
              sub={`Billed − received: ${inrShort(sel.income - sel.received)}`}
            />
            <StatCard
              label="Profit"
              value={inrShort(sel.profit)}
              sub={
                sel.income > 0 ? `${sel.margin.toFixed(1)}% margin` : undefined
              }
              tone={
                sel.profit < 0 ? "bad" : sel.profit > 0 ? "good" : undefined
              }
            />
            <StatCard label="Budget" value={inrShort(sel.budget)} />
            <StatCard
              label="Actual cost"
              value={inrShort(sel.actual)}
              sub={
                sel.variance >= 0
                  ? `Under budget by ${inrShort(sel.variance)}`
                  : `Over budget by ${inrShort(-sel.variance)}`
              }
              tone={sel.variance < 0 ? "bad" : undefined}
            />
            <StatCard
              label="Bank money in"
              value={inrShort(selBank.in)}
              tone="good"
            />
            <StatCard
              label="Bank money out"
              value={inrShort(selBank.out)}
              sub={`Net ${inrShort(selBank.in - selBank.out)}`}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Cost head</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Material", sel.material_cost],
                    ["Labour", sel.labour_cost],
                    [
                      "Subcontract (bills and rate contracts)",
                      sel.subcontract_cost,
                    ],
                    ["Equipment / JCB / transport", sel.equipment_cost],
                    ["Site expenses", sel.site_expense_cost],
                    ["Vendor bills (other)", sel.vendor_other_cost],
                    ["Departmental office expenses", sel.dept_cost],
                    ["Development expenses", sel.dev_cost],
                    ["CA expenses (project entries)", sel.ca_cost],
                    ["Maintenance costs", sel.maint_cost],
                    [
                      "Advances paid to vendors (no bill yet)",
                      sel.advance_cost,
                    ],
                  ] as [string, number][]
                ).map(([l, v]) => (
                  <tr key={l}>
                    <td>{l}</td>
                    <td className="num">{amt(v)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td>Total actual cost</td>
                  <td className="num">{amt(sel.actual)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Active sites"
          value={String(d.activeProjects)}
          sub={`${d.sites.length} projects total`}
        />
        <StatCard
          label="Billed (FY)"
          value={inrShort(d.totals.income)}
          sub="Work value, ex-GST"
        />
        <StatCard
          label="Received (FY)"
          value={inrShort(d.totals.received)}
          sub="Incl. advances"
        />
        <StatCard
          label="Receivable"
          value={inrShort(d.receivables.total)}
          sub="Outstanding from clients"
          tone={d.receivables.total > 0 ? "warn" : undefined}
        />
        <StatCard
          label="Payable"
          value={inrShort(d.payables.total)}
          sub="Owed to vendors"
          tone={d.payables.total > 0 ? "warn" : undefined}
        />
        <StatCard
          label="Profit (FY)"
          value={inrShort(d.totals.profit)}
          sub={
            d.totals.income > 0
              ? `${((d.totals.profit / d.totals.income) * 100).toFixed(1)}% margin`
              : "Billed less cost"
          }
          tone={
            d.totals.profit < 0
              ? "bad"
              : d.totals.profit > 0
                ? "good"
                : undefined
          }
        />
      </div>

      <Card title="Cost heads (all projects)" className="mt-6" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Cost head</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Material", "material_cost"],
                  ["Labour (attendance and labour bills)", "labour_cost"],
                  [
                    "Subcontract (bills and rate contracts)",
                    "subcontract_cost",
                  ],
                  ["Equipment / JCB / transport", "equipment_cost"],
                  ["Site expenses", "site_expense_cost"],
                  ["Vendor bills (other)", "vendor_other_cost"],
                  ["Departmental office expenses", "dept_cost"],
                  ["Development expenses", "dev_cost"],
                  ["CA expenses (project entries)", "ca_cost"],
                  ["Maintenance costs", "maint_cost"],
                  [
                    "Advances paid to vendors / subcontractors (no bill yet)",
                    "advance_cost",
                  ],
                ] as [string, keyof (typeof d.sites)[number]][]
              ).map(([l, k]) => (
                <tr key={k}>
                  <td>{l}</td>
                  <td className="num">
                    {amt(d.sites.reduce((a, s) => a + (s[k] as number), 0))}
                  </td>
                </tr>
              ))}
              {d.unassigned.ca > 0 && (
                <tr>
                  <td>CA expenses (no project)</td>
                  <td className="num">{amt(d.unassigned.ca)}</td>
                </tr>
              )}
              {d.unassigned.advances !== 0 && (
                <tr>
                  <td>Advances paid to vendors (no bill yet, no project)</td>
                  <td className="num">{amt(d.unassigned.advances)}</td>
                </tr>
              )}
              {d.unassigned.bills > 0 && (
                <tr>
                  <td>Vendor bill lines with no project</td>
                  <td className="num">{amt(d.unassigned.bills)}</td>
                </tr>
              )}
              <tr className="font-semibold">
                <td>Total actual cost</td>
                <td className="num">{amt(d.totals.actual)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Billed vs cost by site">
          <GroupedBars
            data={siteData}
            xKey="name"
            series={[
              { key: "Billed", name: "Billed", color: COLORS.billed },
              { key: "Cost", name: "Actual cost", color: COLORS.cost },
            ]}
          />
        </Card>
        <Card title="Monthly billing, receipts and spend">
          <GroupedBars
            data={d.series.map((m) => ({
              name: monthLabel(m.month).slice(0, 3),
              Billed: Math.round(m.billed),
              Received: Math.round(m.received),
              Spend: Math.round(m.spend),
            }))}
            xKey="name"
            series={[
              { key: "Billed", name: "Billed", color: COLORS.billed },
              { key: "Received", name: "Received", color: COLORS.received },
              { key: "Spend", name: "Spend", color: COLORS.cost },
            ]}
          />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Ageing
          title="Client receivables"
          a={d.receivables}
          href="/reports/receivables"
        />
        <Ageing
          title="Vendor payables"
          a={d.payables}
          href="/reports/payables"
        />

        <Card title="Overdue" pad={false}>
          {d.overdueInvoices.length + d.overdueBills.length === 0 ? (
            <Empty>Nothing overdue. 🎉</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {d.overdueInvoices.map((i) => (
                <li key={`i${i.id}`} className="px-5 py-2.5">
                  <Link
                    href={`/billing/${i.id}`}
                    className="font-medium hover:underline"
                  >
                    {i.inv_no}
                  </Link>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>
                      {i.client_name} · due {fmtDate(i.due_date)}
                    </span>
                    <span className="font-medium text-red-600">
                      {amt(i.balance)}
                    </span>
                  </div>
                </li>
              ))}
              {d.overdueBills.map((b) => (
                <li key={`b${b.id}`} className="px-5 py-2.5">
                  <Link
                    href={`/purchases/${b.id}`}
                    className="font-medium hover:underline"
                  >
                    {b.vendor_name} · {b.bill_no}
                  </Link>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>to pay · due {fmtDate(b.due_date)}</span>
                    <span className="font-medium text-red-600">
                      {amt(b.balance)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Low stock (central store)" pad={false}>
          {d.low.length === 0 ? (
            <Empty>All materials above minimum level.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {d.low.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between px-5 py-2.5"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    {m.name}
                  </span>
                  <span className="tabular-nums text-xs text-slate-500">
                    <b className="text-red-600">{qtyFmt(m.qty)}</b> /{" "}
                    {qtyFmt(m.min_stock)} {m.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Site-wise profitability"
        className="mt-6"
        pad={false}
        actions={
          <Link href="/reports/site-pnl" className="link text-xs">
            Full report →
          </Link>
        }
      >
        {d.sites.length === 0 ? (
          <Empty>
            No projects yet.{" "}
            <Link href="/projects/new" className="link">
              Create your first project
            </Link>
            .
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th className="num">Contract</th>
                  <th className="num">Billed</th>
                  <th className="num">Received</th>
                  <th className="num">Bank in</th>
                  <th className="num">Bank out</th>
                  <th className="num">Budget</th>
                  <th className="num">Actual cost</th>
                  <th className="num">Profit</th>
                  <th className="num">Margin</th>
                </tr>
              </thead>
              <tbody>
                {d.sites.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link
                        href={`/?project=${s.id}&fy=${period.fy}`}
                        className="font-medium hover:underline"
                      >
                        {s.name}
                      </Link>
                      <div className="text-xs text-slate-400">
                        {s.code}
                        {s.client_name ? ` · ${s.client_name}` : ""}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="num">{amt(s.contract_value)}</td>
                    <td className="num">{amt(s.income)}</td>
                    <td className="num">{amt(s.received)}</td>
                    <td className="num text-emerald-700">
                      {amt(bankBy(s.id).in)}
                    </td>
                    <td className="num text-red-600">
                      {amt(bankBy(s.id).out)}
                    </td>
                    <td className="num">{amt(s.budget)}</td>
                    <td className="num">{amt(s.actual)}</td>
                    <td
                      className={`num font-semibold ${s.profit < 0 ? "text-red-600" : "text-emerald-700"}`}
                    >
                      {amt(s.profit)}
                    </td>
                    <td className="num">
                      {s.income > 0 ? s.margin.toFixed(1) + "%" : "—"}
                    </td>
                  </tr>
                ))}
                {d.unassigned.total !== 0 && (
                  <tr className="bg-slate-50">
                    <td>
                      <span className="font-medium">
                        Costs not tied to a project
                      </span>
                      <div className="text-xs text-slate-400">
                        Vendor advances with no bill, CA expenses and vendor
                        bill lines with no project
                      </div>
                    </td>
                    <td />
                    <td className="num" colSpan={5} />
                    <td className="num" />
                    <td className="num">{amt(d.unassigned.total)}</td>
                    <td className="num font-semibold text-red-600">
                      {amt(-d.unassigned.total)}
                    </td>
                    <td />
                  </tr>
                )}
                <tr className="font-semibold">
                  <td>Total</td>
                  <td />
                  <td className="num" colSpan={5} />
                  <td className="num">{amt(d.totals.budget)}</td>
                  <td className="num">{amt(d.totals.actual)}</td>
                  <td
                    className={`num ${d.totals.profit < 0 ? "text-red-600" : "text-emerald-700"}`}
                  >
                    {amt(d.totals.profit)}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
