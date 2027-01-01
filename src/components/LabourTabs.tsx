import { Pill } from "@/components/ui";

export default function LabourTabs({
  active,
}: {
  active: "attendance" | "phone" | "register" | "workers" | "wages" | "salary";
}) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      <Pill href="/labour" active={active === "attendance"}>
        Daily attendance
      </Pill>
      <Pill href="/attendance" active={active === "phone"}>
        Phone attendance
      </Pill>
      <Pill href="/labour/register" active={active === "register"}>
        Monthly register
      </Pill>
      <Pill href="/labour/wages" active={active === "wages"}>
        Advances & wage payments
      </Pill>
      <Pill href="/labour/salary" active={active === "salary"}>
        Salary table
      </Pill>
      <Pill href="/labour/workers" active={active === "workers"}>
        Workers
      </Pill>
    </div>
  );
}
