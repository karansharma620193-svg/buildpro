import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import LabourTabs from "@/components/LabourTabs";
import { PrintButton } from "@/components/forms";
import {
  Badge,
  Card,
  Empty,
  Field,
  FilterBar,
  PageHeader,
  StatCard,
} from "@/components/ui";
import { find } from "@/lib/db";
import { workerBalances } from "@/lib/queries";
import { amt, inr, monthRange, r2, today } from "@/lib/utils";

export const metadata = { title: "Salary table" };

/** Month-wise salary / wage sheet. Everything is worked out from the attendance of the selected month. */
export default async function SalaryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "")
    ? sp.month!
    : today().slice(0, 7);
  const { from, to } = monthRange(month);
  const dim = Number(to.slice(8, 10));
  const [balances, att, advs, pays] = await Promise.all([
    workerBalances(to),
    find<any>("attendance"),
    find<any>("labour_advances"),
    find<any>("wage_payments"),
  ]);
  const monthAtt = att.filter((a) => a.att_date >= from && a.att_date <= to);
  const rows = balances
    .map((w) => {
      const a = monthAtt.filter((x) => x.worker_id === w.id);
      const P = a.filter((x) => x.status === "P").length,
        H = a.filter((x) => x.status === "H").length,
        A = a.filter((x) => x.status === "A").length;
      const ot = r2(a.reduce((s, x) => s + (x.ot_hours ?? 0), 0));
      const gross = r2(a.reduce((s, x) => s + (x.wage ?? 0), 0));
      const advMonth = r2(
        advs
          .filter(
            (x) =>
              x.worker_id === w.id && x.adv_date >= from && x.adv_date <= to,
          )
          .reduce((s, x) => s + x.amount, 0),
      );
      const paid = r2(
        pays
          .filter(
            (x) =>
              x.worker_id === w.id && x.pay_date >= from && x.pay_date <= to,
          )
          .reduce((s, x) => s + x.net_paid, 0),
      );
      const recover = Math.min(w.advance_balance, w.due);
      return {
        ...w,
        P,
        H,
        A,
        ot,
        gross,
        advMonth,
        paid,
        days: P + H / 2,
        recover,
        net: r2(w.due - recover),
        marked: a.length,
      };
    })
    .filter((r) => r.marked > 0 || r.due > 0.5 || r.advance_balance > 0.5);
  const tot = (k: string) => r2(rows.reduce((s, r: any) => s + r[k], 0));

  return (
    <>
      <PageHeader
        title="Salary table"
        subtitle={`Salary / wages for ${month}, calculated automatically from attendance. Salaried staff are charged their full monthly salary for every month in which they worked at least one day (Present or Half day), not per day.`}
        actions={<PrintButton label="Print" />}
      />
      <AutoRefresh />
      <LabourTabs active="salary" />
      <FilterBar reset="/labour/salary">
        <Field label="Month" name="month" type="month" defaultValue={month} />
      </FilterBar>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Salary / wages earned"
          value={inr(tot("gross"))}
          sub={`${rows.length} people`}
        />
        <StatCard label="Paid in month" value={inr(tot("paid"))} />
        <StatCard
          label="Advance to recover"
          value={inr(tot("recover"))}
          tone={tot("recover") > 0 ? "warn" : undefined}
        />
        <StatCard
          label="Net payable now"
          value={inr(tot("net"))}
          sub={`Dues up to ${to}`}
          tone={tot("net") > 0 ? "warn" : undefined}
        />
      </div>
      <Card pad={false}>
        {rows.length === 0 ? (
          <Empty>No attendance or dues for this month.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Pay type</th>
                  <th className="num">Rate</th>
                  <th className="num">Present</th>
                  <th className="num">Half</th>
                  <th className="num">Absent</th>
                  <th className="num">Paid days</th>
                  <th className="num">OT hrs</th>
                  <th className="num">Salary / wages</th>
                  <th className="num">Advance given</th>
                  <th className="num">Advance balance</th>
                  <th className="num">Paid</th>
                  <th className="num">Due</th>
                  <th className="num">Net after advance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">
                      {r.name}
                      <div className="text-xs text-slate-400">{r.trade}</div>
                    </td>
                    <td>
                      {r.pay_type === "SALARY" ? (
                        <Badge tone="blue">Salary</Badge>
                      ) : (
                        <Badge>Daily wage</Badge>
                      )}
                    </td>
                    <td className="num">
                      {r.pay_type === "SALARY"
                        ? `${amt(r.monthly_salary)}/mo`
                        : `${amt(r.daily_wage)}/day`}
                    </td>
                    <td className="num">{r.P}</td>
                    <td className="num">{r.H}</td>
                    <td className="num">{r.A}</td>
                    <td className="num font-medium">{r.days}</td>
                    <td className="num">{r.ot || "—"}</td>
                    <td className="num font-semibold">{amt(r.gross)}</td>
                    <td className="num">
                      {r.advMonth ? amt(r.advMonth) : "—"}
                    </td>
                    <td className="num">{amt(r.advance_balance)}</td>
                    <td className="num">{r.paid ? amt(r.paid) : "—"}</td>
                    <td className="num">{amt(r.due)}</td>
                    <td className="num font-semibold text-amber-700">
                      {amt(r.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={8}>Total</td>
                  <td className="num">{amt(tot("gross"))}</td>
                  <td className="num">{amt(tot("advMonth"))}</td>
                  <td className="num">{amt(tot("advance_balance"))}</td>
                  <td className="num">{amt(tot("paid"))}</td>
                  <td className="num">{amt(tot("due"))}</td>
                  <td className="num">{amt(tot("net"))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-sm text-slate-500">
        To pay salary, go to{" "}
        <Link href={`/labour/wages?upto=${to}`} className="link">
          Advances & wage payments
        </Link>{" "}
        (pre-set to the end of this month). Advances are recovered there.
      </p>
    </>
  );
}
