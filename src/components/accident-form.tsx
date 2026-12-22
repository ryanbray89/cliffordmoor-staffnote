"use client";

import Link from "next/link";
import { useState } from "react";

import { ChoiceChip } from "@/components/choice-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  HOSPITAL_GP_OPTIONS,
  INCIDENT_TYPES,
  LOCATION_PRESETS,
  PERSON_ROLES,
  type HospitalGp,
  type IncidentType,
  type PersonRole,
} from "@/lib/accidents";
import { isOtherStaff } from "@/lib/staff";
import { formatCsvDate, isIsoDate } from "@/lib/time";
import { cn } from "@/lib/utils";

const selectClass = "h-14 rounded-2xl border border-input bg-card px-3 text-lg";
const fieldClass = "h-14 rounded-2xl bg-card px-4 text-lg md:text-lg";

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

export function AccidentForm({
  today,
  nowTime,
  minDate,
  staffName,
  otherStaff = false,
}: {
  today: string;
  nowTime: string;
  minDate: string;
  staffName: string;
  otherStaff?: boolean;
}) {
  const covering = otherStaff || isOtherStaff(staffName);
  const defaultInjuredPerson = covering ? "" : staffName;
  const [incidentDate, setIncidentDate] = useState(today);
  const [incidentTime, setIncidentTime] = useState(nowTime);
  const [incidentType, setIncidentType] = useState<IncidentType | "">("");
  const [injuredPerson, setInjuredPerson] = useState(defaultInjuredPerson);
  const [personRole, setPersonRole] = useState<PersonRole>("Staff");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [injuryDetails, setInjuryDetails] = useState("");
  const [firstAid, setFirstAid] = useState("");
  const [hospitalGp, setHospitalGp] = useState<HospitalGp>("No");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [savedRef, setSavedRef] = useState<string | null>(null);
  const dateParts = parts(incidentDate);
  const years = Array.from(new Set([parts(minDate).year, parts(today).year]));
  const [hour, minute] = incidentTime.split(":");
  const nearMiss = incidentType === "Near-Miss";

  function setDatePart(next: { year?: string; month?: string; day?: string }) {
    const year = next.year ?? dateParts.year;
    const month = next.month ?? dateParts.month;
    const maxDay = daysInMonth(year, month);
    const dayNumber = Math.min(Number(next.day ?? dateParts.day), maxDay);
    const day = String(dayNumber).padStart(2, "0");
    const iso = `${year}-${month}-${day}`;
    if (!isIsoDate(iso)) return;
    if (iso < minDate) {
      setIncidentDate(minDate);
      return;
    }
    if (iso > today) {
      setIncidentDate(today);
      return;
    }
    setIncidentDate(iso);
  }

  function resetForm() {
    setIncidentDate(today);
    setIncidentTime(nowTime);
    setIncidentType("");
    setInjuredPerson(defaultInjuredPerson);
    setPersonRole("Staff");
    setLocation("");
    setDescription("");
    setInjuryDetails("");
    setFirstAid("");
    setHospitalGp("No");
    setCorrectiveAction("");
    setError(null);
    setSavedRef(null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!incidentType) {
      setError("Pick the incident type.");
      return;
    }
    if (!injuredPerson.trim() || (covering && isOtherStaff(injuredPerson))) {
      setError("Write who was injured or involved.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/accidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidentDate,
          incidentTime,
          incidentType,
          injuredPerson,
          personRole,
          location,
          description,
          injuryDetails,
          firstAid,
          hospitalGp,
          correctiveAction,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string; refNumber?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Could not save that just now. Try again.");
        return;
      }
      setSavedRef(payload?.refNumber || "saved");
    } catch {
      setError("Could not save that just now. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (savedRef) {
    return (
      <div className="flex flex-col gap-4">
        <div role="status" className="rounded-2xl bg-accent px-4 py-5 text-accent-foreground">
          <p className="text-sm font-semibold tracking-wide uppercase">Logged</p>
          <p className="mt-2 font-heading text-3xl tracking-tight">{savedRef}</p>
          <p className="mt-3 text-base">
            Ryan and Jordanna have been alerted. Past records stay private in the office accident book.
          </p>
        </div>
        <Button type="button" className="h-14 w-full rounded-2xl text-base font-semibold" onClick={resetForm}>
          Log another incident
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "h-14 w-full rounded-2xl text-base" })}>
          Back to Staff Note
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <p className="rounded-2xl bg-card px-4 py-3 text-base ring-1 ring-border">
        Logging as <span className="font-semibold">{staffName}</span>
      </p>
      <p className="rounded-2xl bg-straw px-4 py-3 text-sm">
        This form is for reporting only. You will not see past accident records here.
      </p>

      <div className="flex flex-col gap-2">
        <Label className="text-base">Date</Label>
        <p className="text-2xl font-semibold tracking-tight">{formatCsvDate(incidentDate)}</p>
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

      <div className="flex flex-col gap-2">
        <Label className="text-base">Time</Label>
        <p className="text-2xl font-semibold tracking-tight">{incidentTime}</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Hour
            <select
              aria-label="Hour"
              value={hour}
              onChange={(event) => setIncidentTime(`${event.target.value}:${minute}`)}
              className={`${selectClass} w-full min-w-0`}
            >
              {Array.from({ length: 24 }, (_, index) => {
                const value = String(index).padStart(2, "0");
                return (
                  <option key={value} value={value}>
                    {value}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Minute
            <select
              aria-label="Minute"
              value={minute}
              onChange={(event) => setIncidentTime(`${hour}:${event.target.value}`)}
              className={`${selectClass} w-full min-w-0`}
            >
              {Array.from({ length: 60 }, (_, index) => {
                const value = String(index).padStart(2, "0");
                return (
                  <option key={value} value={value}>
                    {value}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <p className="text-sm text-muted-foreground">UK time. Defaults to now.</p>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-base font-medium">Incident Type</legend>
        <div className="flex flex-col gap-2">
          {INCIDENT_TYPES.map((value) => {
            const pressed = incidentType === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={pressed}
                onClick={() => setIncidentType(value)}
                className={cn(
                  "min-h-14 rounded-2xl px-4 text-left text-lg font-semibold",
                  pressed ? "bg-primary text-primary-foreground" : "bg-card text-foreground ring-1 ring-border",
                )}
              >
                {value}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="injuredPerson" className="text-base">
          Injured / Involved Person
        </Label>
        <Input
          id="injuredPerson"
          name="injuredPerson"
          value={injuredPerson}
          onChange={(event) => setInjuredPerson(event.target.value)}
          maxLength={80}
          placeholder={covering ? "Type the person's name" : undefined}
          className={fieldClass}
        />
        <p className="text-sm text-muted-foreground">
          {covering
            ? "Type the name of the person who was injured or involved."
            : "Filled with your name. Change it if you are logging for someone else."}
        </p>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-base font-medium">Role</legend>
        <div className="flex flex-wrap gap-2">
          {PERSON_ROLES.map((value) => (
            <ChoiceChip key={value} pressed={personRole === value} onClick={() => setPersonRole(value)}>
              {value}
            </ChoiceChip>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="location" className="text-base">
          Location on Site
        </Label>
        <div className="flex flex-wrap gap-2">
          {LOCATION_PRESETS.map((value) => (
            <ChoiceChip key={value} pressed={location === value} onClick={() => setLocation(value)}>
              {value}
            </ChoiceChip>
          ))}
        </div>
        <Input
          id="location"
          name="location"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          maxLength={80}
          placeholder="Or type another place"
          className={fieldClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="description" className="text-base">
          Description of Incident
        </Label>
        <Textarea
          id="description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={4000}
          required
          className="min-h-32 rounded-2xl bg-card px-4 py-3 text-lg md:text-lg"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="injuryDetails" className="text-base">
          Injury / Harm Details
        </Label>
        <Textarea
          id="injuryDetails"
          name="injuryDetails"
          value={injuryDetails}
          onChange={(event) => setInjuryDetails(event.target.value)}
          maxLength={2000}
          className="min-h-28 rounded-2xl bg-card px-4 py-3 text-lg md:text-lg"
        />
        <p className="text-sm text-muted-foreground">
          {nearMiss ? "Optional for a near-miss." : "Required unless this is a near-miss."}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="firstAid" className="text-base">
          First Aid Given & By Whom
        </Label>
        <Textarea
          id="firstAid"
          name="firstAid"
          value={firstAid}
          onChange={(event) => setFirstAid(event.target.value)}
          maxLength={2000}
          placeholder="None, or what was done and who did it"
          className="min-h-24 rounded-2xl bg-card px-4 py-3 text-lg md:text-lg"
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-base font-medium">Hospital / GP Attended?</legend>
        <div className="grid grid-cols-3 gap-2">
          {HOSPITAL_GP_OPTIONS.map((value) => {
            const pressed = hospitalGp === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={pressed}
                onClick={() => setHospitalGp(value)}
                className={cn(
                  "min-h-16 rounded-2xl px-2 text-base font-semibold",
                  pressed && value === "No" && "bg-primary text-primary-foreground",
                  pressed && value !== "No" && "bg-destructive text-white",
                  !pressed && "bg-card text-foreground ring-1 ring-border",
                )}
              >
                {value}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="correctiveAction" className="text-base">
          Immediate Corrective Action
        </Label>
        <Textarea
          id="correctiveAction"
          name="correctiveAction"
          value={correctiveAction}
          onChange={(event) => setCorrectiveAction(event.target.value)}
          maxLength={2000}
          placeholder="Anything done straight away"
          className="min-h-24 rounded-2xl bg-card px-4 py-3 text-lg md:text-lg"
        />
        <p className="text-sm text-muted-foreground">Optional.</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="h-14 w-full rounded-2xl text-base font-semibold">
        {pending ? "Saving…" : "Submit incident"}
      </Button>
    </form>
  );
}
