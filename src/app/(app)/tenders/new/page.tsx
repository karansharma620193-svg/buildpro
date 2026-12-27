import TenderForm from "@/components/TenderForm";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "New tender" };
export default function NewTender() {
  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            New tender{" "}
            <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-3xl font-extrabold text-amber-300">
              L1
            </span>
          </span>
        }
        subtitle="Enter the tender details and the security money, then add bidders to see the L1 ranking."
      />
      <Card>
        <TenderForm />
      </Card>
    </>
  );
}
