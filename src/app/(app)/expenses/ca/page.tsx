import Link from "next/link";
import { DeleteButton } from "@/components/forms";
import CaExpenseForm from "@/components/CaExpenseForm";
import {
  Card,
  Empty,
  FilterBar,
  PageHeader,
  SelectField,
  StatCard,
} from "@/components/ui";
import { deleteCaExpense } from "@/lib/actions/deptExpenses";
import { find } from "@/lib/db";
import { deleteDocument } from "@/lib/actions/documents";
import { estimateFor } from "@/lib/deptExp";
import { amt, fmtDate, inr, today } from "@/lib/utils";

export const metadata = { title: "CA expenses" };

export default async function CaExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; edit?: string }>;
}) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const editId = Number(sp.edit) || null;
  const [projects, tenders, all, receiptsAll] = await Promise.all([
    find<any>("projects"),
    find<any>("tenders"),
    find<any>("ca_expenses"),
    find<any>("documents", { ref_type: "ca_expense" }),
  ]);
  const receipts = receiptsAll
    .filter((d) => !projectId || d.project_id === projectId)
    .sort(
      (a, b) =>
        String(b.doc_date ?? "").localeCompare(String(a.doc_date ?? "")) ||
        b.id - a.id,
    );
  const rcptCount = (id: number) =>
    receiptsAll.filter((d) => d.ref_id === id).length;
  const caById = new Map(all.map((e) => [e.id, e]));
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

  return (
    <>
      <PageHeader
        title="CA Expenses"
        subtitle="Chartered accountant services (audit, ITR, ROC, turnover certificate and more), recorded project-wise."
        actions={
          <>
            <Link href="/expenses/departmental" className="btn-ghost">
              Departmental Office Expenses
            </Link>
            <Link href="/expenses/development" className="btn-ghost">
              Development Expenses
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Entries" value={String(all.length)} />
        <StatCard
          label="Total CA expenses"
          value={inr(all.reduce((s, e) => s + e.amount, 0))}
        />
      </div>

      <Card title={editing ? "Edit entry" : "New CA expense"} className="mb-6">
        <CaExpenseForm
          key={editing?.id ?? "new"}
          projects={opts}
          estimates={estimates}
          initial={editing}
          today={today()}
          defaultProject={projectId}
          savedReceipts={editing ? rcptCount(editing.id) : 0}
        />
        {editing && (
          <div className="mt-3">
            <Link href="/expenses/ca" className="btn-ghost">
              Cancel editing
            </Link>
          </div>
        )}
      </Card>

      <FilterBar reset="/expenses/ca">
        <SelectField
          label="Project"
          name="project"
          placeholder="All projects"
          defaultValue={projectId ?? ""}
          options={opts.map((o) => ({ value: o.id, label: o.label }))}
        />
      </FilterBar>

      <Card
        title="Payment receipt history (project-wise)"
        className="mb-6"
        pad={false}
      >
        {receipts.length === 0 ? (
          <Empty>
            No receipts uploaded yet. Add them in the form above (up to 9 per
            entry).
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Project</th>
                  <th>Department</th>
                  <th>CA entry</th>
                  <th>Remarks</th>
                  <th>File</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {receipts.map((d) => (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap">
                      {d.doc_date ? fmtDate(d.doc_date) : "—"}
                    </td>
                    <td>
                      {pmap.get(d.project_id)?.code ?? "—"}
                      <div className="text-xs text-slate-500">
                        {pmap.get(d.project_id)?.name}
                      </div>
                    </td>
                    <td className="font-medium">{d.department ?? "—"}</td>
                    <td className="text-xs text-slate-500">
                      {caById.get(d.ref_id)
                        ? `${fmtDate(caById.get(d.ref_id).exp_date)} · ${caById.get(d.ref_id).ca_name}`
                        : "—"}
                    </td>
                    <td className="text-xs text-slate-500">
                      {d.remarks ?? ""}
                    </td>
                    <td>
                      <a
                        href={`/api/files/${d.id}`}
                        target="_blank"
                        className="link text-xs"
                      >
                        {d.original_name}
                      </a>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {caById.get(d.ref_id) && (
                        <Link
                          href={`/expenses/ca?edit=${d.ref_id}`}
                          className="link mr-3 text-xs"
                        >
                          Entry
                        </Link>
                      )}
                      <DeleteButton
                        action={deleteDocument}
                        id={d.id}
                        message="Delete this receipt?"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Records" pad={false}>
        {rows.length === 0 ? (
          <Empty>No CA expenses recorded yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Project</th>
                  <th>CA / firm</th>
                  <th>Services</th>
                  <th className="num">% of estimate</th>
                  <th className="num">Total</th>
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
                    <td className="font-medium">{e.ca_name}</td>
                    <td className="text-xs">
                      {(
                        e.rows ?? [
                          {
                            key: "old",
                            label: e.work ?? "CA expense",
                            amount: e.amount,
                            remark: e.particulars,
                          },
                        ]
                      ).map((r: any) => (
                        <div key={r.key}>
                          <b>{r.label}</b>: {amt(r.amount)}
                          {r.remark ? (
                            <span className="text-slate-400">
                              {" "}
                              · {r.remark}
                            </span>
                          ) : null}
                        </div>
                      ))}
                      {e.remarks && (
                        <div className="mt-1 text-slate-400">{e.remarks}</div>
                      )}
                      {rcptCount(e.id) > 0 && (
                        <div className="mt-1 text-blue-600">
                          {rcptCount(e.id)} receipt(s) attached
                        </div>
                      )}
                    </td>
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
                        href={`/expenses/ca?edit=${e.id}`}
                        className="link mr-3 text-xs"
                      >
                        Edit
                      </Link>
                      <DeleteButton action={deleteCaExpense} id={e.id} />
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
