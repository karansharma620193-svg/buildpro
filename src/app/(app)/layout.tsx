import { LogOut } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { getCompany } from "@/lib/queries";
import { logout } from "@/lib/actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, company] = await Promise.all([requireUser(), getCompany()]);
  if (user.role === "supervisor") {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="sticky top-0 z-20 flex items-center gap-3 bg-slate-900 px-4 py-3 text-white">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{company.name}</div>
            <div className="text-xs text-slate-400">
              {user.name} · Site supervisor
            </div>
          </div>
          <form action={logout}>
            <button
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-2 text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </form>
        </header>
        <main className="mx-auto max-w-2xl p-3 sm:p-5">{children}</main>
      </div>
    );
  }
  return (
    <div className="min-h-screen">
      <Sidebar
        company={company.name}
        footer={
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-sm font-bold text-amber-300">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">
                {user.name}
              </div>
              <div className="text-xs capitalize text-slate-400">
                {user.role}
              </div>
            </div>
            <form action={logout}>
              <button
                title="Sign out"
                aria-label="Sign out"
                className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        }
      />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
