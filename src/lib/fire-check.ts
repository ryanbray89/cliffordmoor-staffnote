import { formatCsvDate, isIsoDate, londonToday, shiftCivilDate } from "@/lib/time";

export const FIRE_CHECK_RESULTS = ["Pass", "Fail"] as const;
export type FireCheckResult = (typeof FIRE_CHECK_RESULTS)[number];

export const FOLLOW_UP_STATUSES = ["None Needed", "Open", "Resolved"] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const FIRE_CHECK_ITEMS = [
  {
    key: "kennelsCatteryDetectors",
    column: "kennels_cattery_detectors",
    label: "Kennels/Cattery Smoke & Heat Detectors Tested?",
    area: "Kennels / Cattery",
  },
  {
    key: "groomingDetectors",
    column: "grooming_detectors",
    label: "Grooming Area Detectors Tested?",
    area: "Grooming salon",
  },
  {
    key: "fireExitsClear",
    column: "fire_exits_clear",
    label: "Fire Exits & Escape Routes Clear?",
    area: "All areas",
  },
  {
    key: "extinguishersOk",
    column: "extinguishers_ok",
    label: "Fire Extinguishers in Place & Gauges OK? (incl. grooming salon once installed)",
    area: "Kennels / Cattery / Grooming salon",
  },
  {
    key: "heatLampGuardsIntact",
    column: "heat_lamp_guards_intact",
    label: "Kennel Heat-Lamp Mesh Guards Intact?",
    area: "Kennels",
  },
] as const;

export type FireCheckItemKey = (typeof FIRE_CHECK_ITEMS)[number]["key"];

export type FireCheckResults = Record<FireCheckItemKey, FireCheckResult>;

export type FireCheck = FireCheckResults & {
  id: string;
  checkDate: string;
  checkedBy: string;
  issuesAndActions: string;
  followUpStatus: FollowUpStatus;
  sheetSyncedAt: string | null;
  alertSentAt: string | null;
  createdAt: string;
};

export type NewFireCheck = FireCheckResults & {
  checkDate: string;
  checkedBy: string;
  issuesAndActions: string;
  followUpStatus: FollowUpStatus;
};

export const FIRE_CHECK_CSV_HEADERS = [
  "Date",
  "Checked By",
  "Kennels/Cattery Smoke & Heat Detectors Tested?",
  "Grooming Area Detectors Tested?",
  "Fire Exits & Escape Routes Clear?",
  "Fire Extinguishers in Place & Gauges OK? (incl. grooming salon once installed)",
  "Kennel Heat-Lamp Mesh Guards Intact?",
  "Issues Found & Action Taken",
  "Follow-Up Status",
] as const;

const MAX_ISSUES = 2000;
const PAST_DAYS = 14;

export function isFireCheckResult(value: string): value is FireCheckResult {
  return value === "Pass" || value === "Fail";
}

export function isFollowUpStatus(value: string): value is FollowUpStatus {
  return value === "None Needed" || value === "Open" || value === "Resolved";
}

export function failedFireCheckLabels(results: FireCheckResults): string[] {
  return FIRE_CHECK_ITEMS.filter((item) => results[item.key] === "Fail").map((item) => item.label);
}

export function fireCheckNeedsFollowUp(results: FireCheckResults, issuesAndActions: string): boolean {
  return failedFireCheckLabels(results).length > 0 || issuesAndActions.trim().length > 0;
}

export function followUpOnSubmit(results: FireCheckResults, issuesAndActions: string): FollowUpStatus {
  return fireCheckNeedsFollowUp(results, issuesAndActions) ? "Open" : "None Needed";
}

export function allFireChecksPassed(check: FireCheckResults): boolean {
  return FIRE_CHECK_ITEMS.every((item) => check[item.key] === "Pass");
}

export function fireCheckSummary(check: FireCheck): string {
  const date = formatCsvDate(check.checkDate);
  if (check.followUpStatus === "Open") {
    return `Last check: ${date} by ${check.checkedBy} — Issue Open`;
  }
  if (check.followUpStatus === "Resolved") {
    return `Last check: ${date} by ${check.checkedBy} — Issue Resolved`;
  }
  if (allFireChecksPassed(check) && !check.issuesAndActions.trim()) {
    return `Last check: ${date} by ${check.checkedBy} — All Pass`;
  }
  return `Last check: ${date} by ${check.checkedBy} — ${check.followUpStatus}`;
}

export function londonWeekStart(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = weekday === 0 ? 6 : weekday - 1;
  return shiftCivilDate(isoDate, -offset);
}

export function fireCheckLoggedThisWeek(checks: Array<Pick<FireCheck, "checkDate">>, today = londonToday()): boolean {
  const start = londonWeekStart(today);
  const end = shiftCivilDate(start, 6);
  return checks.some((check) => check.checkDate >= start && check.checkDate <= end);
}

function prose(value: string, max: number): string {
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function validateFireCheck(
  raw: {
    checkDate: string;
    issuesAndActions: string;
  } & Record<FireCheckItemKey, string>,
  options: { today: string },
): { ok: true; value: Omit<NewFireCheck, "checkedBy"> } | { ok: false; error: string } {
  if (!isIsoDate(raw.checkDate)) return { ok: false, error: "Pick the date of this fire check." };
  if (raw.checkDate > options.today) return { ok: false, error: "The fire check date cannot be in the future." };
  if (raw.checkDate < shiftCivilDate(options.today, -PAST_DAYS)) {
    return { ok: false, error: "Use a date from the last two weeks." };
  }

  const results = {} as FireCheckResults;
  for (const item of FIRE_CHECK_ITEMS) {
    const value = raw[item.key];
    if (!isFireCheckResult(value)) {
      return { ok: false, error: `Mark Pass or Fail for: ${item.label}` };
    }
    results[item.key] = value;
  }

  const issuesAndActions = prose(raw.issuesAndActions, MAX_ISSUES);
  if (failedFireCheckLabels(results).length > 0 && issuesAndActions.length === 0) {
    return { ok: false, error: "Write what failed and what you did about it." };
  }

  return {
    ok: true,
    value: {
      ...results,
      checkDate: raw.checkDate,
      issuesAndActions,
      followUpStatus: followUpOnSubmit(results, issuesAndActions),
    },
  };
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toFireCheckCsv(checks: FireCheck[]): string {
  const lines = [FIRE_CHECK_CSV_HEADERS.join(",")];
  for (const check of checks) {
    lines.push(
      [
        formatCsvDate(check.checkDate),
        check.checkedBy,
        check.kennelsCatteryDetectors,
        check.groomingDetectors,
        check.fireExitsClear,
        check.extinguishersOk,
        check.heatLampGuardsIntact,
        check.issuesAndActions,
        check.followUpStatus,
      ]
        .map((value) => csvCell(value))
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function fireAlertMessage(check: FireCheck): string {
  const failed = failedFireCheckLabels(check);
  const lines = [
    `Fire check ${formatCsvDate(check.checkDate)} by ${check.checkedBy}.`,
    failed.length > 0 ? `Failed: ${failed.join("; ")}.` : "All listed checks passed.",
  ];
  if (check.issuesAndActions.trim()) {
    lines.push(`Issues: ${check.issuesAndActions.trim()}`);
  }
  return lines.join(" ");
}

export function sortFireChecks(checks: FireCheck[]): FireCheck[] {
  return [...checks].sort(
    (a, b) => b.checkDate.localeCompare(a.checkDate) || b.createdAt.localeCompare(a.createdAt),
  );
}
