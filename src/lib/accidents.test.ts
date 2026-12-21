import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  accidentAlertMessage,
  accidentNeedsUrgentReview,
  formatAccidentRef,
  nextAccidentSequence,
  normalizeRiddorReportedDate,
  toAccidentCsv,
  validateAccident,
  type Accident,
} from "./accidents";

const valid = {
  incidentDate: "2026-12-21",
  incidentTime: "14:05",
  incidentType: "Animal Bite / Scratch",
  injuredPerson: "Jordanna",
  personRole: "Staff",
  location: "Kennels",
  description: "A dog nipped a hand during feeding.",
  injuryDetails: "Small bite on the left hand.",
  firstAid: "Washed and dressed by Ryan.",
  hospitalGp: "No",
  correctiveAction: "Dog moved to a quiet kennel.",
};

function record(overrides: Partial<Accident> = {}): Accident {
  return {
    id: "66666666-6666-4666-8666-666666666601",
    refNumber: "ACC-018",
    incidentDate: "2026-12-21",
    incidentTime: "14:05",
    incidentType: "Animal Bite / Scratch",
    injuredPerson: "Jordanna",
    personRole: "Staff",
    location: "Kennels",
    description: "A dog nipped a hand during feeding.",
    injuryDetails: "Small bite on the left hand.",
    firstAid: "Washed and dressed by Ryan.",
    hospitalGp: "No",
    riddorReportable: "TBC",
    riddorReportedDate: "N/A",
    correctiveAction: "Dog moved to a quiet kennel.",
    loggedBy: "Jordanna",
    status: "Follow-up Needed",
    sheetSyncedAt: null,
    alertSentAt: null,
    createdAt: "2026-12-21T14:06:00.000Z",
    ...overrides,
  };
}

describe("accidents", () => {
  it("starts Staff Note refs at ACC-018 and does not truncate later numbers", () => {
    assert.equal(formatAccidentRef(18), "ACC-018");
    assert.equal(formatAccidentRef(1000), "ACC-1000");
    assert.equal(nextAccidentSequence([]), 18);
    assert.equal(nextAccidentSequence([{ refNumber: "ACC-018" }]), 19);
    assert.equal(nextAccidentSequence([{ refNumber: "ACC-018" }], 22), 22);
  });

  it("lets a near-miss omit injury details and requires them otherwise", () => {
    const missing = validateAccident({ ...valid, injuryDetails: "" }, { today: "2026-12-21" });
    assert.equal(missing.ok, false);
    const nearMiss = validateAccident(
      { ...valid, incidentType: "Near-Miss", injuryDetails: "" },
      { today: "2026-12-21" },
    );
    assert.equal(nearMiss.ok, true);
    const saved = validateAccident(valid, { today: "2026-12-21" });
    assert.equal(saved.ok, true);
  });

  it("accepts a UK RIDDOR date or N/A", () => {
    assert.equal(normalizeRiddorReportedDate("N/A"), "N/A");
    assert.equal(normalizeRiddorReportedDate("21/12/2026"), "21/12/2026");
    assert.equal(normalizeRiddorReportedDate("2026-12-21"), "21/12/2026");
    assert.equal(normalizeRiddorReportedDate("32/12/2026"), null);
  });

  it("writes a UK CSV with the sixteen Incident Log headers", () => {
    const csv = toAccidentCsv([record({ description: 'Nipped, then "settled"' })]);
    assert.ok(csv.startsWith("\uFEFFRef #,Date (dd/mm/yyyy),Time,Incident Type"));
    assert.match(csv, /ACC-018,21\/12\/2026,14:05,Animal Bite \/ Scratch,Jordanna,Staff,Kennels/);
    assert.match(csv, /"Nipped, then ""settled"""/);
    assert.match(csv, /Logged By,Status/);
  });

  it("flags hospital attendance on the SMS and in the office review", () => {
    const urgent = record({ hospitalGp: "Yes" });
    const message = accidentAlertMessage(urgent);
    assert.match(message, /URGENT — RIDDOR REVIEW NEEDED \(Hospital\/GP: Yes\)/);
    assert.match(message, /ACC-018/);
    assert.match(message, /21\/12\/2026 14:05/);
    assert.match(message, /Jordanna \(Staff\)/);
    assert.match(message, /Kennels/);
    assert.equal(accidentNeedsUrgentReview(urgent), true);
    assert.equal(
      accidentNeedsUrgentReview(record({ status: "Closed", riddorReportable: "No", hospitalGp: "No" })),
      false,
    );
  });
});
