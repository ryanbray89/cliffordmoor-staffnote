import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteFireCheck, updateFireCheckFollowUp } from "@/lib/actions";
import { openBook } from "@/lib/book";
import { FIRE_CHECK_CSV_HEADERS, FIRE_CHECK_ITEMS, FOLLOW_UP_STATUSES, type FireCheck } from "@/lib/fire-check";
import { isAdmin } from "@/lib/session";
import { formatCsvDate } from "@/lib/time";

export const metadata: Metadata = { title: "Fire Check Log" };

function ResultCell({ value }: { value: FireCheck[keyof FireCheck] }) {
  const fail = value === "Fail";
  return (
    <td className={`px-2 py-3 text-sm font-semibold ${fail ? "text-destructive" : ""}`}>{String(value)}</td>
  );
}

export default async function OfficeFireCheckPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  const book = await openBook();
  if (!book.ok) return null;

  let checks: FireCheck[] = [];
  let loadError = "";
  try {
    checks = await book.store.listFireChecks();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "The fire check log could not be opened.";
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl tracking-tight">Fire Check Log</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Weekly kennels, cattery, and grooming salon checks. Print this for a fire safety inspection.
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a href="/api/admin/fire-checks/export" className={buttonVariants({ variant: "outline", className: "h-11 rounded-full px-4" })}>
            Download CSV
          </a>
          <PrintButton label="Print log" />
        </div>
      </div>

      {loadError ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {loadError}
        </p>
      ) : checks.length === 0 ? (
        <p className="rounded-2xl bg-card px-5 py-8 text-center text-base text-muted-foreground ring-1 ring-border">
          No fire checks logged yet.
        </p>
      ) : (
        <>
          <p className="no-print text-sm text-muted-foreground sm:hidden">Swipe the table sideways to see every column.</p>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-border print:overflow-visible print:ring-0">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Weekly fire check log</caption>
              <thead>
                <tr className="border-b border-border bg-secondary/60">
                  {FIRE_CHECK_CSV_HEADERS.map((header) => (
                    <th key={header} className="px-2 py-3 text-[11px] leading-snug font-semibold tracking-wide uppercase">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {checks.map((check) => (
                  <tr key={check.id} className="border-b border-border align-top last:border-b-0">
                    <td className="px-2 py-3 text-sm whitespace-nowrap">{formatCsvDate(check.checkDate)}</td>
                    <td className="px-2 py-3 text-sm">{check.checkedBy}</td>
                    {FIRE_CHECK_ITEMS.map((item) => (
                      <ResultCell key={item.key} value={check[item.key]} />
                    ))}
                    <td className="max-w-48 px-2 py-3 text-sm whitespace-pre-wrap">{check.issuesAndActions || "—"}</td>
                    <td className="px-2 py-3 text-sm font-semibold whitespace-nowrap">{check.followUpStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="no-print flex flex-col gap-4" aria-label="Update follow-up">
            <h2 className="font-heading text-2xl">Follow-up</h2>
            {checks.map((check) => (
              <article key={check.id} className="rounded-2xl bg-card p-4 ring-1 ring-border">
                <p className="text-base font-semibold">
                  {formatCsvDate(check.checkDate)} · {check.checkedBy} · {check.followUpStatus}
                </p>
                <form
                  key={`${check.id}-${check.followUpStatus}-${check.issuesAndActions}`}
                  action={updateFireCheckFollowUp}
                  className="mt-3 flex flex-col gap-3"
                >
                  <input type="hidden" name="id" value={check.id} />
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Follow-up status
                    <select
                      name="followUpStatus"
                      defaultValue={check.followUpStatus}
                      className="h-12 rounded-2xl border border-input bg-background px-3 text-base"
                    >
                      {FOLLOW_UP_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Issues Found & Action Taken
                    <Textarea
                      name="issuesAndActions"
                      defaultValue={check.issuesAndActions}
                      maxLength={2000}
                      className="min-h-24 rounded-2xl bg-background px-4 py-3 text-base"
                    />
                  </label>
                  <Button type="submit" className="h-12 rounded-2xl text-base">
                    Save follow-up
                  </Button>
                </form>
                <form action={deleteFireCheck} className="mt-3">
                  <input type="hidden" name="id" value={check.id} />
                  <Button type="submit" variant="outline" className="h-12 w-full rounded-2xl text-base">
                    Delete this entry
                  </Button>
                </form>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
