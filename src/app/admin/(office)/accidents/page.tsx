import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccidentDeleteButton } from "@/components/accident-delete-button";
import { PrintButton } from "@/components/print-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateAccidentOffice } from "@/lib/actions";
import {
  ACCIDENT_CSV_HEADERS,
  ACCIDENT_STATUSES,
  RIDDOR_OPTIONS,
  accidentNeedsUrgentReview,
  type Accident,
} from "@/lib/accidents";
import { openBook } from "@/lib/book";
import { isAdmin } from "@/lib/session";
import { formatCsvDate } from "@/lib/time";

export const metadata: Metadata = { title: "Accident Book" };

function rowClass(record: Accident): string {
  if (record.hospitalGp === "Yes" || record.hospitalGp === "May Attend") {
    return "bg-destructive/10";
  }
  if (record.riddorReportable === "Yes" || record.riddorReportable === "TBC" || record.status === "Follow-up Needed") {
    return "bg-straw";
  }
  return "";
}

export default async function OfficeAccidentsPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  const book = await openBook();
  if (!book.ok) return null;

  let records: Accident[] = [];
  let loadError = "";
  try {
    records = await book.store.listAccidents();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "The accident book could not be opened.";
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl tracking-tight">Accident Book</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Office-only log of accidents and near-misses. Print this for an HSE or council inspection.
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a
            href="/api/admin/accidents/export"
            className={buttonVariants({ variant: "outline", className: "h-11 rounded-full px-4" })}
          >
            Download CSV
          </a>
          <PrintButton label="Print log" />
        </div>
      </div>

      {loadError ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {loadError}
        </p>
      ) : records.length === 0 ? (
        <p className="rounded-2xl bg-card px-5 py-8 text-center text-base text-muted-foreground ring-1 ring-border">
          No accidents or near-misses logged yet.
        </p>
      ) : (
        <>
          <p className="no-print text-sm text-muted-foreground">Swipe the table sideways to see every column, including Status.</p>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-border print:overflow-visible print:ring-0">
            <table className="min-w-max w-full border-collapse text-left">
              <caption className="sr-only">Accident and near-miss book</caption>
              <thead>
                <tr className="border-b border-border bg-secondary/60">
                  {ACCIDENT_CSV_HEADERS.map((header) => (
                    <th key={header} className="px-2 py-3 text-[11px] leading-snug font-semibold tracking-wide uppercase">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id} className={`border-b border-border align-top last:border-b-0 ${rowClass(record)}`}>
                    <td className="px-2 py-3 text-sm font-semibold whitespace-nowrap">{record.refNumber}</td>
                    <td className="px-2 py-3 text-sm whitespace-nowrap">{formatCsvDate(record.incidentDate)}</td>
                    <td className="px-2 py-3 text-sm whitespace-nowrap">{record.incidentTime}</td>
                    <td className="px-2 py-3 text-sm">{record.incidentType}</td>
                    <td className="px-2 py-3 text-sm">{record.injuredPerson}</td>
                    <td className="px-2 py-3 text-sm">{record.personRole}</td>
                    <td className="px-2 py-3 text-sm">{record.location}</td>
                    <td className="max-w-48 px-2 py-3 text-sm whitespace-pre-wrap">{record.description}</td>
                    <td className="max-w-40 px-2 py-3 text-sm whitespace-pre-wrap">{record.injuryDetails || "—"}</td>
                    <td className="max-w-40 px-2 py-3 text-sm whitespace-pre-wrap">{record.firstAid || "—"}</td>
                    <td className="px-2 py-3 text-sm font-semibold whitespace-nowrap">{record.hospitalGp}</td>
                    <td className="px-2 py-3 text-sm font-semibold whitespace-nowrap">{record.riddorReportable}</td>
                    <td className="px-2 py-3 text-sm whitespace-nowrap">{record.riddorReportedDate}</td>
                    <td className="max-w-40 px-2 py-3 text-sm whitespace-pre-wrap">{record.correctiveAction || "—"}</td>
                    <td className="px-2 py-3 text-sm">{record.loggedBy}</td>
                    <td className="px-2 py-3 text-sm font-semibold whitespace-nowrap">{record.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="no-print flex flex-col gap-4" aria-label="Office review">
            <h2 className="font-heading text-2xl">Office review</h2>
            {records.map((record) => (
              <article
                key={record.id}
                className={`rounded-2xl bg-card p-4 ring-1 ring-border ${
                  accidentNeedsUrgentReview(record) ? "ring-destructive/40" : ""
                }`}
              >
                <p className="text-base font-semibold">
                  {record.refNumber} · {formatCsvDate(record.incidentDate)} {record.incidentTime} · {record.injuredPerson}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {record.incidentType} · {record.location} · Logged by {record.loggedBy}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-base">{record.description}</p>
                {record.injuryDetails ? (
                  <p className="mt-2 whitespace-pre-wrap text-sm">Injury: {record.injuryDetails}</p>
                ) : null}
                <form
                  key={`${record.id}-${record.riddorReportable}-${record.riddorReportedDate}-${record.status}-${record.correctiveAction}`}
                  action={updateAccidentOffice}
                  className="mt-3 flex flex-col gap-3"
                >
                  <input type="hidden" name="id" value={record.id} />
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    RIDDOR Reportable?
                    <select
                      name="riddorReportable"
                      defaultValue={record.riddorReportable}
                      className="h-12 rounded-2xl border border-input bg-background px-3 text-base"
                    >
                      {RIDDOR_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    RIDDOR Reported Date
                    <Input
                      name="riddorReportedDate"
                      defaultValue={record.riddorReportedDate}
                      placeholder="dd/mm/yyyy or N/A"
                      className="h-12 rounded-2xl bg-background px-3 text-base md:text-base"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Immediate Corrective Action
                    <Textarea
                      name="correctiveAction"
                      defaultValue={record.correctiveAction}
                      maxLength={2000}
                      className="min-h-24 rounded-2xl bg-background px-4 py-3 text-base"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Status
                    <select
                      name="status"
                      defaultValue={record.status}
                      className="h-12 rounded-2xl border border-input bg-background px-3 text-base"
                    >
                      {ACCIDENT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit" className="h-12 rounded-2xl text-base">
                    Save review
                  </Button>
                </form>
                <div className="mt-3">
                  <AccidentDeleteButton id={record.id} refNumber={record.refNumber} />
                </div>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
