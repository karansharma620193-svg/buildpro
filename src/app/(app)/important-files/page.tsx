import { Download } from "lucide-react";
import { ActionForm, DeleteButton } from "@/components/forms";
import {
  Card,
  Empty,
  Field,
  FilterBar,
  PageHeader,
  SelectField,
} from "@/components/ui";
import {
  deleteImportantFile,
  uploadImportantFile,
} from "@/lib/actions/importantFiles";
import { find } from "@/lib/db";
import { projectOptions } from "@/lib/queries";
import { fmtDate, today } from "@/lib/utils";

export const metadata = { title: "Important file upload" };
const CATEGORIES = [
  "Agreement",
  "Work order",
  "Tender document",
  "Licence / registration",
  "GST / PAN / tax",
  "Insurance",
  "Bank / loan",
  "Drawing / plan",
  "Letter / notice",
  "Other",
];

export default async function ImportantFilesPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const projects = await projectOptions();
  const pmap = new Map(projects.map((p) => [p.id, p]));
  const docs = (await find<any>("documents", { kind: "IMPORTANT" }))
    .filter(
      (d) =>
        (!projectId || d.project_id === projectId) &&
        (!sp.category || d.category === sp.category),
    )
    .sort(
      (a, b) =>
        String(b.doc_date ?? b.created_at).localeCompare(
          String(a.doc_date ?? a.created_at),
        ) || b.id - a.id,
    );
  const kb = (n: number) =>
    n > 1048576
      ? (n / 1048576).toFixed(1) + " MB"
      : Math.max(1, Math.round(n / 1024)) + " KB";
  const catOpts = CATEGORIES.map((c) => ({ value: c, label: c }));
  return (
    <>
      <PageHeader
        title="Important file upload section"
        subtitle="Keep agreements, work orders, licences, letters and other important papers here (PDF / JPG / PNG, up to 8 MB each)."
      />
      <Card title="Upload a file" className="mb-6">
        <ActionForm
          action={uploadImportantFile}
          submitLabel="Upload file"
          resetOnSuccess
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label="File name / title"
              name="title"
              required
              className="lg:col-span-2"
            />
            <SelectField
              label="Category"
              name="category"
              options={catOpts}
              defaultValue="Other"
            />
            <Field
              label="Date"
              name="doc_date"
              type="date"
              defaultValue={today()}
            />
            <SelectField
              label="Project (optional)"
              name="project_id"
              placeholder="— No project —"
              defaultValue={projectId ?? ""}
              options={projects.map((p) => ({
                value: p.id,
                label: `${p.code} · ${p.name}`,
              }))}
              className="lg:col-span-2"
            />
            <label className="block lg:col-span-2">
              <span className="label">File (PDF / JPG / image) *</span>
              <input
                type="file"
                name="file"
                required
                accept="application/pdf,image/*"
                className="input"
              />
            </label>
            <Field label="Remarks" name="remarks" className="lg:col-span-4" />
          </div>
        </ActionForm>
      </Card>
      <FilterBar reset="/important-files">
        <SelectField
          label="Project"
          name="project"
          placeholder="All projects"
          defaultValue={projectId ?? ""}
          options={projects.map((p) => ({ value: p.id, label: p.code }))}
        />
        <SelectField
          label="Category"
          name="category"
          placeholder="All categories"
          defaultValue={sp.category ?? ""}
          options={catOpts}
        />
      </FilterBar>
      <Card title="Uploaded files" pad={false}>
        {docs.length === 0 ? (
          <Empty>No important files uploaded yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>File</th>
                  <th>Category</th>
                  <th>Project</th>
                  <th>Remarks</th>
                  <th className="num">Size</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap">
                      {d.doc_date
                        ? fmtDate(d.doc_date)
                        : fmtDate(String(d.created_at).slice(0, 10))}
                    </td>
                    <td className="font-medium">
                      {d.title || d.original_name}
                      <div className="text-xs text-slate-400">
                        {d.original_name}
                      </div>
                    </td>
                    <td>{d.category ?? "—"}</td>
                    <td>
                      {d.project_id ? (
                        <>
                          {pmap.get(d.project_id)?.code}
                          <div className="text-xs text-slate-500">
                            {pmap.get(d.project_id)?.name}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="text-xs text-slate-500">
                      {d.remarks ?? ""}
                    </td>
                    <td className="num">{kb(d.size)}</td>
                    <td className="whitespace-nowrap text-right">
                      <a
                        href={`/api/files/${d.id}`}
                        target="_blank"
                        className="link mr-3 text-xs"
                      >
                        <Download className="mr-1 inline h-3 w-3" />
                        Open
                      </a>
                      <DeleteButton
                        action={deleteImportantFile}
                        id={d.id}
                        message="Delete this file?"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
