import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/forms";
import TenderForm from "@/components/TenderForm";
import {
  Badge,
  Card,
  Empty,
  Field,
  PageHeader,
  StatCard,
} from "@/components/ui";
import {
  addBidder,
  awardTender,
  convertTender,
  deleteTender,
  removeBidder,
  setTenderStatus,
} from "@/lib/actions/tenders";
import { byId } from "@/lib/db";
import {
  QUALIFICATIONS,
  extensionsOf,
  isLimited,
  memoCalc,
  memosOf,
  moneyRows,
  settleRows,
} from "@/lib/tenderMemo";
import { amt, fmtDate, inr, rankBidders } from "@/lib/utils";

export const metadata = { title: "Tender" };
const TONE: Record<string, any> = {
  Won: "green",
  Lost: "red",
  Submitted: "blue",
  Opened: "amber",
  Cancelled: "slate",
  Draft: "slate",
};

function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-slate-500">{k}</dt>
          <dd className="text-sm font-medium">{v || v === 0 ? v : "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function TenderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const t = await byId<any>("tenders", Number(id));
  if (!t) notFound();
  if (edit)
    return (
      <>
        <PageHeader title={`Edit ${t.tender_no}`} />
        <Card>
          <TenderForm t={t} />
        </Card>
      </>
    );
  const ranked = rankBidders<any>(t.bidders ?? []);
  const l1 = ranked[0];
  const ours = ranked.find((b) => b.is_ours);
  const secTotal = ranked.reduce((s, b) => s + (b.security_money ?? 0), 0);
  const dq = isLimited(t.qualification);
  const emds = moneyRows(t, "emd");
  const apgs = moneyRows(t, "apg");
  const emdSet = settleRows(t, "emd");
  const apgSet = settleRows(t, "apg");
  const sum = (l: { amount: number }[]) => l.reduce((a, r) => a + r.amount, 0);
  const closed = t.status === "Won" || t.status === "Lost";
  const memos = memosOf(t);
  const exts = extensionsOf(t);
  const rateText =
    t.rate_type === "At Par" || !t.rate_type
      ? "At Par"
      : `${t.rate_pct}% ${t.rate_type}`;
  const qualLabel = QUALIFICATIONS.find(
    (q) => q.value === (t.qualification ?? "Pending"),
  )?.label;

  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-3xl font-extrabold text-amber-300">
              L1
            </span>
            {t.tender_no} · {t.name}
          </span>
        }
        subtitle={[
          t.nit_no && `NIT ${t.nit_no}`,
          t.group_no && `Group ${t.group_no}`,
          t.department,
          t.location,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <Badge tone={TONE[t.status] ?? "slate"}>{t.status}</Badge>
            <Link href={`/tenders/${t.id}?edit=1`} className="btn-ghost">
              Edit
            </Link>
            <Link href="/tenders" className="btn-ghost">
              All tenders
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Estimated cost"
          value={inr(t.estimated_cost)}
          sub={`Opening ${fmtDate(t.opening_date)}`}
        />
        <StatCard
          label="L1 (lowest)"
          value={l1 ? inr(l1.quoted_amount) : "—"}
          sub={l1?.bidder_name}
          tone={l1?.is_ours ? "good" : undefined}
        />
        <StatCard
          label="Our position"
          value={ours ? `L${ours.rank} of ${ranked.length}` : "—"}
          sub={ours ? inr(ours.quoted_amount) : "Not entered"}
          tone={ours && ours.rank > 1 ? "warn" : ours ? "good" : undefined}
        />
        <StatCard
          label="Our security money"
          value={inr(t.emd_amount)}
          sub={
            t.emd_amount > 0
              ? `${t.emd_status}${t.emd_mode ? " · " + t.emd_mode : ""}${t.emd_ref ? " · " + t.emd_ref : ""}`
              : "None"
          }
        />
      </div>

      <Card title="Tender details" className="mb-6">
        <div className="space-y-5">
          <KV
            rows={[
              ["NIT number", t.nit_no],
              ["Group number", t.group_no],
              ["Tender agency", t.agency_name],
              ["Agency address", t.agency_address],
              ...(dq
                ? []
                : ([
                    ["Rate", rateText],
                    [
                      "Tender value",
                      t.tender_value ? inr(t.tender_value) : null,
                    ],
                  ] as [string, React.ReactNode][])),
            ]}
          />
          <KV
            rows={[
              ["Result", qualLabel],
              ...(t.qualification === "LOE"
                ? ([
                    ["LOE value", inr(t.loe_value ?? 0)],
                    ["Refund", "Not possible (LOE)"],
                  ] as [string, React.ReactNode][])
                : []),
              ...(dq
                ? ([
                    ["EMD refund amount", inr(t.refund_amount ?? 0)],
                    [
                      "EMD refund date",
                      t.refund_date ? fmtDate(t.refund_date) : null,
                    ],
                  ] as [string, React.ReactNode][])
                : []),
              ...(t.qualification === "Cancelled"
                ? ([
                    [
                      "Tender processing fees",
                      inr(t.tender_processing_fee ?? 0),
                    ],
                    ["Tender fees", inr(t.tender_fee ?? 0)],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
          {!dq && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {(
                [
                  [
                    "emd",
                    emds,
                    "EMD",
                    "border-amber-300 bg-amber-50/60",
                    "text-amber-900",
                  ],
                  [
                    "apg",
                    apgs,
                    "APG (Additional Performance Security)",
                    "border-sky-300 bg-sky-50/60",
                    "text-sky-900",
                  ],
                ] as const
              ).map(([k, list, title, box, ttl]) => (
                <div key={k} className="space-y-3">
                  {list.length === 0 && (
                    <div className={`rounded-xl border-2 p-4 ${box}`}>
                      <div className={`mb-1 text-sm font-semibold ${ttl}`}>
                        {title}
                      </div>
                      <div className="text-sm text-slate-500">None entered</div>
                    </div>
                  )}
                  {list.map((r, i) => (
                    <div key={i} className={`rounded-xl border-2 p-4 ${box}`}>
                      <div className={`mb-2 text-sm font-semibold ${ttl}`}>
                        {title}
                        {list.length > 1 ? ` · ${i + 1} of ${list.length}` : ""}
                      </div>
                      <KV
                        rows={[
                          ["Amount", inr(r.amount)],
                          ["Mode", r.mode],
                          ["Reference", r.ref],
                          ["Paid on", r.date ? fmtDate(r.date) : null],
                          ["Status", r.amount > 0 ? r.status : null],
                        ]}
                      />
                    </div>
                  ))}
                  {list.length > 1 && (
                    <div className={`text-sm font-semibold ${ttl}`}>
                      Total {k.toUpperCase()}: {inr(sum(list))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {!dq && (
            <KV
              rows={[
                ["Work order no.", t.work_order_no],
                [
                  "Work order date",
                  t.work_order_date ? fmtDate(t.work_order_date) : null,
                ],
                ["Start date", t.start_date ? fmtDate(t.start_date) : null],
                ["Expiry date", t.expiry_date ? fmtDate(t.expiry_date) : null],
                ["Payment duration", t.payment_duration],
              ]}
            />
          )}
        </div>
      </Card>

      {!dq && (
        <Card title="Settlement and memo of payment" className="mb-6">
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {(
              [
                [
                  "EMD",
                  emdSet,
                  "border-amber-300 bg-amber-50/60",
                  "text-amber-900",
                ],
                ["APG", apgSet, "border-sky-300 bg-sky-50/60", "text-sky-900"],
              ] as const
            ).map(([k, list, box, ttl]) => (
              <div key={k} className={`rounded-xl border-2 p-4 ${box}`}>
                <div className={`mb-2 text-sm font-semibold ${ttl}`}>
                  Settlement ({k})
                </div>
                {list.length === 0 ? (
                  <div className="text-sm text-slate-500">None entered</div>
                ) : (
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Ref. / transaction ID</th>
                        <th className="num">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r, i) => (
                        <tr key={i}>
                          <td>{r.date ? fmtDate(r.date) : "—"}</td>
                          <td>{r.ref ?? "—"}</td>
                          <td className="num">{amt(r.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    {list.length > 1 && (
                      <tfoot>
                        <tr>
                          <td colSpan={2}>Total</td>
                          <td className="num">{amt(sum(list))}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                )}
              </div>
            ))}
          </div>
          {memos.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No memo of payment entered.
            </p>
          ) : (
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
              {memos.map((m, i) => {
                const c = memoCalc(m);
                return (
                  <div key={i} className="space-y-3">
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <div className="bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                        7 · MB Book{memos.length > 1 ? ` ${i + 1}` : ""}
                      </div>
                      <table className="tbl text-xs">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Deduction</th>
                            <th className="num">Amount</th>
                            <th>Remarks (deducted for)</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="font-semibold">
                            <td />
                            <td>MB Book amount</td>
                            <td className="num">{amt(m.mb_amount)}</td>
                            <td />
                          </tr>
                          {c.mbRows.map((r) => (
                            <tr key={r.no}>
                              <td className="text-slate-400">{r.no}</td>
                              <td>{r.name ?? "—"}</td>
                              <td className="num">{amt(r.amount)}</td>
                              <td className="text-slate-500">
                                {r.remark ?? ""}
                              </td>
                            </tr>
                          ))}
                          <tr className="text-slate-500">
                            <td />
                            <td>Total deductions</td>
                            <td className="num">{amt(c.mbTotal)}</td>
                            <td />
                          </tr>
                          <tr className="bg-emerald-50 font-bold">
                            <td />
                            <td>MB Final amount</td>
                            <td className="num">{amt(c.mbFinal)}</td>
                            <td />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <div className="bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                        8 · Memo of payment{memos.length > 1 ? ` ${i + 1}` : ""}
                      </div>
                      <table className="tbl text-xs">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Item</th>
                            <th className="num">Rate</th>
                            <th className="num">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.rows
                            .filter((r) => r.amount > 0)
                            .map((r) => (
                              <tr key={r.key}>
                                <td className="text-slate-400">{r.no}</td>
                                <td>
                                  {r.label}
                                  {r.remark ? (
                                    <span className="ml-1 text-slate-400">
                                      ({r.remark})
                                    </span>
                                  ) : null}
                                </td>
                                <td className="num">
                                  {r.kind === "pct" ? `(${r.value}%)` : "—"}
                                </td>
                                <td className="num">{amt(r.amount)}</td>
                              </tr>
                            ))}
                          <tr className="text-slate-500">
                            <td />
                            <td>Total deductions</td>
                            <td />
                            <td className="num">{amt(c.total)}</td>
                          </tr>
                          <tr className="bg-emerald-50 font-semibold">
                            <td />
                            <td>By cheque amount</td>
                            <td />
                            <td className="num">{amt(c.final)}</td>
                          </tr>
                          <tr>
                            <td />
                            <td>Credit date</td>
                            <td />
                            <td className="num">
                              {m.credit_date ? fmtDate(m.credit_date) : "—"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                        <span className="font-semibold text-slate-700">
                          Time extension value
                        </span>
                        <span className="tabular-nums">
                          {m.ext_value ? amt(m.ext_value) : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {exts.length > 0 && (
            <div className="mt-4 max-w-3xl overflow-x-auto rounded-lg border border-slate-200">
              <div className="bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                9 · Time extension
              </div>
              <table className="tbl text-xs">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Time extension</th>
                    <th className="num">Days</th>
                    <th className="num">Value</th>
                    <th>Withdrawal date</th>
                  </tr>
                </thead>
                <tbody>
                  {exts.map((e, i) => (
                    <tr key={i}>
                      <td className="text-slate-400">{i + 1}</td>
                      <td>
                        {e.from ? fmtDate(e.from) : "—"} to{" "}
                        {e.to ? fmtDate(e.to) : "—"}
                      </td>
                      <td className="num">
                        {e.from && e.to
                          ? Math.round(
                              (Date.parse(e.to) - Date.parse(e.from)) /
                                86400000,
                            ) + 1
                          : "—"}
                      </td>
                      <td className="num">{e.amount ? amt(e.amount) : "—"}</td>
                      <td>
                        {e.withdrawal_date ? fmtDate(e.withdrawal_date) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {exts.length > 1 && (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Total</td>
                      <td className="num">
                        {amt(exts.reduce((a, e) => a + e.amount, 0))}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </Card>
      )}

      <Card
        title="Bidders ranked by quoted amount"
        className="mb-6"
        pad={false}
      >
        {ranked.length === 0 ? (
          <Empty>No bidders yet. Add the quoted amounts below.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Bidder</th>
                  <th className="num">Quoted amount</th>
                  <th className="num">vs L1</th>
                  <th className="num">vs estimate</th>
                  <th className="num">Security money</th>
                  <th>Ref.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ranked.map((b) => (
                  <tr
                    key={b.id}
                    className={b.rank === 1 ? "bg-emerald-50/60" : ""}
                  >
                    <td>
                      <Badge tone={b.rank === 1 ? "green" : "slate"}>
                        L{b.rank}
                      </Badge>
                    </td>
                    <td className="font-medium">
                      {b.bidder_name}
                      {b.is_ours ? <Badge tone="blue"> Us</Badge> : null}
                      {b.note && (
                        <div className="text-xs text-slate-400">{b.note}</div>
                      )}
                    </td>
                    <td className="num font-semibold">
                      {amt(b.quoted_amount)}
                    </td>
                    <td className="num">
                      {b.rank === 1
                        ? "—"
                        : `+${(((b.quoted_amount - l1.quoted_amount) / l1.quoted_amount) * 100).toFixed(2)}%`}
                    </td>
                    <td className="num">
                      {t.estimated_cost > 0
                        ? `${(((b.quoted_amount - t.estimated_cost) / t.estimated_cost) * 100).toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="num">{amt(b.security_money)}</td>
                    <td>{b.security_ref ?? "—"}</td>
                    <td className="text-right">
                      <RemoveBidder tenderId={t.id} id={b.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total security money deposited by bidders</td>
                  <td className="num">{amt(secTotal)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {!closed && (
        <Card title="Add bidder" className="mb-6">
          <ActionForm
            action={addBidder}
            submitLabel="Add bidder"
            resetOnSuccess
          >
            <input type="hidden" name="tender_id" value={t.id} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Field
                label="Bidder / agency name"
                name="bidder_name"
                required
                className="lg:col-span-2"
              />
              <Field
                label="Quoted amount (₹)"
                name="quoted_amount"
                type="number"
                step="any"
                min={0}
                required
              />
              <Field
                label="Security money (₹)"
                name="security_money"
                type="number"
                step="any"
                min={0}
                defaultValue={0}
              />
              <Field label="Security ref." name="security_ref" />
              <Field label="Note" name="note" />
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                name="is_ours"
                className="h-4 w-4 rounded border-slate-300"
              />{" "}
              This is our own bid
            </label>
          </ActionForm>
        </Card>
      )}

      <Card title="Decision" className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {!closed && (
            <ActionForm
              action={awardTender}
              submitLabel="Close using L1 ranking"
            >
              <input type="hidden" name="id" value={t.id} />
            </ActionForm>
          )}
          {["Draft", "Submitted", "Opened", "Cancelled"]
            .filter((s) => s !== t.status)
            .map((s) => (
              <ActionForm
                key={s}
                action={setTenderStatus}
                submitLabel={`Mark ${s}`}
                submitClass="btn-ghost"
              >
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="status" value={s} />
              </ActionForm>
            ))}
          {t.status === "Won" &&
            (t.project_id ? (
              <Link href={`/projects/${t.project_id}`} className="btn-primary">
                Open project
              </Link>
            ) : (
              <ActionForm
                action={convertTender}
                submitLabel="Convert to project"
              >
                <input type="hidden" name="id" value={t.id} />
              </ActionForm>
            ))}
        </div>
        {closed && (
          <p className="mt-3 text-sm text-slate-600">
            L1: <b>{t.awarded_to}</b> at {amt(t.awarded_amount)}.
          </p>
        )}
      </Card>

      <div className="mb-6">
        <DeleteButton
          action={deleteTender}
          id={t.id}
          label="Delete this tender"
          message="Delete this tender and its bidders?"
        />
      </div>
    </>
  );
}

function RemoveBidder({ tenderId, id }: { tenderId: number; id: number }) {
  return (
    <ActionForm
      action={removeBidder}
      submitLabel="Remove"
      submitClass="link-danger text-xs"
    >
      <input type="hidden" name="tender_id" value={tenderId} />
      <input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}
