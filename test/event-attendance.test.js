import { test } from "node:test";
import assert from "node:assert/strict";
import {
  eventRoleLabel,
  normalizeEventRole,
  canMark,
  canUndo,
  canAddEntries,
  canManageUsers,
  canExport,
  stripHonorifics,
  normalizeName,
  normalizePhone,
  matchRecord,
  makePersonKey,
  toCompactRow,
  fromCompactRow,
  validateEntry,
  parseUsersEnv,
  normalizeSlug,
  isValidSlug,
  mergedMark,
  countPresent,
} from "../lib/event-attendance.js";

test("roles: recorder marks, writer adds, admin revokes", () => {
  assert.equal(canMark("recorder"), true);
  assert.equal(canMark("admin"), true);
  assert.equal(canMark("writer"), false);
  assert.equal(canAddEntries("writer"), true);
  assert.equal(canAddEntries("admin"), true);
  assert.equal(canAddEntries("recorder"), false);
  assert.equal(canUndo("admin"), true);
  assert.equal(canUndo("recorder"), false);
  assert.equal(canUndo("writer"), false);
  assert.equal(canManageUsers("admin"), true);
  assert.equal(canExport("admin"), true);
  assert.equal(canExport("writer"), true);
  assert.equal(canExport("recorder"), false);
});

test("unknown roles never gain capabilities", () => {
  assert.equal(normalizeEventRole("editor"), "");
  assert.equal(canMark("editor"), false);
  assert.equal(canUndo(undefined), false);
  assert.equal(eventRoleLabel("admin"), "Admin");
  assert.equal(eventRoleLabel("nonsense"), "Unknown");
});

test("honorifics stripped for search only", () => {
  assert.equal(stripHonorifics("Sh. Raj Kumar Ji"), "Raj Kumar Ji");
  assert.equal(stripHonorifics("Shri Anmol Ji"), "Anmol Ji");
  assert.equal(stripHonorifics("Bs. Ravi Kant Ji"), "Ravi Kant Ji");
  assert.equal(normalizeName("Behan Rekha Devi Ji"), "rekhadeviji");
});

test("phone normalization keeps last 10 digits", () => {
  assert.equal(normalizePhone("+91 94191 98178"), "9419198178");
  assert.equal(normalizePhone("09419198178"), "9419198178");
  assert.equal(normalizePhone(""), "");
});

test("search: name, phone, zone and combinations", () => {
  const rec = fromCompactRow(toCompactRow({
    personId: "p_1", code: "Z12-20-0001", name: "Sh. Ashwani Ji", phone: "9540380751",
    zoneType: "special", zoneNo: "12", zoneName: "Delhi NCR",
    sectorNo: "20", sectorName: "Vikaspuri", branch: "",
    category: "Vadak", role: "Tabla Dholik", instrument: "Tabla, Dholak",
  }));
  const f = rec.f;
  assert.equal(matchRecord(f, "ashwani", "ashwani"), true);
  assert.equal(matchRecord(f, "80751", "80751"), true);
  assert.equal(matchRecord(f, "vikaspuri", "vikaspuri"), true);
  assert.equal(matchRecord(f, "delhi", "delhi"), true);
  assert.equal(matchRecord(f, "12", "12"), true);       // zone number
  assert.equal(matchRecord(f, "20", "20"), true);       // sector number
  assert.equal(matchRecord(f, "ashwani 80751", "ashwani80751"), true);
  assert.equal(matchRecord(f, "ashwani delhi", "ashwanidelhi"), true);
  assert.equal(matchRecord(f, "gayak", "gayak"), false); // category NOT searchable
  assert.equal(matchRecord(f, "99999", "99999"), false);
  assert.equal(matchRecord(f, "", ""), true);
});

test("deterministic person key is stable and area-sensitive", () => {
  const a = makePersonKey({ name: "Sh. Ram Ji", phone: "9419198178", zoneType: "general", zoneNo: "01", branch: "Chowari" });
  const b = makePersonKey({ name: "Ram Ji", phone: "+91 94191 98178", zoneType: "general", zoneNo: "1", branch: "Chowari" });
  assert.equal(a, b); // honorific + phone format + leading zero irrelevant
  const c = makePersonKey({ name: "Ram Ji", phone: "9419198178", zoneType: "general", zoneNo: "03", branch: "Chowari" });
  assert.notEqual(a, c);
  assert.match(a, /^p_[0-9a-f]{8}$/);
});

test("compact row round-trip rebuilds search fields", () => {
  const rec = {
    personId: "p_abc", code: "Z01-0001", name: "Ajit Singh", nameLocal: "अजित सिंह",
    phone: "9419198178", zoneType: "general", zoneNo: "01", zoneName: "Jammu",
    sectorNo: "", sectorName: "", branch: "Chowari", category: "Unspecified",
    role: "Zonal Incharge", instrument: "", needsCheck: true,
  };
  const back = fromCompactRow(toCompactRow(rec));
  assert.equal(back.personId, rec.personId);
  assert.equal(back.nameLocal, rec.nameLocal);
  assert.equal(back.branch, "Chowari");
  assert.equal(back.needsCheck, true);
  assert.ok(back.f.nname.includes("ajitsingh"));
});

test("validateEntry: name + phone + zone required; sector for special", () => {
  const ok = validateEntry({ name: "Ram", phone: "9419198178", zoneType: "general", zoneNo: "01", branch: "Chowari" });
  assert.equal(ok.ok, true);
  assert.equal(ok.normalized.phone, "9419198178");

  const missing = validateEntry({ name: "", phone: "", zoneNo: "" });
  assert.equal(missing.ok, false);
  assert.equal(missing.errors.length, 3);

  const specialNeedsSector = validateEntry({ name: "Ram", phone: "9419198178", zoneType: "special", zoneNo: "12" });
  assert.equal(specialNeedsSector.ok, false);
  assert.ok(specialNeedsSector.errors.some((e) => /Sector/i.test(e)));
});

test("parseUsersEnv defaults role to recorder and skips malformed", () => {
  const parsed = parseUsersEnv("rec1:1234:recorder,Ram:abcd:writer,Admin:9999:admin,bad");
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed.map((u) => u.role), ["recorder", "writer", "admin"]);
  assert.equal(parseUsersEnv("").length, 0);
  assert.equal(parseUsersEnv("x:1111").length, 1);
  assert.equal(parseUsersEnv("x:1111")[0].role, "recorder");
});

test("slug helpers", () => {
  assert.equal(normalizeSlug("  Samagam 2026! "), "samagam-2026");
  assert.equal(isValidSlug("samagam-2026"), true);
  assert.equal(isValidSlug("-bad"), false);
  assert.equal(isValidSlug("bad space"), false);
});

test("mergedMark respects revocation and pending", () => {
  const server = { a: { at: "t1", by: "rec1", revokedAt: null }, b: { at: "t2", by: "rec1", revokedAt: "t3" } };
  assert.deepEqual(mergedMark(server, [], "a"), server.a);
  assert.equal(mergedMark(server, [], "b"), null); // revoked
  assert.deepEqual(mergedMark({}, [{ id: "c", at: "t4" }], "c").at, "t4");
  assert.equal(mergedMark({}, [], "z"), null);
  const records = [{ personId: "a" }, { personId: "b" }, { personId: "c" }];
  assert.equal(countPresent(records, server, [{ id: "c", at: "t4" }]), 2); // a + c, b revoked
});

