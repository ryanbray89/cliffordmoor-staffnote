import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  formatAccidentRef,
  isAccidentStatus,
  isHospitalGp,
  isIncidentType,
  isPersonRole,
  isRiddorReportable,
  nextAccidentSequence,
  sortAccidents,
  type Accident,
  type AccidentStatus,
  type HospitalGp,
  type IncidentType,
  type PersonRole,
  type RiddorReportable,
} from "@/lib/accidents";
import { matchesFilters } from "@/lib/filters";
import {
  isFireCheckResult,
  isFollowUpStatus,
  sortFireChecks,
  type FireCheck,
  type FollowUpStatus,
} from "@/lib/fire-check";
import type { ShoppingItem } from "@/lib/shopping";
import { buildSeed, type Database, type StoredEntry } from "@/lib/seed";
import { isRetiredStaffName, OTHER_STAFF_ID, OTHER_STAFF_NAME, staffNameKey } from "@/lib/staff";
import type { Entry, Reply, Staff } from "@/lib/types";
import { readWalkDates } from "@/lib/walk-dates";
import { seedStockItems, sortStockItems, stepStockQuantity, type StockItem, type StockStatus } from "@/lib/stock";
import { joinWalkPlan, normalizeWalkDays, normalizeWalkDogs, type WalkDayRecord } from "@/lib/walks";
import type { PhotoFile, Store } from "@/lib/store/types";

const locks = new Map<string, Promise<unknown>>();

function withLock<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(dir) ?? Promise.resolve();
  const run = previous.then(fn, fn);
  locks.set(
    dir,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

function bookPath(dir: string): string {
  return path.join(dir, "staff-note.json");
}

function photoPath(dir: string, filename: string): string {
  return path.join(dir, "photos", filename);
}

function safePhotoName(filename: string | null): string | null {
  if (!filename) return null;
  if (filename.includes("/") || filename.includes("\\") || filename.includes("..")) return null;
  return filename;
}

function hydrate(db: Database, entry: StoredEntry): Entry {
  return {
    id: entry.id,
    type: entry.type,
    staffId: entry.staffId,
    staffName: entry.staffName,
    title: entry.title,
    detail: entry.detail,
    dogName: entry.dogName,
    ownerName: entry.ownerName,
    kennel: entry.kennel,
    area: entry.area,
    jobState: entry.jobState,
    quantity: entry.quantity,
    durationMins: entry.durationMins,
    walkDates: readWalkDates(entry.walkDates),
    urgent: entry.urgent,
    happenedOn: entry.happenedOn,
    status: entry.status,
    charged: entry.charged,
    sample: entry.sample,
    hasPhoto: Boolean(safePhotoName(entry.photoPath)),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    replies: db.replies
      .filter((reply) => reply.entryId === entry.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

function normalizeShopping(value: unknown): ShoppingItem[] {
  if (!Array.isArray(value)) return [];
  const items: ShoppingItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Partial<ShoppingItem>;
    if (typeof row.id !== "string" || typeof row.item !== "string") continue;
    if (row.status !== "needed" && row.status !== "bought") continue;
    items.push({
      id: row.id,
      item: row.item,
      quantity: typeof row.quantity === "string" && row.quantity.length > 0 ? row.quantity : null,
      note: typeof row.note === "string" && row.note.length > 0 ? row.note : null,
      addedBy: typeof row.addedBy === "string" ? row.addedBy : null,
      addedByName: typeof row.addedByName === "string" && row.addedByName.length > 0 ? row.addedByName : "Someone",
      status: row.status,
      boughtAt: typeof row.boughtAt === "string" ? row.boughtAt : null,
      boughtByName: typeof row.boughtByName === "string" ? row.boughtByName : null,
      createdAt: typeof row.createdAt === "string" ? row.createdAt : "1970-01-01T00:00:00.000Z",
    });
  }
  return items;
}

function normalizeStock(value: unknown): StockItem[] {
  if (!Array.isArray(value)) return [];
  const items: StockItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Partial<StockItem>;
    if (typeof row.id !== "string" || typeof row.name !== "string" || row.name.trim().length === 0) continue;
    const quantity = typeof row.quantity === "number" ? row.quantity : Number(row.quantity);
    if (!Number.isFinite(quantity)) continue;
    const status: StockStatus = row.status === "low" || row.status === "out" ? row.status : "ok";
    items.push({
      id: row.id,
      name: row.name.trim(),
      quantity: Math.min(9999, Math.max(0, Math.round(quantity * 10) / 10)),
      kennelsNote: typeof row.kennelsNote === "string" && row.kennelsNote.trim() ? row.kennelsNote.trim() : null,
      status,
      sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : items.length + 1,
      updatedBy: typeof row.updatedBy === "string" ? row.updatedBy : null,
      updatedByName: typeof row.updatedByName === "string" && row.updatedByName.trim() ? row.updatedByName.trim() : "Someone",
      updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : "1970-01-01T00:00:00.000Z",
      createdAt: typeof row.createdAt === "string" ? row.createdAt : "1970-01-01T00:00:00.000Z",
    });
  }
  return items;
}

function normalizeFireChecks(value: unknown): FireCheck[] {
  if (!Array.isArray(value)) return [];
  const checks: FireCheck[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Partial<FireCheck>;
    if (typeof row.id !== "string" || typeof row.checkDate !== "string" || typeof row.checkedBy !== "string") continue;
    if (
      !isFireCheckResult(String(row.kennelsCatteryDetectors ?? "")) ||
      !isFireCheckResult(String(row.groomingDetectors ?? "")) ||
      !isFireCheckResult(String(row.fireExitsClear ?? "")) ||
      !isFireCheckResult(String(row.extinguishersOk ?? "")) ||
      !isFireCheckResult(String(row.heatLampGuardsIntact ?? ""))
    ) {
      continue;
    }
    const followUpStatus: FollowUpStatus = isFollowUpStatus(String(row.followUpStatus ?? ""))
      ? (row.followUpStatus as FollowUpStatus)
      : "None Needed";
    checks.push({
      id: row.id,
      checkDate: row.checkDate,
      checkedBy: row.checkedBy,
      kennelsCatteryDetectors: row.kennelsCatteryDetectors as FireCheck["kennelsCatteryDetectors"],
      groomingDetectors: row.groomingDetectors as FireCheck["groomingDetectors"],
      fireExitsClear: row.fireExitsClear as FireCheck["fireExitsClear"],
      extinguishersOk: row.extinguishersOk as FireCheck["extinguishersOk"],
      heatLampGuardsIntact: row.heatLampGuardsIntact as FireCheck["heatLampGuardsIntact"],
      issuesAndActions: typeof row.issuesAndActions === "string" ? row.issuesAndActions : "",
      followUpStatus,
      sheetSyncedAt: typeof row.sheetSyncedAt === "string" ? row.sheetSyncedAt : null,
      alertSentAt: typeof row.alertSentAt === "string" ? row.alertSentAt : null,
      createdAt: typeof row.createdAt === "string" ? row.createdAt : "1970-01-01T00:00:00.000Z",
    });
  }
  return checks;
}

function normalizeAccidents(value: unknown): Accident[] {
  if (!Array.isArray(value)) return [];
  const records: Accident[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Partial<Accident>;
    if (typeof row.id !== "string" || typeof row.refNumber !== "string") continue;
    if (typeof row.incidentDate !== "string" || typeof row.incidentTime !== "string") continue;
    if (typeof row.injuredPerson !== "string" || typeof row.location !== "string") continue;
    if (typeof row.description !== "string" || typeof row.loggedBy !== "string") continue;
    if (!isIncidentType(String(row.incidentType ?? ""))) continue;
    const personRole: PersonRole = isPersonRole(String(row.personRole ?? ""))
      ? (row.personRole as PersonRole)
      : "Staff";
    const hospitalGp: HospitalGp = isHospitalGp(String(row.hospitalGp ?? ""))
      ? (row.hospitalGp as HospitalGp)
      : "No";
    const riddorReportable: RiddorReportable = isRiddorReportable(String(row.riddorReportable ?? ""))
      ? (row.riddorReportable as RiddorReportable)
      : "TBC";
    const status: AccidentStatus = isAccidentStatus(String(row.status ?? ""))
      ? (row.status as AccidentStatus)
      : "Follow-up Needed";
    records.push({
      id: row.id,
      refNumber: row.refNumber,
      incidentDate: row.incidentDate,
      incidentTime: row.incidentTime,
      incidentType: row.incidentType as IncidentType,
      injuredPerson: row.injuredPerson,
      personRole,
      location: row.location,
      description: row.description,
      injuryDetails: typeof row.injuryDetails === "string" ? row.injuryDetails : "",
      firstAid: typeof row.firstAid === "string" ? row.firstAid : "",
      hospitalGp,
      riddorReportable,
      riddorReportedDate: typeof row.riddorReportedDate === "string" && row.riddorReportedDate.trim()
        ? row.riddorReportedDate
        : "N/A",
      correctiveAction: typeof row.correctiveAction === "string" ? row.correctiveAction : "",
      loggedBy: row.loggedBy,
      status,
      sheetSyncedAt: typeof row.sheetSyncedAt === "string" ? row.sheetSyncedAt : null,
      alertSentAt: typeof row.alertSentAt === "string" ? row.alertSentAt : null,
      createdAt: typeof row.createdAt === "string" ? row.createdAt : "1970-01-01T00:00:00.000Z",
    });
  }
  return records;
}

function compareStaff(a: Staff, b: Staff): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "en-GB");
}

function syncYardStaff(db: Database): boolean {
  let changed = false;
  for (const person of db.staff) {
    if (isRetiredStaffName(person.name) && person.active) {
      person.active = false;
      changed = true;
    }
  }
  const other = db.staff.find((person) => staffNameKey(person.name) === staffNameKey(OTHER_STAFF_NAME));
  if (!other) {
    db.staff.push({
      id: OTHER_STAFF_ID,
      name: OTHER_STAFF_NAME,
      active: true,
      sortOrder: db.staff.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1,
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }
  return changed;
}

async function writeDb(dir: string, db: Database): Promise<void> {
  await mkdir(dir, { recursive: true });
  const file = bookPath(dir);
  const temporary = `${file}.tmp`;
  await writeFile(temporary, JSON.stringify(db, null, 2));
  try {
    await rename(temporary, file);
  } catch {
    await rm(file, { force: true });
    await rename(temporary, file);
  }
}

async function readDb(dir: string): Promise<Database> {
  const file = bookPath(dir);
  try {
    const raw = await readFile(file, "utf8");
    try {
      const parsed = JSON.parse(raw) as Database;
      if (!parsed || !Array.isArray(parsed.staff) || !Array.isArray(parsed.entries) || !Array.isArray(parsed.replies)) {
        throw new Error("shape");
      }
      parsed.shopping = normalizeShopping(parsed.shopping);
      parsed.walkDogs = normalizeWalkDogs(parsed.walkDogs);
      parsed.walkDays = normalizeWalkDays(parsed.walkDays);
      parsed.stock = Array.isArray(parsed.stock) ? normalizeStock(parsed.stock) : seedStockItems();
      parsed.fireChecks = normalizeFireChecks(parsed.fireChecks);
      parsed.accidents = normalizeAccidents(parsed.accidents);
      parsed.accidentRefSeq = nextAccidentSequence(parsed.accidents, parsed.accidentRefSeq);
      if (syncYardStaff(parsed)) await writeDb(dir, parsed);
      return parsed;
    } catch {
      throw new Error("The local Staff Note file is damaged. Check data/staff-note.json.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      const seeded = buildSeed();
      await writeDb(dir, seeded);
      return seeded;
    }
    throw error;
  }
}

async function removePhoto(dir: string, filename: string | null): Promise<void> {
  const safe = safePhotoName(filename);
  if (!safe) return;
  await rm(photoPath(dir, safe), { force: true });
}

export function createLocalStore(dir = process.env.YARD_DATA_DIR || path.join(process.cwd(), "data")): Store {
  return {
    async listStaff(options) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.staff
          .filter((person) => options?.includeInactive || person.active)
          .sort(compareStaff);
      });
    },

    async getStaff(id) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.staff.find((person) => person.id === id) ?? null;
      });
    },

    async createStaff(name) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        if (db.staff.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
          throw new Error("duplicate");
        }
        const person: Staff = {
          id: randomUUID(),
          name,
          active: true,
          sortOrder: db.staff.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1,
          createdAt: new Date().toISOString(),
        };
        db.staff.push(person);
        await writeDb(dir, db);
        return person;
      });
    },

    async renameStaff(id, name) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const person = db.staff.find((item) => item.id === id);
        if (!person) throw new Error("missing");
        if (db.staff.some((item) => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
          throw new Error("duplicate");
        }
        person.name = name;
        await writeDb(dir, db);
        return person;
      });
    },

    async setStaffActive(id, active) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const person = db.staff.find((item) => item.id === id);
        if (!person) throw new Error("missing");
        person.active = active;
        await writeDb(dir, db);
        return person;
      });
    },

    async moveStaff(id, direction) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const ordered = [...db.staff].sort(compareStaff);
        const index = ordered.findIndex((person) => person.id === id);
        if (index < 0) throw new Error("missing");
        const target = direction === "up" ? index - 1 : index + 1;
        if (target < 0 || target >= ordered.length) return;
        const [person] = ordered.splice(index, 1);
        ordered.splice(target, 0, person);
        ordered.forEach((item, order) => {
          item.sortOrder = order;
        });
        db.staff = ordered;
        await writeDb(dir, db);
      });
    },

    async createEntry(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const now = new Date().toISOString();
        const id = randomUUID();
        let filename: string | null = null;
        let contentType: string | null = null;
        if (input.photo) {
          filename = `${id}.${input.photo.ext}`;
          await mkdir(path.join(dir, "photos"), { recursive: true });
          await writeFile(photoPath(dir, filename), input.photo.bytes);
          contentType = input.photo.contentType;
        }
        const walkDates = input.type === "extra_dog_work" ? readWalkDates(input.walkDates) : null;
        const entry: StoredEntry = {
          id,
          type: input.type,
          staffId: input.staffId,
          staffName: input.staffName,
          title: input.title,
          detail: input.detail,
          dogName: input.dogName,
          ownerName: input.ownerName,
          kennel: input.kennel,
          area: input.area,
          jobState: input.jobState,
          quantity: walkDates ? walkDates.length : input.quantity,
          durationMins: input.durationMins,
          walkDates,
          urgent: input.urgent,
          happenedOn: input.happenedOn,
          status: "new",
          charged: input.type === "extra_dog_work" ? false : null,
          sample: false,
          photoPath: filename,
          photoContentType: contentType,
          createdAt: now,
          updatedAt: now,
        };
        db.entries.push(entry);
        await writeDb(dir, db);
        return hydrate(db, entry);
      });
    },

    async listEntries(filters, limit = 500) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.entries
          .map((entry) => hydrate(db, entry))
          .filter((entry) => matchesFilters(entry, filters))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, limit);
      });
    },

    async listJobLogs() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.entries
          .filter((entry) => entry.type === "extra_job")
          .map((entry) => ({
            title: entry.title,
            staffName: entry.staffName,
            happenedOn: entry.happenedOn,
            createdAt: entry.createdAt,
          }))
          .sort((a, b) => b.happenedOn.localeCompare(a.happenedOn) || b.createdAt.localeCompare(a.createdAt));
      });
    },

    async listWalkPlan() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return joinWalkPlan(db.walkDogs, db.walkDays);
      });
    },

    async addWalkDog(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const dogId = randomUUID();
        const createdAt = new Date().toISOString();
        db.walkDogs.push({
          id: dogId,
          dogName: input.dogName,
          note: input.note,
          createdByName: input.createdByName,
          createdAt,
          active: true,
        });
        const days: WalkDayRecord[] = input.dates.map((walkDate) => ({
          id: randomUUID(),
          walkDogId: dogId,
          walkDate,
          doneAt: null,
          doneBy: null,
          doneByName: null,
        }));
        db.walkDays.push(...days);
        await writeDb(dir, db);
        return { id: dogId, dogName: input.dogName, note: input.note, createdByName: input.createdByName, createdAt, active: true, days };
      });
    },

    async updateWalkDog(id, input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const dog = db.walkDogs.find((item) => item.id === id && item.active);
        if (!dog) throw new Error("missing");
        dog.dogName = input.dogName;
        dog.note = input.note;
        const keep = new Set(input.dates);
        db.walkDays = db.walkDays.filter((day) => day.walkDogId !== id || keep.has(day.walkDate));
        const existing = new Set(db.walkDays.filter((day) => day.walkDogId === id).map((day) => day.walkDate));
        for (const walkDate of input.dates) {
          if (existing.has(walkDate)) continue;
          db.walkDays.push({
            id: randomUUID(),
            walkDogId: id,
            walkDate,
            doneAt: null,
            doneBy: null,
            doneByName: null,
          });
        }
        await writeDb(dir, db);
        const joined = joinWalkPlan(db.walkDogs, db.walkDays).find((item) => item.id === id);
        if (!joined) throw new Error("missing");
        return joined;
      });
    },

    async removeWalkDog(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const dog = db.walkDogs.find((item) => item.id === id);
        if (!dog) return;
        dog.active = false;
        await writeDb(dir, db);
      });
    },

    async markWalkDone(dayId, actor) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const day = db.walkDays.find((item) => item.id === dayId);
        if (!day) throw new Error("missing");
        if (!day.doneAt) {
          day.doneAt = new Date().toISOString();
          day.doneBy = actor.staffId;
          day.doneByName = actor.name;
          await writeDb(dir, db);
        }
      });
    },

    async undoWalk(dayId) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const day = db.walkDays.find((item) => item.id === dayId);
        if (!day) throw new Error("missing");
        day.doneAt = null;
        day.doneBy = null;
        day.doneByName = null;
        await writeDb(dir, db);
      });
    },

    async updateEntry(id, patch) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const entry = db.entries.find((item) => item.id === id);
        if (!entry) throw new Error("missing");
        if (patch.status) entry.status = patch.status;
        if (patch.charged !== undefined && entry.type === "extra_dog_work") {
          entry.charged = patch.charged;
        }
        entry.updatedAt = new Date().toISOString();
        await writeDb(dir, db);
        return hydrate(db, entry);
      });
    },

    async addReply(entryId, authorName, body) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const entry = db.entries.find((item) => item.id === entryId);
        if (!entry) throw new Error("missing");
        const reply: Reply = {
          id: randomUUID(),
          entryId,
          authorName,
          body,
          createdAt: new Date().toISOString(),
        };
        db.replies.push(reply);
        if (entry.status === "new") entry.status = "seen";
        entry.updatedAt = reply.createdAt;
        await writeDb(dir, db);
        return hydrate(db, entry);
      });
    },

    async deleteEntry(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const entry = db.entries.find((item) => item.id === id);
        if (!entry) return;
        await removePhoto(dir, entry.photoPath);
        db.entries = db.entries.filter((item) => item.id !== id);
        db.replies = db.replies.filter((reply) => reply.entryId !== id);
        await writeDb(dir, db);
      });
    },

    async deleteSamples() {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        const samples = db.entries.filter((entry) => entry.sample);
        for (const entry of samples) {
          await removePhoto(dir, entry.photoPath);
        }
        const ids = new Set(samples.map((entry) => entry.id));
        db.entries = db.entries.filter((entry) => !entry.sample);
        db.replies = db.replies.filter((reply) => !ids.has(reply.entryId));
        await writeDb(dir, db);
      });
    },

    async countNew() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.entries.filter((entry) => entry.status === "new").length;
      });
    },

    async countSample() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return db.entries.filter((entry) => entry.sample).length;
      });
    },

    async listShopping() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return [...db.shopping].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      });
    },

    async addShopping(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item: ShoppingItem = {
          id: randomUUID(),
          item: input.item,
          quantity: input.quantity,
          note: input.note,
          addedBy: input.addedBy,
          addedByName: input.addedByName,
          status: "needed",
          boughtAt: null,
          boughtByName: null,
          createdAt: new Date().toISOString(),
        };
        db.shopping.push(item);
        await writeDb(dir, db);
        return item;
      });
    },

    async markShoppingBought(id, boughtByName) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item = db.shopping.find((entry) => entry.id === id);
        if (!item) throw new Error("missing");
        if (item.status !== "bought") {
          item.status = "bought";
          item.boughtAt = new Date().toISOString();
          item.boughtByName = boughtByName;
          await writeDb(dir, db);
        }
        return item;
      });
    },

    async listStock() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return sortStockItems(db.stock);
      });
    },

    async addStock(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        if (db.stock.some((item) => item.name.toLowerCase() === input.name.toLowerCase())) throw new Error("duplicate");
        const now = new Date().toISOString();
        const item: StockItem = {
          id: randomUUID(),
          name: input.name,
          quantity: input.quantity,
          kennelsNote: null,
          status: input.quantity === 0 ? "out" : "ok",
          sortOrder: db.stock.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1,
          updatedBy: input.updatedBy,
          updatedByName: input.updatedByName,
          updatedAt: now,
          createdAt: now,
        };
        db.stock.push(item);
        await writeDb(dir, db);
        return item;
      });
    },

    async renameStock(id, name, actor) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item = db.stock.find((row) => row.id === id);
        if (!item) throw new Error("missing");
        if (db.stock.some((row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase())) throw new Error("duplicate");
        item.name = name;
        item.updatedBy = actor.id;
        item.updatedByName = actor.name;
        item.updatedAt = new Date().toISOString();
        await writeDb(dir, db);
        return item;
      });
    },

    async deleteStock(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        db.stock = db.stock.filter((item) => item.id !== id);
        await writeDb(dir, db);
      });
    },

    async adjustStock(id, delta, actor) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item = db.stock.find((row) => row.id === id);
        if (!item) throw new Error("missing");
        item.quantity = stepStockQuantity(item.quantity, delta);
        item.updatedBy = actor.id;
        item.updatedByName = actor.name;
        item.updatedAt = new Date().toISOString();
        await writeDb(dir, db);
        return item;
      });
    },

    async setStockStatus(id, status, actor) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item = db.stock.find((row) => row.id === id);
        if (!item) throw new Error("missing");
        item.status = status;
        item.updatedBy = actor.id;
        item.updatedByName = actor.name;
        item.updatedAt = new Date().toISOString();
        await writeDb(dir, db);
        return item;
      });
    },

    async setStockKennels(id, kennelsNote, actor) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const item = db.stock.find((row) => row.id === id);
        if (!item) throw new Error("missing");
        item.kennelsNote = kennelsNote;
        item.updatedBy = actor.id;
        item.updatedByName = actor.name;
        item.updatedAt = new Date().toISOString();
        await writeDb(dir, db);
        return item;
      });
    },

    async deleteShopping(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        db.shopping = db.shopping.filter((entry) => entry.id !== id);
        await writeDb(dir, db);
      });
    },

    async listFireChecks() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return sortFireChecks(db.fireChecks);
      });
    },

    async createFireCheck(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const check: FireCheck = {
          id: randomUUID(),
          checkDate: input.checkDate,
          checkedBy: input.checkedBy,
          kennelsCatteryDetectors: input.kennelsCatteryDetectors,
          groomingDetectors: input.groomingDetectors,
          fireExitsClear: input.fireExitsClear,
          extinguishersOk: input.extinguishersOk,
          heatLampGuardsIntact: input.heatLampGuardsIntact,
          issuesAndActions: input.issuesAndActions,
          followUpStatus: input.followUpStatus,
          sheetSyncedAt: null,
          alertSentAt: null,
          createdAt: new Date().toISOString(),
        };
        db.fireChecks.push(check);
        await writeDb(dir, db);
        return check;
      });
    },

    async updateFireCheck(id, patch) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const check = db.fireChecks.find((item) => item.id === id);
        if (!check) throw new Error("missing");
        if (patch.followUpStatus) check.followUpStatus = patch.followUpStatus;
        if (patch.issuesAndActions !== undefined) check.issuesAndActions = patch.issuesAndActions;
        await writeDb(dir, db);
        return check;
      });
    },

    async deleteFireCheck(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        db.fireChecks = db.fireChecks.filter((item) => item.id !== id);
        await writeDb(dir, db);
      });
    },

    async markFireCheckAlertSent(id) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const check = db.fireChecks.find((item) => item.id === id);
        if (!check) throw new Error("missing");
        check.alertSentAt = new Date().toISOString();
        await writeDb(dir, db);
        return check;
      });
    },

    async markFireCheckSheetSynced(id) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const check = db.fireChecks.find((item) => item.id === id);
        if (!check) throw new Error("missing");
        check.sheetSyncedAt = new Date().toISOString();
        await writeDb(dir, db);
        return check;
      });
    },

    async probeAccidents() {
      return;
    },

    async listAccidents() {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        return sortAccidents(db.accidents);
      });
    },

    async createAccident(input) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const sequence = nextAccidentSequence(db.accidents, db.accidentRefSeq);
        const record: Accident = {
          id: randomUUID(),
          refNumber: formatAccidentRef(sequence),
          incidentDate: input.incidentDate,
          incidentTime: input.incidentTime,
          incidentType: input.incidentType,
          injuredPerson: input.injuredPerson,
          personRole: input.personRole,
          location: input.location,
          description: input.description,
          injuryDetails: input.injuryDetails,
          firstAid: input.firstAid,
          hospitalGp: input.hospitalGp,
          riddorReportable: "TBC",
          riddorReportedDate: "N/A",
          correctiveAction: input.correctiveAction,
          loggedBy: input.loggedBy,
          status: "Follow-up Needed",
          sheetSyncedAt: null,
          alertSentAt: null,
          createdAt: new Date().toISOString(),
        };
        db.accidents.push(record);
        db.accidentRefSeq = sequence + 1;
        await writeDb(dir, db);
        return record;
      });
    },

    async updateAccident(id, patch) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const record = db.accidents.find((item) => item.id === id);
        if (!record) throw new Error("missing");
        if (patch.riddorReportable) record.riddorReportable = patch.riddorReportable;
        if (patch.riddorReportedDate !== undefined) record.riddorReportedDate = patch.riddorReportedDate;
        if (patch.correctiveAction !== undefined) record.correctiveAction = patch.correctiveAction;
        if (patch.status) record.status = patch.status;
        await writeDb(dir, db);
        return record;
      });
    },

    async deleteAccident(id) {
      await withLock(dir, async () => {
        const db = await readDb(dir);
        db.accidents = db.accidents.filter((item) => item.id !== id);
        await writeDb(dir, db);
      });
    },

    async markAccidentAlertSent(id) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const record = db.accidents.find((item) => item.id === id);
        if (!record) throw new Error("missing");
        record.alertSentAt = new Date().toISOString();
        await writeDb(dir, db);
        return record;
      });
    },

    async markAccidentSheetSynced(id) {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const record = db.accidents.find((item) => item.id === id);
        if (!record) throw new Error("missing");
        record.sheetSyncedAt = new Date().toISOString();
        await writeDb(dir, db);
        return record;
      });
    },

    async getPhoto(entryId): Promise<PhotoFile | null> {
      return withLock(dir, async () => {
        const db = await readDb(dir);
        const entry = db.entries.find((item) => item.id === entryId);
        const filename = safePhotoName(entry?.photoPath ?? null);
        if (!entry || !filename) return null;
        try {
          const bytes = await readFile(photoPath(dir, filename));
          return { bytes, contentType: entry.photoContentType ?? "image/jpeg" };
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
          throw error;
        }
      });
    },
  };
}
