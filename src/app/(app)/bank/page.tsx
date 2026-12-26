import Link from "next/link";
import { Download } from "lucide-react";
import { ActionForm, DeleteButton } from "@/components/forms";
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
  deleteBankAccount,
  deleteBankTransaction,
  saveBankAccount,
  saveBankTransaction,
} from "@/lib/actions/bank";
import { BANK_CATEGORIES, balanceOf } from "@/lib/bank";
import { find } from "@/lib/db";
import { projectOptions } from "@/lib/queries";
import { PAYMENT_MODES, amt, fmtDate, inr, r2, today } from "@/lib/utils";

export const metadata = { title: "Bank Transactions" };

export default async function BankPage({
  searchParams,
}: {
  searchParams: Promise<{
    account?: string;
    project?: string;
    type?: string;
    from?: string;
    to?: string;
    editAcc?: string;
  }>;
}) {
  const sp = await searchParams;
  const accountId = Number(sp.account) || null;
  const projectId = Number(sp.project) || null;
  const [accounts, txns, projects, fullProjects, clients] = await Promise.all([
    find<any>("bank_accounts"),
    find<any>("bank_transactions"),
    projectOptions(),
    find<any>("projects"),
    find<any>("clients"),
  ]);
  accounts.sort((a, b) => a.name.localeCompare(b.name));
  const pmap = new Map(projects.map((p) => [p.id, `${p.code} · ${p.name}`]));
  const selProject = projectId
    ? fullProjects.find((p) => p.id === projectId)
    : undefined;
  const selClient = selProject
    ? (clients.find((c) => c.id === selProject.client_id)?.name ??
      selProject.client_name ??
      null)
    : null;
  const amap = new Map(accounts.map((a) => [a.id, a.name]));
  const editingAcc = sp.editAcc
    ? accounts.find((a) => a.id === Number(sp.editAcc))
    : undefined;
  const ok = (d: string) =>
    (!sp.from || d >= sp.from) && (!sp.to || d <= sp.to);

  // Running balance per account over the whole history, then filter what is shown.
  const withBal: any[] = [];
  for (const a of accounts) {
    let run = a.opening_balance ?? 0;
    for (const t of txns
      .filter((x) => x.account_id === a.id)
      .sort((x, y) => x.txn_date.localeCompare(y.txn_date) || x.id - y.id)) {
      run = r2(run + (t.type === "Credit" ? t.amount : -t.amount));
      withBal.push({ ...t, running: run });
    }
  }
  const rows = withBal
    .filter(
      (t) =>
        (!accountId || t.account_id === accountId) &&
        (!projectId || t.project_id === projectId) &&
        (!sp.type || t.type === sp.type) &&
        ok(t.txn_date),
    )
    .sort((x, y) => y.txn_date.localeCompare(x.txn_date) || y.id - x.id)
    .slice(0, 300);
  // Money in / out per project (all dates, transfers between own accounts are not counted).
  const byProject = projects
    .map((p) => {
      const mine = txns.filter((t) => t.project_id === p.id && !t.transfer_ref);
      const cr = r2(
        mine
          .filter((t) => t.type === "Credit")
          .reduce((s, t) => s + t.amount, 0),
      );
      const dr = r2(
        mine
          .filter((t) => t.type === "Debit")
          .reduce((s, t) => s + t.amount, 0),
      );
      return { ...p, cr, dr, net: r2(cr - dr), n: mine.length };
    })
    .filter((p) => p.n > 0);
  const noProject = txns.filter((t) => !t.project_id && !t.transfer_ref);
  const totalBal = accounts.reduce((s, a) => s + balanceOf(a, txns), 0);
  const credit = rows
    .filter((t) => t.type === "Credit")
    .reduce((s, t) => s + t.amount, 0);
  const debit = rows
    .filter((t) => t.type === "Debit")
    .reduce((s, t) => s + t.amount, 0);

  return (
    <>
      <PageHeader
        title="Bank Account Transactions"
        subtitle="All bank accounts, money in and out, transfers between accounts and running balances."
        actions={
          <a href="/api/export/bank" className="btn-ghost">
            <Download className="h-4 w-4" /> CSV
          </a>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total balance"
          value={inr(totalBal)}
          sub={`${accounts.length} account${accounts.length === 1 ? "" : "s"}`}
          tone={totalBal < 0 ? "bad" : undefined}
        />
        <StatCard label="Money in (shown)" value={inr(credit)} tone="good" />
        <StatCard label="Money out (shown)" value={inr(debit)} />
        <StatCard
          label="Net (shown)"
          value={inr(credit - debit)}
          tone={credit - debit < 0 ? "bad" : undefined}
        />
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => {
          const b = balanceOf(a, txns);
          return (
            <Link
              key={a.id}
              href={`/bank?account=${a.id}`}
              className={`card block p-4 transition hover:border-amber-300 ${accountId === a.id ? "border-amber-400" : ""}`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold">{a.name}</div>
                  <div className="text-xs text-slate-500">
                    {[
                      a.bank_name,
                      a.account_no && "•••• " + String(a.account_no).slice(-4),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                {!a.active && <Badge>Closed</Badge>}
              </div>
              <div
                className={`mt-3 text-xl font-bold tabular-nums ${b < 0 ? "text-red-600" : ""}`}
              >
                {inr(b)}
              </div>
              <div className="mt-1 flex gap-3 text-xs">
                <span className="text-slate-400">
                  Opening {inr(a.opening_balance ?? 0)}
                </span>
              </div>
            </Link>
          );
        })}
        {accounts.length === 0 && (
          <Card>
            <Empty>No bank accounts yet. Add one below.</Empty>
          </Card>
        )}
      </div>

      {selProject && (
        <Card
          title={`Project statement · ${selProject.code} — ${selProject.name}`}
          className="mb-6"
          actions={
            <Link href="/bank" className="btn-ghost">
              Clear project
            </Link>
          }
        >
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs text-slate-500">Client</div>
              <div className="font-medium">{selClient ?? "—"}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Site / location</div>
              <div className="font-medium">
                {selProject.location ?? selProject.site_address ?? "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Status</div>
              <div className="font-medium">{selProject.status}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                Project balance (shown entries)
              </div>
              <div
                className={`font-bold ${credit - debit < 0 ? "text-red-600" : "text-emerald-700"}`}
              >
                {inr(credit - debit)}
              </div>
              <div className="text-xs text-slate-400">
                In {inr(credit)} − Out {inr(debit)}
              </div>
            </div>
          </div>
        </Card>
      )}

      {byProject.length > 0 && !selProject && (
        <Card title="Project-wise money in / out" className="mb-6" pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th className="num">Entries</th>
                  <th className="num">Credit (in)</th>
                  <th className="num">Debit (out)</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {byProject.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        href={`/bank?project=${p.id}`}
                        className="link font-medium"
                      >
                        {p.code}
                      </Link>{" "}
                      <span className="text-slate-500">{p.name}</span>
                    </td>
                    <td>{p.status}</td>
                    <td className="num">{p.n}</td>
                    <td className="num text-emerald-700">{amt(p.cr)}</td>
                    <td className="num text-red-600">{amt(p.dr)}</td>
                    <td
                      className={`num font-semibold ${p.net < 0 ? "text-red-600" : ""}`}
                    >
                      {amt(p.net)}
                    </td>
                  </tr>
                ))}
                {noProject.length > 0 && (
                  <tr className="text-slate-500">
                    <td>Not linked to a project</td>
                    <td />
                    <td className="num">{noProject.length}</td>
                    <td className="num">
                      {amt(
                        noProject
                          .filter((t) => t.type === "Credit")
                          .reduce((s, t) => s + t.amount, 0),
                      )}
                    </td>
                    <td className="num">
                      {amt(
                        noProject
                          .filter((t) => t.type === "Debit")
                          .reduce((s, t) => s + t.amount, 0),
                      )}
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {accounts.length > 0 && (
        <Card title="Manual balance entry (project-wise)" className="mb-6">
          <p className="mb-3 text-xs text-slate-500">
            Add money received for a project, or correct a project balance by
            hand. It is saved as a bank entry with the category "Opening /
            manual balance", so it counts in the account balance too.
          </p>
          <ActionForm
            action={saveBankTransaction}
            submitLabel="Save balance entry"
            resetOnSuccess
          >
            <input
              type="hidden"
              name="category"
              value="Opening / manual balance"
            />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Field
                label="Date"
                name="txn_date"
                type="date"
                required
                defaultValue={today()}
              />
              <SelectField
                label="Project"
                name="project_id"
                required
                defaultValue={projectId ?? ""}
                placeholder="— Select —"
                options={projects.map((p) => ({
                  value: p.id,
                  label: `${p.code} · ${p.name}`,
                }))}
                className="lg:col-span-2"
              />
              <SelectField
                label="Bank account"
                name="account_id"
                required
                defaultValue={accountId ?? ""}
                placeholder="— Select —"
                options={accounts
                  .filter((a) => a.active)
                  .map((a) => ({ value: a.id, label: a.name }))}
                className="lg:col-span-2"
              />
              <SelectField
                label="Entry"
                name="type"
                required
                options={[
                  { value: "Credit", label: "Add balance (credit)" },
                  { value: "Debit", label: "Reduce balance (debit)" },
                ]}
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
                defaultValue="NEFT/RTGS"
              />
              <Field
                label="Received from / paid to"
                name="party"
                className="lg:col-span-2"
              />
              <Field label="Cheque / UTR / ref." name="ref" />
              <Field label="Remarks" name="remarks" className="lg:col-span-6" />
            </div>
          </ActionForm>
        </Card>
      )}

      {accounts.length > 0 && (
        <Card title="Add transaction" className="mb-6">
          <ActionForm
            action={saveBankTransaction}
            submitLabel="Save transaction"
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Field
                label="Date"
                name="txn_date"
                type="date"
                required
                defaultValue={today()}
              />
              <SelectField
                label="Account"
                name="account_id"
                required
                defaultValue={accountId ?? ""}
                placeholder="— Select —"
                options={accounts
                  .filter((a) => a.active)
                  .map((a) => ({ value: a.id, label: a.name }))}
                className="lg:col-span-2"
              />
              <SelectField
                label="Type"
                name="type"
                required
                options={[
                  { value: "Credit", label: "Credit (money in)" },
                  { value: "Debit", label: "Debit (money out)" },
                  { value: "Transfer", label: "Transfer to another account" },
                ]}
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
                defaultValue="NEFT/RTGS"
              />
              <SelectField
                label="Transfer to (only for Transfer)"
                name="to_account_id"
                placeholder="—"
                options={accounts
                  .filter((a) => a.active)
                  .map((a) => ({ value: a.id, label: a.name }))}
                className="lg:col-span-2"
              />
              <Field
                label="Party / name"
                name="party"
                className="lg:col-span-2"
              />
              <SelectField
                label="Category"
                name="category"
                placeholder="—"
                options={BANK_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
              <SelectField
                label="Project"
                name="project_id"
                placeholder="—"
                options={projects.map((p) => ({
                  value: p.id,
                  label: `${p.code} · ${p.name}`,
                }))}
                className="lg:col-span-2"
              />
              <Field
                label="Cheque / UTR / ref."
                name="ref"
                className="lg:col-span-2"
              />
              <Field label="Remarks" name="remarks" className="lg:col-span-2" />
            </div>
          </ActionForm>
        </Card>
      )}

      <FilterBar reset="/bank">
        <SelectField
          label="Account"
          name="account"
          placeholder="All accounts"
          defaultValue={accountId ?? ""}
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
        />
        <SelectField
          label="Project"
          name="project"
          placeholder="All projects"
          defaultValue={projectId ?? ""}
          options={projects.map((p) => ({
            value: p.id,
            label: `${p.code} · ${p.name}`,
          }))}
        />
        <SelectField
          label="Type"
          name="type"
          placeholder="All"
          defaultValue={sp.type ?? ""}
          options={[
            { value: "Credit", label: "Credit" },
            { value: "Debit", label: "Debit" },
          ]}
        />
        <Field label="From" name="from" type="date" defaultValue={sp.from} />
        <Field label="To" name="to" type="date" defaultValue={sp.to} />
      </FilterBar>
      <Card title="Transactions" className="mb-6" pad={false}>
        {rows.length === 0 ? (
          <Empty>No transactions.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Account</th>
                  <th>Party / details</th>
                  <th>Mode · ref.</th>
                  <th>Project</th>
                  <th className="num">Credit</th>
                  <th className="num">Debit</th>
                  <th className="num">Balance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{fmtDate(t.txn_date)}</td>
                    <td>{amap.get(t.account_id)}</td>
                    <td className="font-medium">
                      {t.party ?? "—"}
                      {t.transfer_ref && (
                        <Badge tone="blue">
                          {" "}
                          {t.type === "Debit" ? "→" : "←"}{" "}
                          {amap.get(t.counter_account_id)}
                        </Badge>
                      )}
                      <div className="text-xs font-normal text-slate-400">
                        {[t.category, t.remarks].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td>
                      {t.mode}
                      {t.ref && (
                        <div className="text-xs text-slate-400">{t.ref}</div>
                      )}
                    </td>
                    <td>{t.project_id ? pmap.get(t.project_id) : "—"}</td>
                    <td className="num text-emerald-700">
                      {t.type === "Credit" ? amt(t.amount) : ""}
                    </td>
                    <td className="num text-red-600">
                      {t.type === "Debit" ? amt(t.amount) : ""}
                    </td>
                    <td className="num font-semibold">{amt(t.running)}</td>
                    <td className="text-right">
                      <DeleteButton
                        action={deleteBankTransaction}
                        id={t.id}
                        message={
                          t.transfer_ref
                            ? "Delete both sides of this transfer?"
                            : "Delete this entry?"
                        }
                      />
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
          editingAcc ? `Edit account · ${editingAcc.name}` : "Add bank account"
        }
        className="mb-6"
      >
        <ActionForm
          key={editingAcc?.id ?? "new"}
          action={saveBankAccount}
          resetOnSuccess={!editingAcc}
          submitLabel={editingAcc ? "Save account" : "Add account"}
          footer={
            editingAcc ? (
              <Link href="/bank" className="btn-ghost">
                Cancel
              </Link>
            ) : undefined
          }
        >
          {editingAcc && (
            <input type="hidden" name="id" value={editingAcc.id} />
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label="Account name"
              name="name"
              required
              defaultValue={editingAcc?.name}
              placeholder="e.g. SBI Current A/c"
            />
            <Field
              label="Bank"
              name="bank_name"
              defaultValue={editingAcc?.bank_name}
            />
            <Field
              label="Account no."
              name="account_no"
              defaultValue={editingAcc?.account_no}
            />
            <Field label="IFSC" name="ifsc" defaultValue={editingAcc?.ifsc} />
            <Field
              label="Branch"
              name="branch"
              defaultValue={editingAcc?.branch}
            />
            <Field
              label="Opening balance (₹)"
              name="opening_balance"
              type="number"
              step="any"
              defaultValue={editingAcc?.opening_balance ?? 0}
            />
            <Field
              label="Opening balance date"
              name="opening_date"
              type="date"
              defaultValue={editingAcc?.opening_date}
            />
            {editingAcc && (
              <SelectField
                label="Status"
                name="active"
                options={[
                  { value: "on", label: "Active" },
                  { value: "off", label: "Closed" },
                ]}
                defaultValue={editingAcc.active ? "on" : "off"}
              />
            )}
          </div>
        </ActionForm>
        {accounts.length > 0 && !editingAcc && (
          <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs">
            {accounts.map((a) => (
              <span key={a.id} className="flex items-center gap-2">
                {a.name}
                <Link href={`/bank?editAcc=${a.id}`} className="link">
                  Edit
                </Link>
                <DeleteButton
                  action={deleteBankAccount}
                  id={a.id}
                  message={`Delete ${a.name}?`}
                />
              </span>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
