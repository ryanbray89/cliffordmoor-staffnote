import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FireCheckForm } from "@/components/fire-check-form";
import { Shell } from "@/components/shell";
import { clearStaff } from "@/lib/actions";
import { openBook } from "@/lib/book";
import {
  FIRE_CHECK_ITEMS,
  fireCheckLoggedThisWeek,
  fireCheckSummary,
  type FireCheck,
} from "@/lib/fire-check";
import { getCurrentStaff } from "@/lib/session";
import { formatCsvDate, londonToday, shiftCivilDate } from "@/lib/time";

export const metadata: Metadata = { title: "Fire Check" };

export default async function FireCheckPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/?needName=1");

  const params = await searchParams;
  const saved = params.saved === "1" || (Array.isArray(params.saved) && params.saved[0] === "1");
  const book = await openBook();
  const today = londonToday();
  let checks: FireCheck[] = [];
  let loadError = "";
  if (book.ok) {
    try {
      checks = await book.store.listFireChecks();
    } catch (error) {
      loadError = error instanceof Error ? error.message : "The fire check log could not be opened.";
    }
  }
  const last = checks[0];
  const thisWeek = fireCheckLoggedThisWeek(checks, today);

  return (
    <Shell>
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex h-11 items-center gap-1 text-base font-semibold">
          <ChevronLeft className="size-5" />
          Staff Note
        </Link>
        <form action={clearStaff}>
          <button type="submit" className="h-11 text-sm font-semibold underline underline-offset-4">
            Not {staff.name}?
          </button>
        </form>
      </div>
      <h1 className="font-heading text-3xl tracking-tight">Fire Check</h1>
      <p className="mt-2 mb-6 text-base text-muted-foreground">
        Weekly check for the kennels, cattery, and grooming salon.
      </p>
      {!book.ok ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {book.message}
        </p>
      ) : loadError ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {loadError}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {saved ? (
            <p role="status" className="rounded-2xl bg-accent px-4 py-3 text-base font-medium text-accent-foreground">
              Saved. This week&apos;s fire check is in the log.
            </p>
          ) : null}
          {last ? (
            <p className="rounded-2xl bg-card px-4 py-3 text-base font-medium ring-1 ring-border">
              {fireCheckSummary(last)}
            </p>
          ) : null}
          {!thisWeek ? (
            <p role="status" className="rounded-2xl bg-straw px-4 py-3 text-base">
              No fire check has been logged yet this week.
            </p>
          ) : null}

          <FireCheckForm today={today} minDate={shiftCivilDate(today, -14)} staffName={staff.name} />

          <section className="flex flex-col gap-3" aria-label="Recent fire checks">
            <h2 className="font-heading text-2xl">Recent checks</h2>
            {checks.length === 0 ? (
              <p className="text-base text-muted-foreground">Nothing logged yet.</p>
            ) : (
              checks.slice(0, 6).map((check) => (
                <article key={check.id} className="rounded-2xl bg-card px-4 py-4 shadow-sm ring-1 ring-border">
                  <p className="text-lg font-semibold">
                    {formatCsvDate(check.checkDate)} · {check.checkedBy}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{check.followUpStatus}</p>
                  <ul className="mt-3 flex flex-col gap-1 text-sm">
                    {FIRE_CHECK_ITEMS.map((item) => (
                      <li key={item.key}>
                        {item.label} <span className="font-semibold">{check[item.key]}</span>
                      </li>
                    ))}
                  </ul>
                  {check.issuesAndActions ? (
                    <p className="mt-2 whitespace-pre-wrap text-base">{check.issuesAndActions}</p>
                  ) : null}
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </Shell>
  );
}
