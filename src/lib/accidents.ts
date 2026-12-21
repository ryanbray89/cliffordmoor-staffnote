import { formatCsvDate, isIsoDate, shiftCivilDate } from "@/lib/time";

export const INCIDENT_TYPES = [
  "Animal Bite / Scratch",
  "Accident / Injury",
  "Near-Miss",
  "Slip / Trip / Fall",
  "Other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const PERSON_ROLES = ["Staff", "Customer / Visitor", "Contractor", "Other"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

export const HOSPITAL_GP_OPTIONS = ["No", "Yes", "May Attend"] as const;
export type HospitalGp = (typeof HOSPITAL_GP_OPTIONS)[number];

export const RIDDOR_OPTIONS = ["TBC", "No", "Yes"] as const;
export type RiddorReportable = (typeof RIDDOR_OPTIONS)[number];

export const ACCIDENT_STATUSES = ["Follow-up Needed", "Closed"] as const;
export type AccidentStatus = (typeof ACCIDENT_STATUSES)[number];

export const LOCATION_PRESETS = [
  "Kennels",
  "Cattery",
  "Grooming Salon",
  "Pens 1–4",
  "Old Block",
  "Yard / Car Park",
] as const;

export const ACCIDENT_CSV_HEADERS = [
  "Ref #",
  "Date (dd/mm/yyyy)",
  "Time",
  "Incident Type",
  "Injured / Involved Person",
  "Role",
  "Location on Site",
  "Description of Incident",
  "Injury / Harm Details",
  "First Aid Given & By Whom",
  "Hospital / GP Attended?",
  "RIDDOR Reportable?",
  "RIDDOR Reported Date",
  "Immediate Corrective Action",
  "Logged By",
  "Status",
] as const;

export type Accident = {
  id: string;
  refNumber: string;
  incidentDate: string;
  incidentTime: string;
  incidentType: IncidentType;
  injuredPerson: string;
  personRole: PersonRole;
  location: string;
  description: string;
  injuryDetails: string;
  firstAid: string;
  hospitalGp: HospitalGp;
  riddorReportable: RiddorReportable;
  riddorReportedDate: string;
  correctiveAction: string;
  loggedBy: string;
  status: AccidentStatus;
  sheetSyncedAt: string | null;
  alertSentAt: string | null;
  createdAt: string;
};

export type NewAccident = {
  incidentDate: string;
  incidentTime: string;
  incidentType: IncidentType;
  injuredPerson: string;
  personRole: PersonRole;
  location: string;
  description: string;
  injuryDetails: string;
  firstAid: string;
  hospitalGp: HospitalGp;
  correctiveAction: string;
  loggedBy: string;
};

export type AccidentOfficePatch = {
  riddorReportable?: RiddorReportable;
  riddorReportedDate?: string;
  correctiveAction?: string;
  status?: AccidentStatus;
};

const MAX_PERSON = 80;
const MAX_LOCATION = 80;
const MAX_DESCRIPTION = 4000;
const MAX_NOTES = 2000;
const PAST_DAYS = 31;
const FIRST_REF = 18;

export function isIncidentType(value: string): value is IncidentType {
  return (INCIDENT_TYPES as readonly string[]).includes(value);
}

export function isPersonRole(value: string): value is PersonRole {
  return (PERSON_ROLES as readonly string[]).includes(value);
}

export function isHospitalGp(value: string): value is HospitalGp {
  return (HOSPITAL_GP_OPTIONS as readonly string[]).includes(value);
}

export function isRiddorReportable(value: string): value is RiddorReportable {
  return (RIDDOR_OPTIONS as readonly string[]).includes(value);
}

export function isAccidentStatus(value: string): value is AccidentStatus {
  return (ACCIDENT_STATUSES as readonly string[]).includes(value);
}

export function isHhMm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function formatAccidentRef(sequence: number): string {
  return `ACC-${String(sequence).padStart(3, "0")}`;
}

export function nextAccidentSequence(existing: Array<Pick<Accident, "refNumber">>, storedNext = FIRST_REF): number {
  const fromRecords = existing.reduce((max, row) => {
    const match = /^ACC-(\d+)$/.exec(row.refNumber);
    if (!match) return max;
    const value = Number(match[1]);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, FIRST_REF - 1);
  return Math.max(FIRST_REF, storedNext, fromRecords + 1);
}

export function parseUkDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isIsoDate(iso) ? iso : null;
}

export function normalizeRiddorReportedDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toUpperCase() === "N/A") return "N/A";
  if (parseUkDate(trimmed)) return trimmed;
  if (isIsoDate(trimmed)) return formatCsvDate(trimmed);
  return null;
}

export function accidentNeedsUrgentReview(record: Pick<Accident, "status" | "riddorReportable" | "hospitalGp">): boolean {
  return (
    record.status === "Follow-up Needed" ||
    record.riddorReportable === "TBC" ||
    record.riddorReportable === "Yes" ||
    record.hospitalGp === "Yes" ||
    record.hospitalGp === "May Attend"
  );
}

function prose(value: string, max: number): string {
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function validateAccident(
  raw: {
    incidentDate: string;
    incidentTime: string;
    incidentType: string;
    injuredPerson: string;
    personRole: string;
    location: string;
    description: string;
    injuryDetails: string;
    firstAid: string;
    hospitalGp: string;
    correctiveAction: string;
  },
  options: { today: string },
): { ok: true; value: Omit<NewAccident, "loggedBy"> } | { ok: false; error: string } {
  if (!isIsoDate(raw.incidentDate)) return { ok: false, error: "Pick the date of this incident." };
  if (raw.incidentDate > options.today) return { ok: false, error: "The incident date cannot be in the future." };
  if (raw.incidentDate < shiftCivilDate(options.today, -PAST_DAYS)) {
    return { ok: false, error: "Use a date from the last month." };
  }
  if (!isHhMm(raw.incidentTime)) return { ok: false, error: "Enter the time as hours and minutes, UK time." };
  if (!isIncidentType(raw.incidentType)) return { ok: false, error: "Pick the incident type." };

  const injuredPerson = prose(raw.injuredPerson, MAX_PERSON);
  if (!injuredPerson) return { ok: false, error: "Write who was injured or involved." };
  if (!isPersonRole(raw.personRole)) return { ok: false, error: "Pick the role of the person involved." };

  const location = prose(raw.location, MAX_LOCATION);
  if (!location) return { ok: false, error: "Say where on site this happened." };

  const description = prose(raw.description, MAX_DESCRIPTION);
  if (!description) return { ok: false, error: "Describe what happened." };

  const injuryDetails = prose(raw.injuryDetails, MAX_NOTES);
  if (raw.incidentType !== "Near-Miss" && !injuryDetails) {
    return { ok: false, error: "Write the injury or harm details." };
  }

  const firstAid = prose(raw.firstAid, MAX_NOTES);
  if (!firstAid) return { ok: false, error: "Write the first aid given, and by whom. Use None if none was needed." };
  if (!isHospitalGp(raw.hospitalGp)) return { ok: false, error: "Say whether hospital or a GP was attended." };

  return {
    ok: true,
    value: {
      incidentDate: raw.incidentDate,
      incidentTime: raw.incidentTime,
      incidentType: raw.incidentType,
      injuredPerson,
      personRole: raw.personRole,
      location,
      description,
      injuryDetails,
      firstAid,
      hospitalGp: raw.hospitalGp,
      correctiveAction: prose(raw.correctiveAction, MAX_NOTES),
    },
  };
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toAccidentCsv(records: Accident[]): string {
  const lines = [ACCIDENT_CSV_HEADERS.join(",")];
  for (const record of records) {
    lines.push(
      [
        record.refNumber,
        formatCsvDate(record.incidentDate),
        record.incidentTime,
        record.incidentType,
        record.injuredPerson,
        record.personRole,
        record.location,
        record.description,
        record.injuryDetails,
        record.firstAid,
        record.hospitalGp,
        record.riddorReportable,
        record.riddorReportedDate,
        record.correctiveAction,
        record.loggedBy,
        record.status,
      ]
        .map((value) => csvCell(value))
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function snippet(value: string, max = 140): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function accidentAlertMessage(record: Accident): string {
  const urgent = record.hospitalGp === "Yes" || record.hospitalGp === "May Attend";
  const lines = [
    urgent ? `URGENT — RIDDOR REVIEW NEEDED (Hospital/GP: ${record.hospitalGp})` : "Accident / near-miss logged.",
    `${record.refNumber} · ${formatCsvDate(record.incidentDate)} ${record.incidentTime}.`,
    `${record.incidentType}: ${record.injuredPerson} (${record.personRole}) at ${record.location}.`,
    `Logged by ${record.loggedBy}.`,
    snippet(record.description),
  ];
  return lines.join(" ");
}

export function sortAccidents(records: Accident[]): Accident[] {
  return [...records].sort(
    (a, b) =>
      b.incidentDate.localeCompare(a.incidentDate) ||
      b.incidentTime.localeCompare(a.incidentTime) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}
