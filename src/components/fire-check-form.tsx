"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { FIRE_CHECK_ITEMS, type FireCheckItemKey, type FireCheckResult } from "@/lib/fire-check";
import { formatCsvDate, isIsoDate } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const selectClass = "h-14 rounded-2xl border border-input bg-card px-3 text-lg";

const emptyResults = {
  kennelsCatteryDetectors: "",
  groomingDetectors: "",
  fireExitsClear: "",
  extinguishersOk: "",
  heatLampGuardsIntact: "",
} as Record<FireCheckItemKey, FireCheckResult | "">;

const MONTHS = [
  ["01", "01 Jan"],
  ["02", "02 Feb"],
  ["03", "03 Mar"],
  ["04", "04 Apr"],
  ["05", "05 May"],
  ["06", "06 Jun"],
  ["07", "07 Jul"],
  ["08", "08 Aug"],
  ["09", "09 Sep"],
  ["10", "10 Oct"],
  ["11", "11 Nov"],
  ["12", "12 Dec"],
] as const;

function parts(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return { year, month, day };
}

function daysInMonth(year: string, month: string): number {
  return new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
}

export function FireCheckForm({ today, minDate, staffName }: { today: string; minDate: string; staffName: string }) {
  const router = useRouter();
  const [checkDate, setCheckDate] = useState(today);
  const [results, setResults] = useState(emptyResults);
  const [issues, setIssues] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const dateParts = parts(checkDate);
  const years = Array.from(new Set([parts(minDate).year, parts(today).year]));

  const anyFail = useMemo(
    () => FIRE_CHECK_ITEMS.some((item) => results[item.key] === "Fail"),
    [results],
  );

  function setDatePart(next: { year?: string; month?: string; day?: string }) {
    const year = next.year ?? dateParts.year;
    const month = next.month ?? dateParts.month;
    const maxDay = daysInMonth(year, month);
    const dayNumber = Math.min(Number(next.day ?? dateParts.day), maxDay);
    const day = String(dayNumber).padStart(2, "0");
    const iso = `${year}-${month}-${day}`;
    if (!isIsoDate(iso)) return;
    if (iso < minDate) {
      setCheckDate(minDate);
      return;
    }
    if (iso > today) {
      setCheckDate(today);
      return;
    }
    setCheckDate(iso);
  }

  function resetForm() {
    setCheckDate(today);
    setResults(emptyResults);
    setIssues("");
    setError(null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const missing = FIRE_CHECK_ITEMS.find((item) => results[item.key] !== "Pass" && results[item.key] !== "Fail");
    if (missing) {
      setError(`Mark Pass or Fail for: ${missing.label}`);
      return;
    }
    if (anyFail && issues.trim().length === 0) {
      setError("Write what failed and what you did about it.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/fire-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkDate,
          issuesAndActions: issues,
          ...results,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Could not save that just now. Try again.");
        return;
      }
      resetForm();
      router.push("/fire-check?saved=1");
      router.refresh();
    } catch {
      setError("Could not save that just now. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <p className="rounded-2xl bg-card px-4 py-3 text-base ring-1 ring-border">
        Checking as <span className="font-semibold">{staffName}</span>
      </p>

      <div className="flex flex-col gap-2">
        <Label className="text-base">Date</Label>
        <p className="text-2xl font-semibold tracking-tight">{formatCsvDate(checkDate)}</p>
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Day
            <select
              aria-label="Day"
              value={dateParts.day}
              onChange={(event) => setDatePart({ day: event.target.value })}
              className={`${selectClass} w-full min-w-0`}
            >
              {Array.from({ length: daysInMonth(dateParts.year, dateParts.month) }, (_, index) => {
                const day = String(index + 1).padStart(2, "0");
                return (
                  <option key={day} value={day}>
                    {day}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Month
            <select
              aria-label="Month"
              value={dateParts.month}
              onChange={(event) => setDatePart({ month: event.target.value })}
              className={`${selectClass} w-full min-w-0`}
            >
              {MONTHS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Year
            <select
              aria-label="Year"
              value={dateParts.year}
              onChange={(event) => setDatePart({ year: event.target.value })}
              className={`${selectClass} w-full min-w-0`}
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm text-muted-foreground">Day, month, then year. Defaults to today in the UK.</p>
      </div>

      {FIRE_CHECK_ITEMS.map((item) => (
        <fieldset key={item.key} className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
          <legend className="px-1 text-sm font-semibold text-muted-foreground">{item.area}</legend>
          <p className="text-lg font-semibold leading-snug">{item.label}</p>
          <div className="grid grid-cols-2 gap-3">
            {(["Pass", "Fail"] as const).map((value) => {
              const pressed = results[item.key] === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setResults((current) => ({ ...current, [item.key]: value }))}
                  className={cn(
                    "h-16 rounded-2xl text-lg font-semibold",
                    pressed && value === "Pass" && "bg-primary text-primary-foreground",
                    pressed && value === "Fail" && "bg-destructive text-white",
                    !pressed && "bg-background text-foreground ring-1 ring-border",
                  )}
                >
                  {value}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-col gap-2">
        <Label htmlFor="issuesAndActions" className="text-base">
          Issues Found & Action Taken
        </Label>
        <Textarea
          id="issuesAndActions"
          name="issuesAndActions"
          value={issues}
          onChange={(event) => setIssues(event.target.value)}
          maxLength={2000}
          placeholder={anyFail ? "What failed, and what did you do?" : "Anything that needs a follow-up"}
          className="min-h-32 rounded-2xl bg-card px-4 py-3 text-lg md:text-lg"
        />
        <p className="text-sm text-muted-foreground">
          {anyFail ? "Required because something is marked Fail." : "Leave blank if everything passed."}
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="h-14 w-full rounded-2xl text-base font-semibold">
        {pending ? "Saving…" : "Save fire check"}
      </Button>
    </form>
  );
}
