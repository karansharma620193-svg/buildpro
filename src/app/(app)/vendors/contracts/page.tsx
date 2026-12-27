import Link from "next/link";
import { ActionForm, DeleteButton } from "@/components/forms";
import { ContractFields } from "@/components/ContractFields";
import {
  Badge,
  Card,
  Empty,
  Field,
  FilterBar,
  PageHeader,
  SelectField,
  StatCard,
  TextAreaField,
} from "@/components/ui";
import {
  addContractPayment,
  deleteContract,
  deleteContractPayment,
  saveContract,
} from "@/lib/actions/contracts";
import { contractTotals } from "@/lib/contracts";
import { find } from "@/lib/db";
import { projectOptions, vendorOptions } from "@/lib/queries";
import { PAYMENT_MODES, amt, fmtDate, inr, today } from "@/lib/utils";

export const metadata = { title: "Rate contracts" };

export default async function ContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ vendor?: string; edit?: string }>;
}) {
  const sp = await searchParams;
  const vendorId = Number(sp.vendor) || null;
  const [vendors, projects, all] = await Promise.all([
    vendorOptions(),
    projectOptions(),
    find<any>("rate_contracts"),
  ]);
  const vmap = new Map(vendors.map((v) => [v.id, v.name]));
  const pmap = new Map(projects.map((p) => [p.id, p.code]));
  const rows = all
    .filter((c) => !vendorId || c.vendor_id === vendorId)
    .sort((a, b) => b.id - a.id)
    .map((c) => ({ ...c, t: contractTotals(c) }));
  const editing = sp.edit
    ? all.find((c) => c.id === Number(sp.edit))
    : undefined;
  const sum = (k: "amount" | "advance" | "paid" | "balance") =>
    rows.reduce((s, r) => s + r.t[k], 0);

  return (
    <>
      <PageHeader
        title="SubContactor/Vendor Discuss Rate"
        subtitle="Agreed rates with vendors and subcontractors: rate per Square Metre, Square Feet, Meter, Inch or Feet, advance and payments."
        actions={
          <Link href="/vendors" className="btn-ghost">
            Vendors & Subcontractors
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Contract value"
          value={inr(sum("amount"))}
          sub={`${rows.length} contracts`}
        />
        <StatCard label="Advance given" value={inr(sum("advance"))} />
        <StatCard label="Paid after advance" value={inr(sum("paid"))} />
        <StatCard
          label="Balance payable"
          value={inr(sum("balance"))}
          tone={sum("balance") > 0 ? "warn" : undefined}
        />
      </div>

      <Card
        title={
          editing
            ? `Edit contract · ${editing.contract_name}`
            : "New rate contract"
        }
        className="mb-6 ring-2 ring-amber-400"
      >
        {vendors.length === 0 ? (
          <Empty>Add a vendor or subcontractor first.</Empty>
        ) : (
          <ActionForm
            key={editing?.id ?? "new"}
            action={saveContract}
            resetOnSuccess={!editing}
            submitLabel={editing ? "Save contract" : "Save contract"}
            footer={
              editing ? (
                <Link href="/vendors/contracts" className="btn-ghost">
                  Cancel
                </Link>
              ) : undefined
            }
          >
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label="Vendor / subcontractor"
                name="vendor_id"
                required
                placeholder="— Select —"
                defaultValue={editing?.vendor_id ?? vendorId ?? ""}
                options={vendors.map((v) => ({ value: v.id, label: v.name }))}
                className="lg:col-span-2"
              />
              <Field
                label="Contract rate name"
                name="contract_name"
                required
                defaultValue={editing?.contract_name}
                placeholder="e.g. Plastering – internal"
                className="lg:col-span-2"
              />
              <SelectField
                label="Site (optional)"
                name="project_id"
                placeholder="—"
                defaultValue={editing?.project_id ?? ""}
                options={projects.map((p) => ({ value: p.id, label: p.code }))}
              />
              <Field
                label="Contract date"
                name="contract_date"
                type="date"
                defaultValue={editing?.contract_date ?? today()}
              />
              <ContractFields key={editing?.id ?? "new"} init={editing} />
              <Field
                label="Advance paid on"
                name="advance_date"
                type="date"
                defaultValue={editing?.advance_date}
              />
              <SelectField
                label="Status"
                name="status"
                options={[
                  { value: "Active", label: "Active" },
                  { value: "Closed", label: "Closed" },
                ]}
                defaultValue={editing?.status ?? "Active"}
              />
              <TextAreaField
                label="Remarks"
                name="remarks"
                rows={2}
                defaultValue={editing?.remarks}
                className="sm:col-span-2"
              />
            </div>
          </ActionForm>
        )}
      </Card>

      <FilterBar reset="/vendors/contracts">
        <SelectField
          label="Vendor"
          name="vendor"
          placeholder="All vendors"
          defaultValue={vendorId ?? ""}
          options={vendors.map((v) => ({ value: v.id, label: v.name }))}
        />
      </FilterBar>
      {rows.length === 0 ? (
        <Card>
          <Empty>No rate contracts yet.</Empty>
        </Card>
      ) : (
        rows.map((c) => (
          <Card
            key={c.id}
            className="mb-4 ring-2 ring-amber-400"
            title={
              <span>
                {c.contract_name}{" "}
                <span className="font-normal text-slate-500">
                  · {vmap.get(c.vendor_id)}
                  {c.project_id ? " · " + pmap.get(c.project_id) : ""}
                </span>{" "}
                {c.status === "Closed" && <Badge>Closed</Badge>}
              </span>
            }
            actions={
              <span className="flex gap-3 text-xs">
                <Link href={`/vendors/contracts?edit=${c.id}`} className="link">
                  Edit
                </Link>
                <DeleteButton
                  action={deleteContract}
                  id={c.id}
                  message="Delete this contract?"
                />
              </span>
            }
          >
            <div className="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <div className="text-xs text-slate-400">Rate</div>
                <b>{amt(c.rate)}</b> / {c.unit}
              </div>
              <div>
                <div className="text-xs text-slate-400">Quantity</div>
                <b>{c.quantity}</b> {c.unit}
              </div>
              <div>
                <div className="text-xs text-slate-400">Contract amount</div>
                <b>{amt(c.t.amount)}</b>
              </div>
              <div>
                <div className="text-xs text-slate-400">
                  Advance ({c.mode_of_payment})
                </div>
                <b>{amt(c.t.advance)}</b>
                {c.advance_date && (
                  <span className="text-xs text-slate-400">
                    {" "}
                    · {fmtDate(c.advance_date)}
                  </span>
                )}
              </div>
              <div>
                <div className="text-xs text-slate-400">Paid since</div>
                <b>{amt(c.t.paid)}</b>
              </div>
              <div>
                <div className="text-xs text-slate-400">Balance</div>
                <b className={c.t.balance > 0.5 ? "text-amber-700" : ""}>
                  {amt(c.t.balance)}
                </b>
              </div>
            </div>
            {(c.payments ?? []).length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {c.payments.map((p: any) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between py-1.5"
                  >
                    <span>
                      {fmtDate(p.pay_date)} · {p.mode}
                      {p.ref ? " · " + p.ref : ""}
                    </span>
                    <span className="flex items-center gap-3">
                      <b>{amt(p.amount)}</b>
                      <ActionForm
                        action={deleteContractPayment}
                        submitLabel="Remove"
                        submitClass="link-danger text-xs"
                      >
                        <input type="hidden" name="contract_id" value={c.id} />
                        <input type="hidden" name="id" value={p.id} />
                      </ActionForm>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {c.status === "Active" && (
              <ActionForm
                action={addContractPayment}
                submitLabel="Add payment"
                resetOnSuccess
                className="mt-3"
              >
                <input type="hidden" name="contract_id" value={c.id} />
                <div className="grid gap-3 sm:grid-cols-4">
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
                    label="Mode"
                    name="mode"
                    options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
                    defaultValue={c.mode_of_payment}
                  />
                  <Field label="Ref." name="ref" />
                </div>
              </ActionForm>
            )}
          </Card>
        ))
      )}
    </>
  );
}
