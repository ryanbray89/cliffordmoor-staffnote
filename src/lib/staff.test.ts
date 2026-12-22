import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isOtherStaff, isRetiredStaffName, OTHER_STAFF_NAME } from "./staff";

describe("staff names", () => {
  it("treats Other Staff as the shared yard option", () => {
    assert.equal(isOtherStaff(OTHER_STAFF_NAME), true);
    assert.equal(isOtherStaff(" other staff "), true);
    assert.equal(isOtherStaff("Jordanna"), false);
  });

  it("recognises retired yard names without matching anyone else", () => {
    assert.equal(isRetiredStaffName("Krystal"), true);
    assert.equal(isRetiredStaffName("alice"), true);
    assert.equal(isRetiredStaffName("Evie"), false);
    assert.equal(isRetiredStaffName(OTHER_STAFF_NAME), false);
  });
});
