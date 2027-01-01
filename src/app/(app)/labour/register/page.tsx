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
  SelectField,
} from "@/components/ui";
import { find } from "@/lib/db";
import { projectOptions } from "@/lib/queries";
import { healSalaries } from "@/lib/salary";
import { amt, monthRange, r2, today } from "@/lib/utils";

export const metadata = { title: "Monthly attendance register" };

const CELL: Record<string, string> = {
  P: "bg-emerald-100 text-emerald-800",
  H: "bg-amber-100 text-amber-800",
  A: "bg-red-100 text-red-700",
};

/** One row per worker, one column per day of the month: P / H / A, with day counts and pay at the right. */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; project?: string }>;
}) {
  const sp = await searchParams;
  await healSalaries();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "")
    ? sp.month!
    : today().slice(0, 7);
  const projectId = Number(sp.project) || 0;
  const { from, to, days } = monthRange(month);
  const [workers, att, projects] = await Promise.all([
    find<any>("workers"),
    find<any>("attendance"),
    projectOptions(true),
  ]);
  const monthAtt = att.filter(
    (a) =>
      a.att_date >= from &&
      a.att_date <= to &&
      (!projectId || a.project_id === projectId),
  );
  const dayNums = Array.from({ length: days }, (_, i) => i + 1);
  const dow = (d: number) =>
    new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, d),
    ).getUTCDay();

  const rows = workers
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
    )
    .map((w) => {
      const mine = monthAtt.filter((a) => a.worker_id === w.id);
      const byDay = new Map<number, any>(
        mine.map((a) => [Number(a.att_date.slice(8, 10)), a]),
      );
      const P = mine.filter((a) => a.status === "P").length,
        H = mine.filter((a) => a.status === "H").length,
        A = mine.filter((a) => a.status === "A").length;
      const ot = r2(mine.reduce((s, a) => s + (a.ot_hours ?? 0), 0));
      const pay = r2(mine.reduce((s, a) => s + (a.wage ?? 0), 0));
      return {
        w,
        byDay,
        P,
        H,
        A,
        ot,
        pay,
        paidDays: P + H / 2,
        marked: mine.length,
      };
    })
    .filter((r) => r.marked > 0 || r.w.active);
  const shown = rows.filter((r) => r.marked > 0 || !projectId);

  return (
    <>
      <PageHeader
        title="Monthly attendance register"
        subtitle="Who was present (P), half day (H) or absent (A) on each day. Daily-wage pay follows the days; salaried staff get their fixed monthly salary for any month they worked."
        actions={<PrintButton label="Print" />}
      />
      <AutoRefresh />
      <LabourTabs active="register" />
      <FilterBar reset="/labour/register">
        <Field label="Month" name="month" type="month" defaultValue={month} />
        <SelectField
          label="Site"
          name="project"
          placeholder="All sites"
          defaultValue={projectId || ""}
          options={projects.map((p) => ({
            value: p.id,
            label: `${p.code} · ${p.name}`,
          }))}
        />
      </FilterBar>
      <Card pad={false}>
        {shown.length === 0 ? (
          <Empty>No workers or attendance for this month.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-slate-50">Worker</th>
                  {dayNums.map((d) => (
                    <th
                      key={d}
                      className={`px-1 text-center ${dow(d) === 0 ? "text-red-500" : ""}`}
                    >
                      {d}
                    </th>
                  ))}
                  <th className="num">P</th>
                  <th className="num">H</th>
                  <th className="num">A</th>
                  <th className="num">Paid days</th>
                  <th className="num">OT hrs</th>
                  <th className="num">Pay</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ w, byDay, P, H, A, ot, pay, paidDays }) => (
                  <tr key={w.id}>
                    <td className="sticky left-0 whitespace-nowrap bg-white font-medium">
                      {w.name}
                      <div className="text-[10px] font-normal text-slate-400">
                        {w.pay_type === "SALARY" ? (
                          <Badge tone="blue">
                            Salary {amt(w.monthly_salary)}
                          </Badge>
                        ) : (
                          `${amt(w.daily_wage)}/day`
                        )}
                        {!w.active && " · inactive"}
                      </div>
                    </td>
                    {dayNums.map((d) => {
                      const a = byDay.get(d);
                      return (
                        <td
                          key={d}
                          className={`px-0.5 py-1 text-center font-semibold ${dow(d) === 0 ? "bg-red-50/50" : ""}`}
                        >
                          {a ? (
                            <span
                              className={`inline-block w-5 rounded ${CELL[a.status] ?? ""}`}
                              title={
                                a.ot_hours ? `OT ${a.ot_hours}h` : undefined
                              }
                            >
                              {a.status}
                            </span>
                          ) : (
                            <span className="text-slate-200">·</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="num">{P}</td>
                    <td className="num">{H}</td>
                    <td className="num">{A}</td>
                    <td className="num font-medium">{paidDays}</td>
                    <td className="num">{ot || "—"}</td>
                    <td className="num font-semibold">{amt(pay)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="sticky left-0 bg-slate-50">Total</td>
                  <td colSpan={days} />
                  <td className="num">{shown.reduce((s, r) => s + r.P, 0)}</td>
                  <td className="num">{shown.reduce((s, r) => s + r.H, 0)}</td>
                  <td className="num">{shown.reduce((s, r) => s + r.A, 0)}</td>
                  <td className="num">
                    {shown.reduce((s, r) => s + r.paidDays, 0)}
                  </td>
                  <td className="num">
                    {r2(shown.reduce((s, r) => s + r.ot, 0))}
                  </td>
                  <td className="num">
                    {amt(shown.reduce((s, r) => s + r.pay, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">
        Mark attendance on{" "}
        <a href="/labour" className="link">
          Daily attendance
        </a>{" "}
        (one day, or any date range). A dot means not marked. Hover a letter to
        see overtime hours.
      </p>
    </>
  );
}
