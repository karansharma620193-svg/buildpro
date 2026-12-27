import { Card } from "@/components/ui";
import { PART_LABELS, partsOf, partsTotal } from "@/lib/paymentParts";
import { amt, fmtDate } from "@/lib/utils";

/** Read-only table of the 7 payment parts of a site. Renders nothing when none were entered. */
export default function PaymentParts({
  raw,
  title = "Payment parts",
  className,
}: {
  raw: any;
  title?: string;
  className?: string;
}) {
  const parts = partsOf(raw);
  if (!parts.some((p) => p.amount > 0 || p.date)) return null;
  return (
    <Card title={title} className={className} pad={false}>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Payment</th>
              <th>Billing date</th>
              <th className="num">Billing amount</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p, i) => (
              <tr
                key={p.no}
                className={p.amount > 0 || p.date ? "" : "text-slate-400"}
              >
                <td className="font-medium">{PART_LABELS[i]}</td>
                <td>{p.date ? fmtDate(p.date) : "—"}</td>
                <td className="num">{p.amount > 0 ? amt(p.amount) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total of all parts</td>
              <td className="num">{amt(partsTotal(parts))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}
