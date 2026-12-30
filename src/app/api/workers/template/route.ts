import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const CSV = [
  'name,trade,pay_type,daily_wage,monthly_salary,ot_rate,phone,joined_on,project_code',
  'Ramesh Kumar,Mason,DAILY,800,,100,9876543210,2026-01-05,',
  'Sunita Devi,Helper,DAILY,500,,60,9876500000,2026-01-05,',
  'Anil Singh,Supervisor,SALARY,,18000,0,9812345678,2026-01-01,',
].join('\r\n') + '\r\n';

export async function GET() {
  return new NextResponse(CSV, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="workers-template.csv"' },
  });
}