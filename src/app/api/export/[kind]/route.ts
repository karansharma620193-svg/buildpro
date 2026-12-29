import { NextRequest } from "next/server";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { find } from "@/lib/db";
import {
  dashboardData,
  materialList,
  projectOptions,
  stockBalances,
} from "@/lib/queries";
import { resolvePeriod, fyLabel, fmtDate } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RAW_ROW_CAP = 100;

async function safeFind<T = any>(table: string): Promise<T[]> {
  try {
    const rows = await find<T>(table);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function load<T>(fn: () => Promise<T[]>): Promise<T[]> {
  return Promise.resolve()
    .then(fn)
    .catch(() => [] as T[]);
}

/** Make any string safe for jsPDF's built-in fonts (Latin-1 only). */
function pdfSafe(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  s = s
    .replace(/₹/g, "Rs. ")
    .replace(/[–—−]/g, "-")
    .replace(/[→↳]/g, "->")
    .replace(/[·•]/g, "-")
    .replace(/…/g, "...")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/×/g, "x");
  return s.replace(/[^\x00-\xFF]/g, "").trim();
}

// Fixed: avoids TS lib overload error on toLocaleString options
const numFmt = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return pdfSafe(v);
  try {
    return new (Intl as any).NumberFormat("en-IN", {
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return n.toFixed(2);
  }
};

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const fyParam = sp.get("fy") ?? undefined;
    const projectParam = sp.get("project") ?? undefined;

    const period = resolvePeriod({
      ...(fyParam ? { fy: fyParam } : {}),
      ...(projectParam ? { project: projectParam } : {}),
    });
    const fy = Number(period.fy);
    const pid = projectParam ? Number(projectParam) : null;

    const [d, mats, projects, bal, bank] = await Promise.all([
      dashboardData(period.from, period.to),
      load(() => materialList()),
      load(() => projectOptions()),
      load(() => stockBalances()),
      safeFind<any>("bank_transactions"),
    ]);

    const matMap = new Map(mats.map((m: any) => [m.id, m]));
    const projMap = new Map(projects.map((p: any) => [p.id, p]));

    const bankBy = (id: number) => {
      const rows = bank.filter(
        (t) =>
          t.project_id === id &&
          !t.transfer_ref &&
          t.txn_date >= period.from &&
          t.txn_date <= period.to,
      );
      return {
        in: rows
          .filter((t) => t.type === "Credit")
          .reduce((a, t) => a + t.amount, 0),
        out: rows
          .filter((t) => t.type === "Debit")
          .reduce((a, t) => a + t.amount, 0),
      };
    };

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 40;

    const heading = (title: string, atY: number) => {
      if (atY > pageH - 70) {
        doc.addPage();
        atY = 44;
      }
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(title), marginX, atY);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.8);
      doc.line(marginX, atY + 7, pageW - marginX, atY + 7);
      doc.setLineWidth(0.2);
      return atY + 24;
    };

    const newPageHeading = (title: string) => {
      doc.addPage();
      return heading(title, 44);
    };

    const table = (
      head: string[],
      body: any[][],
      startY: number,
      extra?: Record<string, any>,
    ) => {
      let endY = startY;
      let curPage = -1;

      autoTable(doc, {
        startY,
        head: [head.map(pdfSafe)],
        body: body.map((r) =>
          r.map((c) => (typeof c === "number" ? numFmt(c) : pdfSafe(c))),
        ),
        margin: { left: marginX, right: marginX },
        styles: {
          fontSize: 8,
          cellPadding: 4,
          overflow: "linebreak",
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: "bold",
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        didDrawCell: (data: any) => {
          const pn = data?.pageNumber ?? 1;
          if (pn !== curPage) {
            curPage = pn;
            endY = 0;
          }
          const bottom = (data?.cell?.y ?? 0) + (data?.cell?.height ?? 0);
          if (bottom > endY) endY = bottom;
        },
        ...extra,
      });

      return endY + 20;
    };

    const rightCols = (from: number, to: number) => {
      const cs: Record<number, any> = {};
      for (let i = from; i < to; i++) cs[i] = { halign: "right" };
      return cs;
    };

    // Cover band
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 90, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text("BuildPro - Dashboard Report", marginX, 48);
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(
      pdfSafe(`Financial year ${fyLabel(fy)}  |  ${period.from} to ${period.to}`),
      marginX,
      72,
    );

    // Info
    doc.setTextColor(15, 23, 42);
    let y = 118;
    const projLabel = pid
      ? `${projMap.get(pid)?.code ?? pid} - ${projMap.get(pid)?.name ?? ""}`
      : "All projects";
    doc.setFontSize(11);
    doc.text(pdfSafe(`Project filter: ${projLabel}`), marginX, y);
    y += 16;
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(`Generated: ${new Date().toLocaleString()}`), marginX, y);
    doc.setTextColor(15, 23, 42);
    y += 14;

    // 1 · Summary
    y = heading("Summary", y);
    y = table(
      ["KPI", "Value (Rs. where applicable)"],
      [
        ["Active sites", d.activeProjects],
        ["Total projects", d.sites.length],
        ["Billed (FY)", d.totals.income],
        ["Received (FY)", d.totals.received],
        ["Receivable", d.receivables.total],
        ["Payable", d.payables.total],
        ["Profit (FY)", d.totals.profit],
        ["Total actual cost", d.totals.actual],
      ],
      y,
      { columnStyles: rightCols(1, 2) },
    );

    y = heading("Client receivable ageing", y);
    y = table(
      ["Bucket", "Amount (Rs.)"],
      [
        ["Not yet due", d.receivables.current],
        ["1-30 days", d.receivables.d30],
        ["31-60 days", d.receivables.d60],
        ["61-90 days", d.receivables.d90],
        ["90+ days", d.receivables.d90p],
        ["Total", d.receivables.total],
      ],
      y,
      { columnStyles: rightCols(1, 2) },
    );

    y = heading("Vendor payable ageing", y);
    y = table(
      ["Bucket", "Amount (Rs.)"],
      [
        ["Not yet due", d.payables.current],
        ["1-30 days", d.payables.d30],
        ["31-60 days", d.payables.d60],
        ["61-90 days", d.payables.d90],
        ["90+ days", d.payables.d90p],
        ["Total", d.payables.total],
      ],
      y,
      { columnStyles: rightCols(1, 2) },
    );

    // 2 · Site-wise P&L
    y = newPageHeading("Site-wise P&L (financials)");
    y = table(
      [
        "Project", "Code", "Client", "Status", "Contract", "Billed",
        "Received", "Bank in", "Bank out", "Budget", "Actual cost",
        "Profit", "Margin %", "Variance",
      ],
      d.sites.map((s) => {
        const b = bankBy(s.id);
        return [
          s.name, s.code, s.client_name ?? "", s.status, s.contract_value,
          s.income, s.received, b.in, b.out, s.budget, s.actual, s.profit,
          s.income > 0 ? Number(s.margin.toFixed(2)) : "", s.variance,
        ];
      }),
      y,
      {
        styles: { fontSize: 7, cellPadding: 3, overflow: "linebreak" },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: "bold",
        },
        columnStyles: rightCols(4, 14),
      },
    );

    // 3 · Site-wise cost breakdown
    y = newPageHeading("Site-wise cost breakdown");
    y = table(
      [
        "Project", "Material", "Labour", "Subcontract", "Equipment",
        "Site exp.", "Vendor other", "Dept office", "Development",
        "CA exp.", "Maintenance",
      ],
      d.sites.map((s) => [
        s.name, s.material_cost, s.labour_cost, s.subcontract_cost,
        s.equipment_cost, s.site_expense_cost, s.vendor_other_cost,
        s.dept_cost, s.dev_cost, s.ca_cost, s.maint_cost,
      ]),
      y,
      { columnStyles: rightCols(1, 11) },
    );

    // 4 · Cost heads
    const costHeadRows: any[][] = [
      ["Material", d.sites.reduce((a, s) => a + s.material_cost, 0)],
      ["Labour", d.sites.reduce((a, s) => a + s.labour_cost, 0)],
      ["Subcontract", d.sites.reduce((a, s) => a + s.subcontract_cost, 0)],
      ["Equipment / JCB / transport", d.sites.reduce((a, s) => a + s.equipment_cost, 0)],
      ["Site expenses", d.sites.reduce((a, s) => a + s.site_expense_cost, 0)],
      ["Vendor bills (other)", d.sites.reduce((a, s) => a + s.vendor_other_cost, 0)],
      ["Departmental office expenses", d.sites.reduce((a, s) => a + s.dept_cost, 0)],
      ["Development expenses", d.sites.reduce((a, s) => a + s.dev_cost, 0)],
      ["CA expenses", d.sites.reduce((a, s) => a + s.ca_cost, 0)],
      ["Maintenance costs", d.sites.reduce((a, s) => a + s.maint_cost, 0)],
    ];
    if ((d.unassigned?.ca ?? 0) > 0) {
      costHeadRows.push(["CA expenses (no project)", d.unassigned.ca]);
    }
    if ((d.unassigned?.bills ?? 0) > 0) {
      costHeadRows.push(["Vendor bill lines with no project", d.unassigned.bills]);
    }
    costHeadRows.push(["Total actual cost", d.totals.actual]);

    y = newPageHeading("Cost heads (all projects)");
    y = table(["Cost head", "Amount (Rs.)"], costHeadRows, y, {
      columnStyles: rightCols(1, 2),
    });

    // 5 · Overdue
    y = newPageHeading("Overdue invoices and bills");
    y = table(
      ["Type", "Reference", "Party", "Due date", "Balance (Rs.)"],
      [
        ...d.overdueInvoices.map((i) => [
          "Invoice", i.inv_no, i.client_name ?? "", fmtDate(i.due_date), i.balance,
        ]),
        ...d.overdueBills.map((b) => [
          "Bill", b.bill_no, b.vendor_name, fmtDate(b.due_date), b.balance,
        ]),
      ],
      y,
      { columnStyles: rightCols(4, 5) },
    );

    // 6 · Low stock
    y = newPageHeading("Low stock (central store)");
    y = table(
      ["Material", "Unit", "Quantity", "Min stock"],
      d.low.map((m) => [m.name, m.unit, m.qty, m.min_stock]),
      y,
      { columnStyles: rightCols(2, 4) },
    );

    // 7 · Monthly series
    y = newPageHeading("Monthly billing, receipts and spend");
    y = table(
      ["Month", "Billed (Rs.)", "Received (Rs.)", "Spend (Rs.)"],
      d.series.map((m) => [m.month, m.billed, m.received, m.spend]),
      y,
      { columnStyles: rightCols(1, 4) },
    );

    // 8 · Stock balances
    y = newPageHeading("Stock balances by location and size");
    y = table(
      ["Material", "Unit", "Location", "Size (mm)", "Qty", "Value (Rs.)"],
      bal.map((b: any) => [
        matMap.get(b.material_id)?.name ?? b.material_id,
        matMap.get(b.material_id)?.unit ?? "",
        b.project_id ? (projMap.get(b.project_id)?.code ?? b.project_id) : "Central store",
        b.size_mm ?? "",
        b.qty,
        b.value,
      ]),
      y,
      { columnStyles: rightCols(4, 6) },
    );

    // 9 · Raw table dumps
    const DATA_SHEETS: { sheet: string; table: string }[] = [
      { sheet: "Projects", table: "projects" },
      { sheet: "Clients", table: "clients" },
      { sheet: "Vendors", table: "vendors" },
      { sheet: "Materials", table: "materials" },
      { sheet: "Invoices", table: "invoices" },
      { sheet: "Invoice lines", table: "invoice_lines" },
      { sheet: "Vendor bills", table: "bills" },
      { sheet: "Vendor bill lines", table: "bill_lines" },
      { sheet: "Invoice payments", table: "payments" },
      { sheet: "Bill payments", table: "bill_payments" },
      { sheet: "Stock payments", table: "stock_payments" },
      { sheet: "Stock movements", table: "stock_moves" },
      { sheet: "Bank transactions", table: "bank_transactions" },
      { sheet: "Documents", table: "documents" },
      { sheet: "Labour attendance", table: "attendance" },
      { sheet: "Labour bills", table: "labour_bills" },
      { sheet: "Expenses", table: "expenses" },
      { sheet: "Site expenses", table: "site_expenses" },
      { sheet: "BOQ", table: "boq" },
      { sheet: "BOQ items", table: "boq_items" },
      { sheet: "Subcontracts", table: "subcontracts" },
      { sheet: "Rate contracts", table: "rate_contracts" },
      { sheet: "CA expenses", table: "ca_expenses" },
      { sheet: "Users", table: "users" },
    ];

    for (const { sheet, table: tbl } of DATA_SHEETS) {
      const rows = await safeFind<any>(tbl);
      if (!rows.length) continue;

      const keys: string[] = [];
      const seen = new Set<string>();
      for (const r of rows) {
        for (const k of Object.keys(r ?? {})) {
          if (!seen.has(k)) {
            seen.add(k);
            keys.push(k);
          }
        }
      }
      const shown = rows.slice(0, RAW_ROW_CAP);
      const body = shown.map((r) =>
        keys.map((k) => {
          const v = r?.[k];
          if (v === null || v === undefined) return "";
          if (typeof v === "object") {
            try {
              return JSON.stringify(v);
            } catch {
              return String(v);
            }
          }
          return v;
        }),
      );

      y = newPageHeading(
        `Raw table: ${sheet}  (${rows.length} rows, showing first ${shown.length})`,
      );
      y = table(keys, body, y, {
        styles: {
          fontSize: 6,
          cellPadding: 2,
          overflow: "linebreak",
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontSize: 6,
          fontStyle: "bold",
        },
      });
    }

    // Page numbers
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text("BuildPro", marginX, pageH - 16);
      doc.text(`Page ${i} of ${total}`, pageW - marginX, pageH - 16, {
        align: "right",
      });
    }

    const buf = doc.output("arraybuffer") as ArrayBuffer;
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `buildpro-report-FY${fyLabel(fy)}${
      pid ? `-project-${pid}` : ""
    }-${dateStr}.pdf`;

    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    console.error("Dashboard PDF export error:", err);
    return new Response(`PDF export failed: ${err?.message ?? String(err)}`, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}