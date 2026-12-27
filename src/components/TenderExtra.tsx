"use client";

import { useState } from "react";
import {
  DEDUCTIONS,
  MAX_EXTENSIONS,
  MB_DED_COUNT,
  PAYMENT_DURATIONS,
  RATE_TYPES,
  extensionsOf,
  isLimited,
  memoCalc,
  memosOf,
  moneyRows,
  settleRows,
  tenderValue,
  type ExtRow,
  type MemoDoc,
  type MoneyRow,
  type SettleRow,
} from "@/lib/tenderMemo";
import { PAYMENT_MODES, inr } from "@/lib/utils";

const inp =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const n = (v: string) => Number(v) || 0;

function F({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}
const H = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-3 mt-6 text-sm font-semibold text-slate-700">{children}</h3>
);

// Qualification dropdown: the box is coloured to match the chosen result.
const QUAL = [
  {
    value: "Pending",
    label: "Pending",
    cls: "border-slate-400 bg-slate-50 text-slate-700",
  },
  {
    value: "LOE",
    label: "Qualify (LOE – Letter of Extension)",
    cls: "border-emerald-500 bg-emerald-50 text-emerald-800",
  },
  {
    value: "Disqualified",
    label: "Disqualify",
    cls: "border-red-500 bg-red-50 text-red-800",
  },
  {
    value: "Cancelled",
    label: "Tender cancel",
    cls: "border-orange-500 bg-orange-50 text-orange-800",
  },
] as const;

const TONES = {
  emd: {
    box: "border-amber-300 bg-amber-50/60",
    chip: "bg-amber-500 text-white",
    ttl: "text-amber-900",
    btn: "border-amber-400 text-amber-900 hover:bg-amber-100",
  },
  apg: {
    box: "border-sky-300 bg-sky-50/60",
    chip: "bg-sky-600 text-white",
    ttl: "text-sky-900",
    btn: "border-sky-400 text-sky-900 hover:bg-sky-100",
  },
} as const;
let uid = 0;
const withKeys = <T,>(l: T[]) => l.map((r) => ({ k: ++uid, r }));
const blankMoney = (): MoneyRow => ({
  amount: 0,
  mode: null,
  ref: null,
  date: null,
  status: "Paid",
});
const blankSettle = (): SettleRow => ({ date: null, amount: 0, ref: null });

/** Any number of EMD or APG deposits. Same layout for both; only the colour differs. Fields post as <p>_<field>_<index>. */
function MoneyList({
  p,
  title,
  sub,
  initial,
}: {
  p: "emd" | "apg";
  title: string;
  sub: string;
  initial: MoneyRow[];
}) {
  const c = TONES[p];
  const [list, setList] = useState(() =>
    withKeys(initial.length ? initial : [blankMoney()]),
  );
  const P = p.toUpperCase();
  return (
    <div className="space-y-3">
      <input type="hidden" name={`${p}_count`} value={list.length} />
      {list.map(({ k, r }, i) => (
        <div key={k} className={`rounded-xl border-2 p-4 ${c.box}`}>
          <div className="mb-3 flex items-center gap-2">
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold ${c.chip}`}
            >
              {P} {list.length > 1 ? i + 1 : ""}
            </span>
            <span className={`text-sm font-semibold ${c.ttl}`}>{title}</span>
            <span className="text-xs text-slate-500">{sub}</span>
            {list.length > 1 && (
              <button
                type="button"
                onClick={() => setList((l) => l.filter((x) => x.k !== k))}
                className="ml-auto text-xs text-red-600 hover:underline"
              >
                Remove
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <F label={`${P} amount (₹)`}>
              <input
                name={`${p}_amount_${i}`}
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={r.amount}
              />
            </F>
            <F label={`${P} mode`}>
              <select
                name={`${p}_mode_${i}`}
                className={inp}
                defaultValue={r.mode ?? ""}
              >
                <option value="">—</option>
                {PAYMENT_MODES.map((x: string) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </F>
            <F label={`${P} reference (DD / UTR / BG no.)`}>
              <input
                name={`${p}_ref_${i}`}
                className={inp}
                defaultValue={r.ref ?? ""}
              />
            </F>
            <F label={`${P} paid on`}>
              <input
                name={`${p}_date_${i}`}
                type="date"
                className={inp}
                defaultValue={r.date ?? ""}
              />
            </F>
            <F label={`${P} status`}>
              <select
                name={`${p}_status_${i}`}
                className={inp}
                defaultValue={
                  ["Paid", "Adjusted", "Forfeited"].includes(r.status)
                    ? r.status
                    : "Paid"
                }
              >
                {["Paid", "Adjusted", "Forfeited"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </F>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setList((l) => [...l, ...withKeys([blankMoney()])])}
        className={`rounded-lg border-2 border-dashed px-3 py-1.5 text-sm font-semibold ${c.btn}`}
      >
        + Add new {P}
      </button>
    </div>
  );
}

/** Settlement rows for EMD or APG: date, amount and reference / transaction id, as many as needed (+). */
function SettleList({
  p,
  initial,
}: {
  p: "emd" | "apg";
  initial: SettleRow[];
}) {
  const c = TONES[p];
  const P = p.toUpperCase();
  const [list, setList] = useState(() =>
    withKeys(initial.length ? initial : [blankSettle()]),
  );
  return (
    <div className={`rounded-xl border-2 p-4 ${c.box}`}>
      <input type="hidden" name={`${p}_settle_count`} value={list.length} />
      <div className="mb-3 flex items-center justify-between">
        <div className={`text-sm font-semibold ${c.ttl}`}>Settlement ({P})</div>
        <button
          type="button"
          onClick={() => setList((l) => [...l, ...withKeys([blankSettle()])])}
          className={`rounded-md border px-2.5 py-0.5 text-lg font-bold leading-6 ${c.btn}`}
          aria-label={`Add another ${P} settlement`}
          title={`Add another ${P} settlement`}
        >
          +
        </button>
      </div>
      <div className="space-y-3">
        {list.map(({ k, r }, i) => (
          <div key={k} className="grid items-end gap-3 sm:grid-cols-2">
            <F label={`Settlement date (${P})`}>
              <input
                name={`${p}_settle_date_${i}`}
                type="date"
                className={inp}
                defaultValue={r.date ?? ""}
              />
            </F>
            <F label={`Settlement amount (${P}) (₹)`}>
              <input
                name={`${p}_settle_amount_${i}`}
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={r.amount}
              />
            </F>
            <F label="Ref. / transaction ID" className="sm:col-span-2">
              <input
                name={`${p}_settle_ref_${i}`}
                className={inp}
                defaultValue={r.ref ?? ""}
              />
            </F>
            {list.length > 1 && (
              <button
                type="button"
                onClick={() => setList((l) => l.filter((x) => x.k !== k))}
                className="justify-self-start text-xs text-red-600 hover:underline sm:col-span-2"
              >
                Remove this settlement
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const cell = "px-2 py-1";
const sm =
  "w-full rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs focus:border-slate-500 focus:outline-none";
const blankMemo = (): MemoDoc => ({
  mb_amount: 0,
  mb_deductions: [],
  deductions: [],
  cheque_amount: 0,
  credit_date: null,
});

/** One MB Book: table 1 (MB Book amount, deductions 1 to 7 with remarks, MB Final amount) and, below it, table 2 (memo of payment). */
function MemoBlock({
  i,
  init,
  onRemove,
  canRemove,
}: {
  i: number;
  init: MemoDoc;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const [mb, setMb] = useState(String(init.mb_amount || ""));
  const [mbd, setMbd] = useState<string[]>(() =>
    Array.from({ length: MB_DED_COUNT }, (_, j) =>
      String(init.mb_deductions?.[j]?.amount || ""),
    ),
  );
  const [vals, setVals] = useState<string[]>(() =>
    DEDUCTIONS.map((d) =>
      String(init.deductions.find((x) => x.key === d.key)?.value ?? d.def),
    ),
  );
  const [ext, setExt] = useState(String(init.ext_value || ""));
  const calc = memoCalc({
    mb_amount: n(mb),
    mb_deductions: mbd.map((a) => ({ name: null, amount: n(a), remark: null })),
    deductions: DEDUCTIONS.map((d, j) => ({
      key: d.key,
      value: n(vals[j]),
      remark: null,
    })),
  });
  // Time extension (row 9) is a percentage of the MB Final amount, and is deducted too.
  const extAmount = Math.round(Math.max(0, calc.mbFinal) * n(ext)) / 100;
  const totalDeduction = calc.total + extAmount;
  const chequeAmount = calc.final - extAmount;
  const setVal = (j: number, v: string) =>
    setVals((x) => x.map((y, k) => (k === j ? v : y)));
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200">
        <div className="flex items-center justify-between bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
          <span>7 · MB Book {i + 1}</span>
          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="font-normal text-red-300 hover:underline"
            >
              Remove this MB Book
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-[11px] text-slate-500">
              <tr>
                <th className={cell}>#</th>
                <th className={cell}>Deduction</th>
                <th className={`${cell} text-right`}>Amount (₹)</th>
                <th className={cell}>Remarks (deducted for which amount)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-semibold">
                <td className={cell} />
                <td className={cell}>MB Book amount (₹)</td>
                <td className={cell}>
                  <input
                    name={`memo_${i}_mb`}
                    type="number"
                    min={0}
                    step="any"
                    className={`${sm} text-right`}
                    value={mb}
                    onChange={(e) => setMb(e.target.value)}
                  />
                </td>
                <td className={cell} />
              </tr>
              {Array.from({ length: MB_DED_COUNT }, (_, j) => (
                <tr key={j} className="border-t border-slate-100">
                  <td className={`${cell} text-slate-400`}>{j + 1}</td>
                  <td className={cell}>
                    <input
                      name={`memo_${i}_mbd${j}_name`}
                      className={sm}
                      placeholder={`Deduction ${j + 1}`}
                      defaultValue={init.mb_deductions?.[j]?.name ?? ""}
                    />
                  </td>
                  <td className={cell}>
                    <input
                      name={`memo_${i}_mbd${j}_amount`}
                      type="number"
                      min={0}
                      step="any"
                      className={`${sm} text-right`}
                      value={mbd[j]}
                      onChange={(e) =>
                        setMbd((x) =>
                          x.map((y, k) => (k === j ? e.target.value : y)),
                        )
                      }
                    />
                  </td>
                  <td className={cell}>
                    <input
                      name={`memo_${i}_mbd${j}_remark`}
                      className={sm}
                      placeholder="e.g. advance recovery on bill 1"
                      defaultValue={init.mb_deductions?.[j]?.remark ?? ""}
                    />
                  </td>
                </tr>
              ))}
              <tr className="border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <td className={cell} />
                <td className={cell}>Total deductions</td>
                <td className={`${cell} text-right tabular-nums`}>
                  {inr(calc.mbTotal)}
                </td>
                <td className={cell} />
              </tr>
              <tr className="border-t border-slate-300 bg-emerald-50 font-bold">
                <td className={cell} />
                <td className={cell}>MB Final amount</td>
                <td
                  className={`${cell} text-right tabular-nums ${calc.mbFinal < 0 ? "text-red-600" : ""}`}
                >
                  {inr(calc.mbFinal)}
                </td>
                <td className={cell} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200">
        <div className="bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
          8 · Memo of payment {i + 1}{" "}
          <span className="font-normal text-slate-500">
            (on MB Final amount {inr(Math.max(0, calc.mbFinal))})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-[11px] text-slate-500">
              <tr>
                <th className={cell}>#</th>
                <th className={cell}>Memo of payment</th>
                <th className={cell}>Rate / amount</th>
                <th className={`${cell} text-right`}>Deduction (₹)</th>
              </tr>
            </thead>
            <tbody>
              {calc.rows.map((r, j) => (
                <tr key={r.key} className="border-t border-slate-100">
                  <td className={`${cell} text-slate-400`}>{r.no}</td>
                  <td className={cell}>{r.label}</td>
                  <td className={cell}>
                    <div className="flex items-center gap-1">
                      {r.kind === "pct" ? (
                        <>
                          (
                          <input
                            name={`memo_${i}_d${j}`}
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            className={`${sm} !w-14`}
                            value={vals[j]}
                            onChange={(e) => setVal(j, e.target.value)}
                          />
                          %)
                        </>
                      ) : (
                        <input
                          name={`memo_${i}_d${j}`}
                          type="number"
                          min={0}
                          step="any"
                          className={`${sm} !w-24`}
                          value={vals[j]}
                          onChange={(e) => setVal(j, e.target.value)}
                        />
                      )}
                    </div>
                  </td>
                  <td className={`${cell} text-right tabular-nums`}>
                    {inr(r.amount)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-slate-100">
                <td className={`${cell} text-slate-400`}>9</td>
                <td className={cell}>Time extension</td>
                <td className={cell}>
                  <div className="flex items-center gap-1">
                    (
                    <input
                      id={`memo_${i}_extval`}
                      name={`memo_${i}_extval`}
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      className={`${sm} !w-14`}
                      value={ext}
                      onChange={(e) => setExt(e.target.value)}
                    />
                    %)
                  </div>
                </td>
                <td className={`${cell} text-right tabular-nums`}>
                  {inr(extAmount)}
                </td>
              </tr>
              <tr className="border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                <td className={cell} />
                <td className={cell} colSpan={2}>
                  Total deductions
                </td>
                <td className={`${cell} text-right tabular-nums`}>
                  {inr(totalDeduction)}
                </td>
              </tr>
              <tr className="border-t border-slate-300 bg-emerald-50 font-semibold">
                <td className={cell} />
                <td className={cell} colSpan={2}>
                  By cheque amount
                </td>
                <td
                  className={`${cell} text-right tabular-nums ${chequeAmount < 0 ? "text-red-600" : ""}`}
                >
                  {inr(chequeAmount)}
                </td>
              </tr>
              <tr className="border-t border-slate-100">
                <td className={cell} />
                <td className={cell} colSpan={2}>
                  Credit date
                </td>
                <td className={cell}>
                  <input
                    name={`memo_${i}_credit`}
                    type="date"
                    className={sm}
                    defaultValue={init.credit_date ?? ""}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MemoList({ initial }: { initial: MemoDoc[] }) {
  const [list, setList] = useState(() =>
    withKeys(initial.length ? initial : [blankMemo()]),
  );
  return (
    <div className="max-w-3xl space-y-5">
      <input type="hidden" name="memo_count" value={list.length} />
      {list.map(({ k, r }, i) => (
        <MemoBlock
          key={k}
          i={i}
          init={r}
          canRemove={list.length > 1}
          onRemove={() => setList((l) => l.filter((x) => x.k !== k))}
        />
      ))}
      <button
        type="button"
        onClick={() => setList((l) => [...l, ...withKeys([blankMemo()])])}
        className="rounded-lg border-2 border-dashed border-slate-400 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
      >
        + Add memo of payment
      </button>
    </div>
  );
}

/** Time extension and withdrawal records, up to 7 (+). */
function ExtList({ initial }: { initial: ExtRow[] }) {
  const blank = (): ExtRow => ({
    from: null,
    to: null,
    amount: 0,
    withdrawal_date: null,
  });
  const [list, setList] = useState(() =>
    withKeys(initial.length ? initial.slice(0, MAX_EXTENSIONS) : [blank()]),
  );
  return (
    <div className="max-w-4xl">
      <input type="hidden" name="ext_count" value={list.length} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-left text-[11px] text-slate-500">
            <tr>
              <th className={cell}>#</th>
              <th className={cell}>Time extension from</th>
              <th className={cell}>to</th>
              <th className={`${cell} text-right`}>Time extension value (₹)</th>
              <th className={cell}>Withdrawal date</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map(({ k, r }, i) => (
              <tr key={k} className="border-t border-slate-100">
                <td className={`${cell} text-slate-400`}>{i + 1}</td>
                <td className={cell}>
                  <input
                    name={`ext_from_${i}`}
                    type="date"
                    className={sm}
                    defaultValue={r.from ?? ""}
                  />
                </td>
                <td className={cell}>
                  <input
                    name={`ext_to_${i}`}
                    type="date"
                    className={sm}
                    defaultValue={r.to ?? ""}
                  />
                </td>
                <td className={cell}>
                  <input
                    name={`ext_amount_${i}`}
                    type="number"
                    min={0}
                    step="any"
                    className={`${sm} text-right`}
                    defaultValue={r.amount || ""}
                  />
                </td>
                <td className={cell}>
                  <input
                    name={`ext_wdate_${i}`}
                    type="date"
                    className={sm}
                    defaultValue={r.withdrawal_date ?? ""}
                  />
                </td>
                <td className={cell}>
                  {list.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setList((l) => l.filter((x) => x.k !== k))}
                      className="text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        disabled={list.length >= MAX_EXTENSIONS}
        onClick={() => setList((l) => [...l, ...withKeys([blank()])])}
        className="mt-2 rounded-lg border-2 border-dashed border-slate-400 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
      >
        + Add time extension ({list.length}/{MAX_EXTENSIONS})
      </button>
    </div>
  );
}

export default function TenderExtra({ t }: { t?: any }) {
  const [est, setEst] = useState(String(t?.estimated_cost ?? 0));
  const [rateType, setRateType] = useState<string>(t?.rate_type ?? "At Par");
  const [ratePct, setRatePct] = useState(String(t?.rate_pct ?? 0));
  const [qual, setQual] = useState<string>(t?.qualification ?? "Pending");
  const limited = isLimited(qual);
  const value = tenderValue(n(est), rateType, n(ratePct));

  return (
    <>
      <H>2. Qualification</H>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Qualify / Disqualify">
          <select
            name="qualification"
            className={`${inp} font-semibold ${QUAL.find((q) => q.value === qual)?.cls ?? ""}`}
            value={qual}
            onChange={(e) => setQual(e.target.value)}
          >
            {QUAL.map((q) => (
              <option key={q.value} value={q.value}>
                {q.label}
              </option>
            ))}
          </select>
        </F>
      </div>
      {qual === "LOE" && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <F label="LOE value (₹)">
            <input
              name="loe_value"
              type="number"
              min={0}
              step="any"
              required
              className={inp}
              defaultValue={t?.loe_value ?? 0}
            />
          </F>
          <p className="self-end pb-2 text-xs text-emerald-700 sm:col-span-2">
            Qualified with LOE: refund of the security money is not possible.
          </p>
        </div>
      )}
      {limited && (
        <div
          className={`mt-3 rounded-xl border-2 p-4 ${qual === "Cancelled" ? "border-orange-200 bg-orange-50/60" : qual === "Disqualified" ? "border-red-200 bg-red-50/60" : "border-slate-300 bg-slate-50"}`}
        >
          <p className="mb-3 text-xs text-slate-700">
            {qual === "Cancelled"
              ? "Tender cancelled: enter the EMD refund and the fees."
              : qual === "Disqualified"
                ? "Disqualified: the security money can be refunded. Enter the EMD refund amount and date."
                : "Result pending: if the EMD is refunded, enter the EMD refund amount and date."}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="EMD refund amount (₹)">
              <input
                name="refund_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.refund_amount ?? 0}
              />
            </F>
            <F label="EMD refund date">
              <input
                name="refund_date"
                type="date"
                className={inp}
                defaultValue={t?.refund_date ?? ""}
              />
            </F>
            {qual === "Cancelled" && (
              <>
                <F label="Tender processing fees (₹)">
                  <input
                    name="tender_processing_fee"
                    type="number"
                    min={0}
                    step="any"
                    className={inp}
                    defaultValue={t?.tender_processing_fee ?? 0}
                  />
                </F>
                <F label="Tender fees (₹)">
                  <input
                    name="tender_fee"
                    type="number"
                    min={0}
                    step="any"
                    className={inp}
                    defaultValue={t?.tender_fee ?? 0}
                  />
                </F>
              </>
            )}
          </div>
        </div>
      )}

      <H>{limited ? "3. Estimated cost" : "3. Rate and estimated cost"}</H>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Estimated cost (₹)">
          <input
            name="estimated_cost"
            type="number"
            min={0}
            step="any"
            className={inp}
            value={est}
            onChange={(e) => setEst(e.target.value)}
          />
        </F>
      </div>
      {!limited && (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Rate">
              <select
                name="rate_type"
                className={inp}
                value={rateType}
                onChange={(e) => setRateType(e.target.value)}
              >
                {RATE_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </F>
            <F label="Percentage value (%)">
              <input
                name="rate_pct"
                type="number"
                min={0}
                step="any"
                className={inp}
                disabled={rateType === "At Par"}
                value={rateType === "At Par" ? "0" : ratePct}
                onChange={(e) => setRatePct(e.target.value)}
              />
            </F>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="text-xs text-slate-500">
                Tender value (
                {rateType === "At Par"
                  ? "at par"
                  : `${ratePct || 0}% ${rateType.toLowerCase()}`}
                )
              </div>
              <div className="text-base font-semibold">{inr(value)}</div>
            </div>
          </div>

          <H>4. EMD and APG</H>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <MoneyList
              p="emd"
              title="Earnest Money Deposit"
              sub="(security money)"
              initial={moneyRows(t, "emd")}
            />
            <MoneyList
              p="apg"
              title="Additional Performance Security"
              sub="(APG)"
              initial={moneyRows(t, "apg")}
            />
          </div>

          <H>5. Work order</H>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Work order no.">
              <input
                name="work_order_no"
                className={inp}
                defaultValue={t?.work_order_no ?? ""}
              />
            </F>
            <F label="Work order date">
              <input
                name="work_order_date"
                type="date"
                className={inp}
                defaultValue={t?.work_order_date ?? ""}
              />
            </F>
            <F label="Start date">
              <input
                name="start_date"
                type="date"
                className={inp}
                defaultValue={t?.start_date ?? ""}
              />
            </F>
            <F label="Expiry date">
              <input
                name="expiry_date"
                type="date"
                className={inp}
                defaultValue={t?.expiry_date ?? ""}
              />
            </F>
            <F label="Payment duration">
              <select
                name="payment_duration"
                className={inp}
                defaultValue={t?.payment_duration ?? ""}
              >
                <option value="">—</option>
                {PAYMENT_DURATIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </F>
          </div>

          <H>6. Settlement</H>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <SettleList p="emd" initial={settleRows(t, "emd")} />
            <SettleList p="apg" initial={settleRows(t, "apg")} />
          </div>

          <H>
            7 & 8. MB Book and memo of payment{" "}
            <span className="font-normal text-slate-500">
              (MB Book deductions 1–7 with remarks, then the memo of payment)
            </span>
          </H>
          <MemoList initial={memosOf(t)} />

          <H>
            9. Time extension{" "}
            <span className="font-normal text-slate-500">
              (value and withdrawal, up to {MAX_EXTENSIONS} records)
            </span>
          </H>
          <ExtList initial={extensionsOf(t)} />

          <div className="mt-4">
            <F label="Notes">
              <textarea
                name="notes"
                rows={2}
                className={inp}
                defaultValue={t?.notes ?? ""}
              />
            </F>
          </div>
        </>
      )}
    </>
  );
}
