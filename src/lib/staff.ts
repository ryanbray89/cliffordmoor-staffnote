export const OTHER_STAFF_NAME = "Other Staff";

export const OTHER_STAFF_ID = "55555555-5555-4555-8555-555555555555";

export const RETIRED_STAFF_NAMES = ["Krystal", "Alice"] as const;

export function staffNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function isOtherStaff(name: string): boolean {
  return staffNameKey(name) === staffNameKey(OTHER_STAFF_NAME);
}

export function isRetiredStaffName(name: string): boolean {
  const key = staffNameKey(name);
  return RETIRED_STAFF_NAMES.some((retired) => staffNameKey(retired) === key);
}
