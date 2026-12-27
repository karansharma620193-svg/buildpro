import Link from "next/link";
import { Download } from "lucide-react";
import { ActionForm, DeleteButton } from "@/components/forms";
import { EquipmentFields } from "@/components/EquipmentFields";
import {
  Badge,
  Card,
  Empty,
  Field,
  FilterBar,
  PageHeader,
  SelectField,
  StatCard,
} from "@/components/ui";
import {
  deleteEquipment,
  saveEquipment,
  stopEquipment,
} from "@/lib/actions/equipment";
import { find } from "@/lib/db";
import { projectOptions, vendorOptions } from "@/lib/queries";
import {
  amt,
  calcEquipment,
  fmtDate,
  fmtDateTime,
  fmtHours,
  inr,
  nowLocal,
} from "@/lib/utils";

export const metadata = { title: "Equipment hire (JCB, Poclain, Dozer)" };

export default async function EquipmentPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; edit?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const [projects, vendors] = await Promise.all([
    projectOptions(),
    vendorOptions(),
  ]);
  const pmap = new Map(projects.map((p) => [p.id, p.code]));
  const vmap = new Map(vendors.map((v) => [v.id, v.name]));
  const now = nowLocal();
  const rows = (
    await find<any>(
      "equipment_logs",
      projectId ? { project_id: projectId } : {},
    )
  )
    .sort((a, b) => b.start_at.localeCompare(a.start_at) || b.id - a.id)
    .map((e) => {
      // A running machine shows the bill accrued so far.
      const c = e.end_at
        ? {
            hours: 0,
            qty: e.qty,
            amount: e.amount,
            gst: e.gst_amount,
            total: e.total,
          }
        : calcEquipment(
            e.start_at,
            now,
            e.rate_basis,
            e.rate,
            e.idle_hours ?? 0,
            e.gst_rate ?? 0,
          );
      const hours = e.end_at
        ? Math.max(
            0,
            (Date.parse(e.end_at + ":00Z") - Date.parse(e.start_at + ":00Z")) /
              3600000 -
              (e.idle_hours ?? 0),
          )
        : c.hours;
      return {
        ...e,
        site: pmap.get(e.project_id),
        vendor: e.vendor_id ? vmap.get(e.vendor_id) : null,
        c,
        hours,
      };
    });
  const editing = sp.edit
    ? rows.find((r) => r.id === Number(sp.edit))
    : undefined;
  const totalAmt = rows.reduce((s, r) => s + r.c.amount, 0);
  const totalAll = rows.reduce((s, r) => s + r.c.total, 0);
  const running = rows.filter((r) => !r.end_at).length;
  const bySite = new Map<string, number>();
  for (const r of rows)
    bySite.set(r.site ?? "—", (bySite.get(r.site ?? "—") ?? 0) + r.c.total);

  // One table for each machine / vehicle name, ignoring capitals and extra spaces.
  const groups = new Map<string, { name: string; list: typeof rows }>();
  // With a hire type selected above, show only its records.
  const typeOf = (r: (typeof rows)[number]) => {
    const category = r.category ?? (r.equipment === "JCB" ? "JCB" : "MACHINE");
    const name = String(r.equipment ?? "")
      .trim()
      .toUpperCase();
    return category === "MACHINE" && (name === "POCLAIN" || name === "DOZER")
      ? name
      : category;
  };
  const shown = sp.type ? rows.filter((r) => typeOf(r) === sp.type) : rows;
  for (const r of shown) {
    const name = String(r.equipment || "Other").trim();
    const g = groups.get(name.toLowerCase()) ?? { name, list: [] };
    g.list.push(r);
    groups.set(name.toLowerCase(), g);
  }

  return (
    <>
      <PageHeader
        title="Equipment hire — JCB, Poclain, Dozer & machines"
        subtitle="Log start and end time per site; the bill is calculated automatically and counted in site expenses."
        actions={
          <Link href="/expenses" className="btn-ghost">
            Back to expenses
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Hire cost (ex-GST)"
          value={inr(totalAmt)}
          sub={`${rows.length} entries`}
        />
        <StatCard label="Total with GST" value={inr(totalAll)} />
        <StatCard
          label="Running now"
          value={String(running)}
          tone={running ? "warn" : undefined}
        />
        {[...bySite].sort((a, b) => b[1] - a[1])[0] && (
          <StatCard
            label="Top site"
            value={[...bySite].sort((a, b) => b[1] - a[1])[0][0]}
            sub={inr([...bySite].sort((a, b) => b[1] - a[1])[0][1])}
          />
        )}
      </div>

      <Card
        title={
          editing
            ? "Edit hire entry"
            : "Log JCB / Poclain / Dozer / machine / hired vehicle"
        }
        className="mb-6 border-2 border-amber-400 ring-2 ring-amber-400 [&_.input]:py-3 [&_.input]:text-lg [&_.label]:text-base [&_.label]:font-semibold"
      >
        <ActionForm
          key={editing?.id ?? "new"}
          action={saveEquipment}
          resetOnSuccess={!editing}
          submitLabel={editing ? "Save entry" : "Save hire entry"}
          footer={
            editing ? (
              <Link href="/expenses/equipment" className="btn-ghost">
                Cancel
              </Link>
            ) : undefined
          }
        >
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SelectField
              label="Site"
              name="project_id"
              required
              placeholder="— Select —"
              defaultValue={editing?.project_id ?? projectId ?? ""}
              options={projects.map((p) => ({
                value: p.id,
                label: `${p.code} · ${p.name}`,
              }))}
            />
            <SelectField
              label="Owner / vendor"
              name="vendor_id"
              placeholder="— Optional —"
              defaultValue={editing?.vendor_id ?? ""}
              options={vendors.map((v) => ({ value: v.id, label: v.name }))}
            />
            <Field
              label="Registration no."
              name="reg_no"
              defaultValue={editing?.reg_no}
            />
            <Field
              label="Operator"
              name="operator"
              defaultValue={editing?.operator}
            />
            <EquipmentFields init={editing} nowStr={now} type={sp.type} />
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
              <input
                type="checkbox"
                name="itc_eligible"
                defaultChecked={!!editing?.itc_eligible}
                className="h-4 w-4 rounded border-slate-300"
              />{" "}
              GST input credit eligible
            </label>
            <Field
              label="Notes"
              name="notes"
              defaultValue={editing?.notes}
              className="sm:col-span-2"
            />
          </div>
        </ActionForm>
      </Card>

      <FilterBar reset="/expenses/equipment">
        <SelectField
          label="Site"
          name="project"
          placeholder="All sites"
          defaultValue={projectId ?? ""}
          options={projects.map((p) => ({ value: p.id, label: p.code }))}
        />
      </FilterBar>
      {sp.type && (
        <p className="mb-3">
          <Link
            href={
              projectId
                ? `/expenses/equipment?project=${projectId}`
                : "/expenses/equipment"
            }
            className="link"
          >
            Show all records
          </Link>
        </p>
      )}
      {shown.length === 0 ? (
        <Card>
          <Empty>No records for this selection yet.</Empty>
        </Card>
      ) : (
        [...groups].map(([key, g]) => (
          <Card
            key={key}
            title={`${g.name} · ${g.list.length} ${g.list.length === 1 ? "entry" : "entries"} · ${inr(g.list.reduce((s, r) => s + r.c.total, 0))}`}
            className="mb-6"
            pad={false}
          >
            <div className="overflow-x-auto">
              <table className="tbl text-base">
                <thead>
                  <tr>
                    <th>Machine / vehicle</th>
                    <th>Site</th>
                    <th>Date / start</th>
                    <th>End / HR</th>
                    <th className="num">Worked</th>
                    <th className="num">Rate</th>
                    <th className="num">Amount</th>
                    <th className="num">GST</th>
                    <th className="num">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {g.list.map((e) => (
                    <tr key={e.id}>
                      <td className="font-medium">
                        {e.equipment}
                        <div className="text-xs text-slate-400">
                          {[
                            e.category === "TRANSPORT"
                              ? "Hired vehicle"
                              : e.category === "MACHINE"
                                ? "Machine"
                                : null,
                            e.reg_no,
                            e.vendor,
                            e.operator,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </td>
                      <td>{e.site}</td>
                      <td className="whitespace-nowrap">
                        {e.work_date
                          ? fmtDate(e.work_date)
                          : fmtDateTime(e.start_at)}
                      </td>
                      <td className="whitespace-nowrap">
                        {e.work_date ? (
                          e.entry === "HR" ? (
                            `${e.hours_entered} HR`
                          ) : (
                            `${e.trips} trips`
                          )
                        ) : e.end_at ? (
                          fmtDateTime(e.end_at)
                        ) : (
                          <Badge tone="amber">Running</Badge>
                        )}
                      </td>
                      <td className="num">
                        {e.rate_basis === "HOUR"
                          ? fmtHours(e.hours)
                          : e.rate_basis === "TRIP"
                            ? `${e.c.qty} trip${e.c.qty === 1 ? "" : "s"}`
                            : `${e.c.qty} d`}
                      </td>
                      <td className="num">
                        {amt(e.rate)}/
                        {e.rate_basis === "HOUR"
                          ? "hr"
                          : e.rate_basis === "TRIP"
                            ? "trip"
                            : "day"}
                      </td>
                      <td className="num">{amt(e.c.amount)}</td>
                      <td className="num">{amt(e.c.gst)}</td>
                      <td className="num font-semibold">{amt(e.c.total)}</td>
                      <td className="whitespace-nowrap text-right">
                        {!e.end_at && (
                          <DeleteButton
                            action={stopEquipment}
                            id={e.id}
                            label="Stop"
                            message="Stop this machine now and calculate the bill?"
                            className="mr-3 text-xs font-semibold"
                          />
                        )}
                        {e.end_at && (
                          <a
                            href={`/api/pdf/equipment/${e.id}`}
                            className="link mr-3 text-xs"
                          >
                            <Download className="mr-1 inline h-3 w-3" />
                            Bill
                          </a>
                        )}
                        <Link
                          href={`/expenses/equipment?edit=${e.id}`}
                          className="link mr-3 text-xs"
                        >
                          Edit
                        </Link>
                        <DeleteButton
                          action={deleteEquipment}
                          id={e.id}
                          message="Delete this entry?"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}
    </>
  );
}
