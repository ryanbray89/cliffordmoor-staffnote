import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccidentForm } from "@/components/accident-form";
import { Shell } from "@/components/shell";
import { clearStaff } from "@/lib/actions";
import { openBook } from "@/lib/book";
import { getCurrentStaff } from "@/lib/session";
import { isOtherStaff } from "@/lib/staff";
import { londonTime, londonToday, shiftCivilDate } from "@/lib/time";

export const metadata: Metadata = { title: "Accident / Near-Miss" };

export default async function AccidentsPage() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/?needName=1");

  const book = await openBook();
  const today = londonToday();
  let loadError = "";
  if (book.ok) {
    try {
      await book.store.probeAccidents();
    } catch (error) {
      loadError = error instanceof Error ? error.message : "The accident book could not be opened.";
    }
  }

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
      <h1 className="font-heading text-3xl tracking-tight">Accident / Near-Miss</h1>
      <p className="mt-2 mb-6 text-base text-muted-foreground">
        Report what happened. The office keeps the accident book. Past records are not shown here.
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
        <AccidentForm
          today={today}
          nowTime={londonTime()}
          minDate={shiftCivilDate(today, -31)}
          staffName={staff.name}
          otherStaff={isOtherStaff(staff.name)}
        />
      )}
    </Shell>
  );
}
