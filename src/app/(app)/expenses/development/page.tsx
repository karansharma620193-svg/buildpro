import Link from "next/link";
import { DeleteButton } from "@/components/forms";
import DevExpenseForm from "@/components/DevExpenseForm";
import {
  Card,
  Empty,
  FilterBar,
  PageHeader,
  SelectField,
  StatCard,
} from "@/components/ui";
import { deleteDevExpense } from "@/lib/actions/deptExpenses";
import { find } from "@/lib/db";
import { estimateFor } from "@/lib/deptExp";
import { amt, fmtDate, inr, today } from "@/lib/utils";

export const metadata = { title: "Development expenses" };

export default async function DevelopmentExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; edit?: string }>;
}) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const editId = Number(sp.edit) || null;
  const [projects, tenders, all] = await Promise.all([
    find<any>("projects"),
    find<any>("tenders"),
    find<any>("dev_expenses"),
  ]);
  const pmap = new Map(projects.map((p) => [p.id, p]));
  const opts = projects.map((p) => ({
    id: p.id,
    label: `${p.code} · ${p.name}`,
  }));
  const estimates = Object.fromEntries(
    projects.map((p) => [p.id, estimateFor(p, tenders)]),
  );
  const rows = all
    .filter((e) => !projectId || e.project_id === projectId)
    .sort((a, b) => b.exp_date.localeCompare(a.exp_date) || b.id - a.id);
  const editing = editId ? all.find((e) => e.id === editId) : undefined;
  const byProject = projects
    .map((p) => {
      const mine = all.filter((e) => e.project_id === p.id);
      return {
        p,
        n: mine.length,
        total: mine.reduce((s, e) => s + e.amount, 0),
      };
    })
    .filter((x) => x.n > 0);

  return (
    <>
      <PageHeader
        title="Development Expenses"
        subtitle="Site development and preparatory costs, recorded project-wise."
        actions={
          <>
            <Link href="/expenses/departmental" className="btn-ghost">
              Departmental Office Expenses
            </Link>
            <Link href="/expenses/ca" className="btn-ghost">
              CA Expenses
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Entries" value={String(all.length)} />
        <StatCard
          label="Total development expenses"
          value={inr(all.reduce((s, e) => s + e.amount, 0))}
        />
      </div>

      <Card
        title={editing ? "Edit entry" : "New development expense"}
        className="mb-6"
      >
        <DevExpenseForm
          key={editing?.id ?? "new"}
          projects={opts}
          estimates={estimates}
          initial={editing}
          today={today()}
          defaultProject={projectId}
        />
        {editing && (
          <div className="mt-3">
            <Link href="/expenses/development" className="btn-ghost">
              Cancel editing
            </Link>
          </div>
        )}
      </Card>

      {byProject.length > 0 && (
        <Card title="Project-wise total" className="mb-6" pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Project</th>
                  <th className="num">Entries</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {byProject.map((x) => (
                  <tr key={x.p.id}>
                    <td>
                      <Link
                        href={`/expenses/development?project=${x.p.id}`}
                        className="link font-medium"
                      >
                        {x.p.code}
                      </Link>{" "}
                      <span className="text-slate-500">{x.p.name}</span>
                    </td>
                    <td className="num">{x.n}</td>
                    <td className="num font-semibold">{amt(x.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <FilterBar reset="/expenses/development">
        <SelectField
          label="Project"
          name="project"
          placeholder="All projects"
          defaultValue={projectId ?? ""}
          options={opts.map((o) => ({ value: o.id, label: o.label }))}
        />
      </FilterBar>

      <Card title="Records" pad={false}>
        {rows.length === 0 ? (
          <Empty>No development expenses recorded yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Project</th>
                  <th>Head</th>
                  <th>Paid to</th>
                  <th className="num">% of estimate</th>
                  <th className="num">Amount</th>
                  <th>Mode / ref.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{fmtDate(e.exp_date)}</td>
                    <td>
                      {pmap.get(e.project_id)?.code ?? "—"}
                      <div className="text-xs text-slate-500">
                        {pmap.get(e.project_id)?.name}
                      </div>
                    </td>
                    <td className="font-medium">
                      {e.head}
                      {e.particulars && (
                        <div className="text-xs font-normal text-slate-500">
                          {e.particulars}
                        </div>
                      )}
                      {e.remarks && (
                        <div className="text-xs font-normal text-slate-400">
                          {e.remarks}
                        </div>
                      )}
                    </td>
                    <td>{e.paid_to ?? "—"}</td>
                    <td className="num">
                      {e.estimate_cost > 0 ? `${e.pct}%` : "—"}
                    </td>
                    <td className="num font-semibold">{amt(e.amount)}</td>
                    <td className="text-slate-500">
                      {e.paid_mode}
                      {e.ref ? ` · ${e.ref}` : ""}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <Link
                        href={`/expenses/development?edit=${e.id}`}
                        className="link mr-3 text-xs"
                      >
                        Edit
                      </Link>
                      <DeleteButton action={deleteDevExpense} id={e.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total shown</td>
                  <td className="num">
                    {amt(rows.reduce((s, e) => s + e.amount, 0))}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
