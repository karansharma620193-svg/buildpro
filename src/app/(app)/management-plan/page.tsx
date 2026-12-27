import Link from "next/link";
import { ActionForm, DeleteButton } from "@/components/forms";
import PaymentParts from "@/components/PaymentParts";
import {
  Badge,
  Card,
  Empty,
  Field,
  PageHeader,
  SelectField,
  StatCard,
} from "@/components/ui";
import {
  addMaintenanceCost,
  deleteMaintenanceCost,
  saveMaintenanceBudget,
  setSiteStatus,
} from "@/lib/actions/maintenance";
import { find } from "@/lib/db";
import { PAYMENT_MODES, amt, fmtDate, inr, today } from "@/lib/utils";

export const metadata = { title: "Management Plan" };

/** Sites whose status is Maintenance appear here automatically, with their maintenance budget and cost log. */
export default async function ManagementPlanPage() {
  const [projects, costs, clients] = await Promise.all([
    find<any>("projects"),
    find<any>("maintenance_costs"),
    find<any>("clients"),
  ]);
  const sites = projects
    .filter((p) => p.status === "Maintenance")
    .sort((a, b) => a.code.localeCompare(b.code));
  const cname = (id: number | null) =>
    clients.find((c) => c.id === id)?.name ?? null;
  const spent = (pid: number) =>
    costs.filter((c) => c.project_id === pid).reduce((s, c) => s + c.amount, 0);
  const budget = sites.reduce((s, p) => s + (p.maintenance_budget ?? 0), 0);
  const total = sites.reduce((s, p) => s + spent(p.id), 0);

  return (
    <>
      <PageHeader
        title="Management Plan"
        subtitle="Sites under maintenance: maintenance cost budget, actual cost and work log."
        actions={
          <Link href="/projects?status=Maintenance" className="btn-ghost">
            All maintenance sites
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Sites under maintenance"
          value={String(sites.length)}
        />
        <StatCard label="Maintenance budget" value={inr(budget)} />
        <StatCard label="Spent so far" value={inr(total)} />
        <StatCard
          label="Balance"
          value={inr(budget - total)}
          tone={budget - total < 0 ? "bad" : undefined}
        />
      </div>
      {sites.length === 0 ? (
        <Card>
          <Empty>
            No site is under maintenance. Set a project's status to{" "}
            <b>Maintenance</b> (Projects → Edit) and it will appear here.
          </Empty>
        </Card>
      ) : (
        sites.map((p) => {
          const list = costs
            .filter((c) => c.project_id === p.id)
            .sort(
              (a, b) => b.cost_date.localeCompare(a.cost_date) || b.id - a.id,
            );
          const used = spent(p.id);
          const left = (p.maintenance_budget ?? 0) - used;
          return (
            <Card
              key={p.id}
              className="mb-6"
              title={
                <span>
                  {p.code} · {p.name} <Badge tone="amber">Maintenance</Badge>
                </span>
              }
              actions={
                <span className="flex items-center gap-3 text-xs">
                  <Link href={`/projects/${p.id}/edit`} className="link">
                    Edit site
                  </Link>
                  {["Active", "Completed"].map((s) => (
                    <ActionForm
                      key={s}
                      action={setSiteStatus}
                      submitLabel={`Mark ${s}`}
                      submitClass="btn-ghost"
                    >
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="status" value={s} />
                    </ActionForm>
                  ))}
                </span>
              }
            >
              <div className="mb-4 grid gap-3 text-sm sm:grid-cols-5">
                <div>
                  <div className="text-xs text-slate-400">Client</div>
                  <b>{cname(p.client_id) ?? "—"}</b>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Location</div>
                  <b>{p.location ?? "—"}</b>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Maintenance from</div>
                  <b>
                    {p.maintenance_since ? fmtDate(p.maintenance_since) : "—"}
                  </b>
                </div>
                <div>
                  <div className="text-xs text-slate-400">
                    Maintenance cost (budget)
                  </div>
                  <b>{amt(p.maintenance_budget ?? 0)}</b>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Spent / balance</div>
                  <b>{amt(used)}</b> /{" "}
                  <b className={left < 0 ? "text-red-600" : ""}>{amt(left)}</b>
                </div>
              </div>
              {p.maintenance_note && (
                <p className="mb-3 text-sm text-slate-600">
                  {p.maintenance_note}
                </p>
              )}
              {(p.agency_name || p.agency_address) && (
                <p className="mb-3 text-sm text-slate-600">
                  <b>Agency:</b> {p.agency_name}
                  {p.agency_address ? ` — ${p.agency_address}` : ""}
                </p>
              )}
              <PaymentParts
                raw={p.payment_parts}
                title="Payment parts"
                className="mb-4"
              />
              <ActionForm
                action={saveMaintenanceBudget}
                submitLabel="Update budget"
                submitClass="btn-ghost"
                className="mb-4"
              >
                <input type="hidden" name="id" value={p.id} />
                <div className="grid gap-3 sm:grid-cols-4">
                  <Field
                    label="Maintenance cost (₹)"
                    name="maintenance_budget"
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={p.maintenance_budget ?? 0}
                  />
                  <Field
                    label="Scope / note"
                    name="maintenance_note"
                    defaultValue={p.maintenance_note}
                    className="sm:col-span-3"
                  />
                </div>
              </ActionForm>
              {list.length === 0 ? (
                <p className="mb-4 text-sm text-slate-500">
                  No maintenance cost entered yet.
                </p>
              ) : (
                <div className="mb-4 overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Work</th>
                        <th>Vendor / person</th>
                        <th>Mode</th>
                        <th>Remarks</th>
                        <th className="num">Cost</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((c) => (
                        <tr key={c.id}>
                          <td className="whitespace-nowrap">
                            {fmtDate(c.cost_date)}
                          </td>
                          <td className="font-medium">{c.description}</td>
                          <td>{c.vendor ?? "—"}</td>
                          <td>{c.mode}</td>
                          <td className="text-slate-500">{c.remarks ?? ""}</td>
                          <td className="num font-semibold">{amt(c.amount)}</td>
                          <td className="text-right">
                            <DeleteButton
                              action={deleteMaintenanceCost}
                              id={c.id}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5}>Total maintenance cost</td>
                        <td className="num">{amt(used)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              <ActionForm
                action={addMaintenanceCost}
                submitLabel="Add maintenance cost"
                resetOnSuccess
              >
                <input type="hidden" name="project_id" value={p.id} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <Field
                    label="Date"
                    name="cost_date"
                    type="date"
                    required
                    defaultValue={today()}
                  />
                  <Field
                    label="Work done"
                    name="description"
                    required
                    className="lg:col-span-2"
                  />
                  <Field label="Vendor / person" name="vendor" />
                  <Field
                    label="Cost (₹)"
                    name="amount"
                    type="number"
                    min={0}
                    step="any"
                    required
                  />
                  <SelectField
                    label="Mode"
                    name="mode"
                    options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
                    defaultValue="Cash"
                  />
                  <Field
                    label="Remarks"
                    name="remarks"
                    className="lg:col-span-6"
                  />
                </div>
              </ActionForm>
            </Card>
          );
        })
      )}
    </>
  );
}
