import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  fireAlertMessage,
  fireCheckLoggedThisWeek,
  fireCheckSummary,
  followUpOnSubmit,
  londonWeekStart,
  toFireCheckCsv,
  validateFireCheck,
  type FireCheck,
} from "./fire-check";

const passing = {
  checkDate: "2026-12-21",
  kennelsCatteryDetectors: "Pass",
  groomingDetectors: "Pass",
  fireExitsClear: "Pass",
  extinguishersOk: "Pass",
  heatLampGuardsIntact: "Pass",
  issuesAndActions: "",
};

function check(overrides: Partial<FireCheck> = {}): FireCheck {
  return {
    id: "55555555-5555-4555-8555-555555555501",
    checkDate: "2026-12-21",
    checkedBy: "Jordanna",
    kennelsCatteryDetectors: "Pass",
    groomingDetectors: "Pass",
    fireExitsClear: "Pass",
    extinguishersOk: "Pass",
    heatLampGuardsIntact: "Pass",
    issuesAndActions: "",
    followUpStatus: "None Needed",
    sheetSyncedAt: null,
    alertSentAt: null,
    createdAt: "2026-12-21T10:00:00.000Z",
    ...overrides,
  };
}

describe("fire checks", () => {
  it("opens follow-up when a check fails or notes are written", () => {
    assert.equal(
      followUpOnSubmit(
        {
          kennelsCatteryDetectors: "Pass",
          groomingDetectors: "Fail",
          fireExitsClear: "Pass",
          extinguishersOk: "Pass",
          heatLampGuardsIntact: "Pass",
        },
        "",
      ),
      "Open",
    );
    assert.equal(
      followUpOnSubmit(
        {
          kennelsCatteryDetectors: "Pass",
          groomingDetectors: "Pass",
          fireExitsClear: "Pass",
          extinguishersOk: "Pass",
          heatLampGuardsIntact: "Pass",
        },
        "Lamp guard loose, tightened.",
      ),
      "Open",
    );
    assert.equal(
      followUpOnSubmit(
        {
          kennelsCatteryDetectors: "Pass",
          groomingDetectors: "Pass",
          fireExitsClear: "Pass",
          extinguishersOk: "Pass",
          heatLampGuardsIntact: "Pass",
        },
        "",
      ),
      "None Needed",
    );
  });

  it("requires notes when any item fails", () => {
    const missing = validateFireCheck({ ...passing, groomingDetectors: "Fail" }, { today: "2026-12-21" });
    assert.equal(missing.ok, false);
    const saved = validateFireCheck(
      { ...passing, groomingDetectors: "Fail", issuesAndActions: "Salon detector silent. Called Ryan." },
      { today: "2026-12-21" },
    );
    assert.equal(saved.ok, true);
    if (saved.ok) assert.equal(saved.value.followUpStatus, "Open");
  });

  it("treats Monday as the start of the UK week", () => {
    assert.equal(londonWeekStart("2026-12-21"), "2026-12-21");
    assert.equal(londonWeekStart("2026-12-20"), "2026-12-14");
    assert.equal(fireCheckLoggedThisWeek([{ checkDate: "2026-12-21" }], "2026-12-21"), true);
    assert.equal(fireCheckLoggedThisWeek([{ checkDate: "2026-12-13" }], "2026-12-21"), false);
  });

  it("summarises the last check and writes a UK CSV", () => {
    assert.equal(fireCheckSummary(check()), "Last check: 21/12/2026 by Jordanna — All Pass");
    assert.equal(
      fireCheckSummary(check({ followUpStatus: "Open", groomingDetectors: "Fail" })),
      "Last check: 21/12/2026 by Jordanna — Issue Open",
    );
    const csv = toFireCheckCsv([check({ issuesAndActions: 'Guard bent, "fixed" later' })]);
    assert.ok(csv.startsWith("\uFEFFDate,Checked By,Kennels/Cattery Smoke & Heat Detectors Tested?"));
    assert.match(csv, /21\/12\/2026,Jordanna,Pass,Pass,Pass,Pass,Pass/);
    assert.match(csv, /"Guard bent, ""fixed"" later"/);
    assert.match(csv, /Follow-Up Status/);
  });

  it("builds an SMS with the failed items", () => {
    const message = fireAlertMessage(
      check({
        groomingDetectors: "Fail",
        issuesAndActions: "No sound from the salon detector.",
        followUpStatus: "Open",
      }),
    );
    assert.match(message, /21\/12\/2026/);
    assert.match(message, /Jordanna/);
    assert.match(message, /Grooming Area Detectors Tested/);
    assert.match(message, /No sound from the salon detector/);
  });
});
