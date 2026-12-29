import { Card } from "@/components/ui";
import { partLabel, partsOf, partsTotal } from "@/lib/paymentParts";
import { amt, fmtDate } from "@/lib/utils";

/** Read-only table of a site's payment parts. Lists only the entered ones; renders nothing when none were. */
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
  const entered = parts.filter((p) => p.amount > 0 || p.date);
  if (entered.length === 0) return null;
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
            {entered.map((p) => (
              <tr key={p.no}>
                <td className="font-medium">{partLabel(p.no)}</td>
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
