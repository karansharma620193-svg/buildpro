// Departmental office expenses and CA expenses. Helper constants live here because 'use server' files may export only async functions.
export const DEPT_HEADS = [
  { key: 'agreement', label: 'Agreement Expenses' },
  { key: 'office', label: 'Office Expenses' },
  { key: 'je', label: 'JE Expenses' },
  { key: 'sdo', label: 'SDO Expenses' },
  { key: 'executive', label: 'Executive Expenses' },
  { key: 'executive_engineer', label: 'Executive Engineer' },
  { key: 'executive_officer', label: 'Executive Officer' },
  { key: 'chairman', label: 'Chairman' },
  { key: 'ward_parshad', label: 'Ward Parshad' },
  { key: 'other', label: 'Other 1' },
  { key: 'other2', label: 'Other 2' },
  { key: 'other3', label: 'Other 3' },
  { key: 'other4', label: 'Other 4' },
] as const;
export const isOtherHead = (key: string) => key.startsWith('other');
export type DeptRow = { key: string; label: string; pct: number; amount: number; person: string | null; where: string | null; advance?: number; advance_date?: string | null };

/** CA services, in the order of the client's sheet (ITR appears twice there). The last row of the form is a free "Other" line. */
export const CA_SERVICES = [
  { key: 'audit_ind', label: 'Audit - Individual' },
  { key: 'itr', label: 'ITR' },
  { key: 'company_audit', label: 'Company Audit' },
  { key: 'roc', label: 'ROC' },
  { key: 'itr2', label: 'ITR' },
  { key: 'turnover', label: 'Turnover Certificate' },
] as const;
export type CaRow = { key: string; label: string; amount: number; pct: number; remark: string | null };

export const CA_WORK = ['Audit', 'GST return / filing', 'Income tax / TDS', 'ROC / company matters', 'Consultancy', 'Registration / licence', 'Other'] as const;

export const DEV_HEADS = ['Site development', 'Land levelling / filling', 'Approach road', 'Boundary wall / fencing', 'Temporary electricity', 'Temporary water', 'Site office / shed', 'Other'] as const;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Amount of a head = its % of the estimate cost value. */
export const pctAmount = (estimate: number, pct: number) => r2(((estimate || 0) * (pct || 0)) / 100);
/** Percentage that an amount is of the estimate cost value. */
export const amountPct = (estimate: number, amount: number) => (estimate > 0 ? Math.round(((amount || 0) / estimate) * 10000) / 100 : 0);

/** Estimate cost value to start from for a project: the linked tender's estimate, else the contract value. */
export function estimateFor(project: any, tenders: any[]): number {
  const t = tenders.find((x) => x.project_id === project.id && x.estimated_cost > 0);
  return t?.estimated_cost ?? project.contract_value ?? 0;
}