import Link from "next/link";
import PhoneAttendance from "@/components/PhoneAttendance";
import { requireUser } from "@/lib/auth";
import { find } from "@/lib/db";
import { projectOptions } from "@/lib/queries";
import { healSalaries } from "@/lib/salary";
import { amt, today } from "@/lib/utils";

export const metadata = { title: "Attendance" };

/** Phone-friendly attendance for site supervisors (and anyone else): pick the site and day, tap P / H / A, save. */
export default async function PhoneAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; project?: string }>;
}) {
  const me = await requireUser();
  const sp = await searchParams;
  await healSalaries();
  const date =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();
  const projects = await projectOptions(true);
  const projectId =
    projects.find((p) => p.id === Number(sp.project))?.id ??
    projects[0]?.id ??
    0;
  const [workers, existing] = await Promise.all([
    find<any>("workers", { active: 1 }),
    find<any>("attendance", { att_date: date }),
  ]);
  const byW = new Map(existing.map((a) => [a.worker_id, a]));
  const list = workers
    .sort((x, y) => x.name.localeCompare(y.name))
    .map((w) => {
      const a = byW.get(w.id);
      return {
        id: w.id,
        name: w.name,
        trade: w.trade ?? "",
        pay:
          w.pay_type === "SALARY"
            ? `${amt(w.monthly_salary)}/month`
            : `${amt(w.daily_wage)}/day`,
        status: a?.status ?? "",
        ot: a?.ot_hours ?? 0,
        elsewhere: !!a && a.project_id !== projectId,
      };
    });

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Attendance</h1>
        {me.role !== "supervisor" && (
          <Link href="/labour" className="link text-sm">
            Full Labour page
          </Link>
        )}
      </div>
      {me.role === "viewer" && (
        <div className="alert-error mb-3">
          Your account is read-only, so attendance cannot be saved.
        </div>
      )}
      {projects.length === 0 ? (
        <div className="card p-5 text-sm text-slate-600">
          No active project yet. Ask the office to create one.
        </div>
      ) : list.length === 0 ? (
        <div className="card p-5 text-sm text-slate-600">
          No workers yet. Ask the office to add workers.
        </div>
      ) : (
        <PhoneAttendance
          key={`${date}-${projectId}`}
          date={date}
          projectId={projectId}
          projects={projects.map((p) => ({
            id: p.id,
            label: `${p.code} · ${p.name}`,
          }))}
          workers={list}
        />
      )}
    </>
  );
}
