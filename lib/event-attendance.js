// lib/event-attendance.js
// Pure, dependency-free logic for the slug-scoped Event Attendance feature
// (separate from GP / Bal-Mahila-EMS attendance). Kept framework-free so it can
// be unit-tested with `node --test` and reused by the API routes and the phone
// app (app/attendance/[slug]/page.js).
//
// Zone / Sector model is the SAME as the existing submissions model:
//   zone_type = "general" | "special"
//   general zones  -> states (e.g. 01 Jammu) and the second value is a branch/place
//   special zones  -> 12 Delhi NCR and 39 Maharashtra, each holding sectors[]
//                      and the second value is a sector (e.g. 20 -> Vikaspuri)
// Resolution against the catalogue happens in lib/zones.js (server side).

// ---------------------------------------------------------------------------
// Roles (event-scoped, independent of the site RBAC)
// ---------------------------------------------------------------------------

export const EVENT_ROLES = Object.freeze({
  RECORDER: "recorder",
  WRITER: "writer",
  ADMIN: "admin",
});

export const EVENT_ROLE_LABELS = Object.freeze({
  [EVENT_ROLES.RECORDER]: "Recorder",
  [EVENT_ROLES.WRITER]: "Writer",
  [EVENT_ROLES.ADMIN]: "Admin",
});

export function isValidEventRole(role) {
  return typeof role === "string" && Object.prototype.hasOwnProperty.call(EVENT_ROLE_LABELS, role);
}

// Coerce unknown roles to "" (no capability) rather than silently upgrading.
export function normalizeEventRole(role) {
  const r = String(role || "").trim().toLowerCase();
  return isValidEventRole(r) ? r : "";
}

export function eventRoleLabel(role) {
  return EVENT_ROLE_LABELS[normalizeEventRole(role)] || "Unknown";
}

// Capabilities — the server enforces these even if a client is modified.
//   recorder — mark present only (shared login, many phones)
//   writer   — add manual entries only (3-4 concurrent writers)
//   admin    — everything, incl. REVOKE (undo) and user management
export function canMark(role) {
  const r = normalizeEventRole(role);
  return r === EVENT_ROLES.RECORDER || r === EVENT_ROLES.ADMIN;
}

export function canUndo(role) {
  return normalizeEventRole(role) === EVENT_ROLES.ADMIN;
}

export function canAddEntries(role) {
  const r = normalizeEventRole(role);
  return r === EVENT_ROLES.WRITER || r === EVENT_ROLES.ADMIN;
}

export function canManageUsers(role) {
  return normalizeEventRole(role) === EVENT_ROLES.ADMIN;
}

export function canExport(role) {
  const r = normalizeEventRole(role);
  return r === EVENT_ROLES.ADMIN || r === EVENT_ROLES.WRITER;
}

// ---------------------------------------------------------------------------
// Normalization / search
// ---------------------------------------------------------------------------

export function normSearch(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function digitsOnly(s) {
  return String(s || "").replace(/\D/g, "");
}

const HONORIFIC = /^(shri|shree|sh|smt|sushri|bs|bn|behan|behn|bhai|brother|sister|dr|mr|mrs|ms|master|baby)\.?\s+/i;

// Strip leading honorifics so "Sh. Raj Kumar Ji" matches a search for "raj kumar".
export function stripHonorifics(name) {
  let s = String(name || "").replace(/\s+/g, " ").trim();
  let changed = true;
  while (changed) {
    changed = false;
    const next = s.replace(HONORIFIC, "");
    if (next !== s) {
      s = next.trim();
      changed = true;
    }
  }
  return s;
}

export function normalizeName(name) {
  return normSearch(stripHonorifics(name));
}

// Digits only; when a country code / leading zero is present keep the last 10.
export function normalizePhone(phone) {
  let d = digitsOnly(phone);
  if (d.length > 10) d = d.slice(-10);
  return d;
}

// Zone/sector keys: uppercase, no spaces, leading zeros dropped ("01" == "1",
// "01A" == "1A"). Mirrors lib/zones.js zoneKey().
export function zoneKeyNorm(v) {
  return String(v || "").trim().toUpperCase().replace(/\s+/g, "").replace(/^0+(?=\d)/, "");
}


// ---------------------------------------------------------------------------
// Civil day (yyyy-mm-dd) — same IST convention as the other attendance apps
// ---------------------------------------------------------------------------

export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function istTodayISO(nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(nowMs); // en-CA -> yyyy-mm-dd
}

export function istDayOf(iso, nowMs = Date.now()) {
  const d = iso ? new Date(iso) : new Date(nowMs);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d.getTime());
}

// ---------------------------------------------------------------------------
// Deterministic person id (stable across re-imports + concurrent writer adds)
// ---------------------------------------------------------------------------

// FNV-1a 32-bit -> 8 hex chars. Small pure hash; collision chance for a few
// thousand people is negligible and the importer guards against it.
export function hashKey(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// Same person -> same id. Two concurrent writers adding the same name+phone+area
// therefore collide on the PRIMARY KEY and cannot create duplicates.
export function makePersonKey({ name, phone, zoneType, zoneNo, sectorNo, branch } = {}) {
  const parts = [
    normalizeName(name),
    normalizePhone(phone),
    normSearch(zoneType),
    zoneKeyNorm(zoneNo),
    zoneKeyNorm(sectorNo),
    normSearch(branch),
  ].join("|");
  return "p_" + hashKey(parts);
}

export function shortCode(personId) {
  return String(personId || "").replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
}

// ---------------------------------------------------------------------------
// Search fields + multi-token match (name + phone + zone only, per spec)
// ---------------------------------------------------------------------------

export function searchFields(rec) {
  return {
    nname: normalizeName(rec.name),
    nphone: normalizePhone(rec.phone),
    nzone: normSearch(rec.zoneNo) + normSearch(rec.zoneName),
    nsector: normSearch(rec.sectorNo) + normSearch(rec.sectorName) + normSearch(rec.branch),
    ncode: normSearch(rec.code),
  };
}

// One query may mix name / phone / zone / sector. Every token must match.
//   digits  -> phone digits, zone/sector number, or code
//   letters -> name, zone name, sector/branch name, or code
export function matchRecord(f, query, nq) {
  if (!nq) return true;
  const tokens = String(query || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const t of tokens) {
    if (/^\d+$/.test(t)) {
      const d = digitsOnly(t);
      if (!(f.nphone.includes(d) || f.nzone.includes(d) || f.nsector.includes(d) || f.ncode.includes(d))) {
        return false;
      }
    } else {
      const n = normSearch(t);
      if (!(f.nname.includes(n) || f.nzone.includes(n) || f.nsector.includes(n) || f.ncode.includes(n))) {
        return false;
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Compact roster rows (small one-time payload for the phones)
// ---------------------------------------------------------------------------
// [personId, code, name, nameLocal, phone, zoneType, zoneNo, zoneName,
//  sectorNo, sectorName, branch, category, role, instrument, needsCheck]

export function toCompactRow(r) {
  return [
    r.personId,
    r.code || "",
    r.name || "",
    r.nameLocal || "",
    r.phone || "",
    r.zoneType || "",
    r.zoneNo || "",
    r.zoneName || "",
    r.sectorNo || "",
    r.sectorName || "",
    r.branch || "",
    r.category || "",
    r.role || "",
    r.instrument || "",
    r.needsCheck ? 1 : 0,
  ];
}

export function fromCompactRow(row) {
  const rec = {
    personId: row[0],
    code: row[1] || "",
    name: row[2] || "(name not given)",
    nameLocal: row[3] || "",
    phone: row[4] || "",
    zoneType: row[5] || "",
    zoneNo: row[6] || "",
    zoneName: row[7] || "",
    sectorNo: row[8] || "",
    sectorName: row[9] || "",
    branch: row[10] || "",
    category: row[11] || "",
    role: row[12] || "",
    instrument: row[13] || "",
    needsCheck: !!row[14],
  };
  rec.f = searchFields(rec);
  return rec;
}

// Human label for the area line on a card.
export function areaLabel(rec) {
  const zone = [rec.zoneNo, rec.zoneName].filter(Boolean).join(" ");
  const sector = rec.zoneType === "special"
    ? [rec.sectorNo, rec.sectorName].filter(Boolean).join(" ")
    : rec.branch || rec.sectorName || "";
  return [zone, sector].filter(Boolean).join(" · ");
}

// ---------------------------------------------------------------------------
// Mark merge (server marks + this device's optimistic marks)
// ---------------------------------------------------------------------------

// serverMarks: { personId: { at, by, revokedAt } }
// pending:     [{ id, at }]
export function mergedMark(serverMarks, pending, id) {
  const s = serverMarks[id];
  if (s) return s.revokedAt ? null : s;
  const p = (pending || []).find((x) => x.id === id);
  return p ? { at: p.at, by: p.by || "this device (unsent)", revokedAt: null } : null;
}

export function countPresent(records, serverMarks, pending) {
  let n = 0;
  for (const r of records) {
    if (mergedMark(serverMarks, pending, r.personId || r.id)) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Writer form schema + entry validation
// ---------------------------------------------------------------------------

export const DEFAULT_EVENT_FIELDS = Object.freeze([
  { key: "name", label: "Name", type: "text", required: true },
  { key: "phone", label: "Phone", type: "tel", required: true },
  { key: "area", label: "Zone / Sector", type: "area", required: true },
  { key: "category", label: "Category", type: "text", required: false },
  { key: "role", label: "Role", type: "text", required: false },
  { key: "instrument", label: "Instrument / Skill", type: "text", required: false },
]);

// Validate a writer entry. Required: name, phone, and a resolved zone
// (plus a sector when the zone is a special zone such as Delhi / Maharashtra).
export function validateEntry(input = {}) {
  const errors = [];
  const name = String(input.name || "").trim();
  const phone = normalizePhone(input.phone);
  const zoneType = input.zoneType === "special" ? "special" : "general";
  const zoneNo = String(input.zoneNo || "").trim();
  const sectorNo = String(input.sectorNo || "").trim();
  const zoneName = String(input.zoneName || "").trim();
  const sectorName = String(input.sectorName || "").trim();
  const branch = String(input.branch || "").trim();

  if (!name) errors.push("Name is required");
  if (!phone || phone.length < 6) errors.push("A valid phone number is required");
  if (!zoneNo) errors.push("Zone is required");
  if (zoneType === "special" && !sectorNo) errors.push("Sector is required");

  return {
    ok: errors.length === 0,
    errors,
    normalized: {
      name,
      phone,
      zoneType,
      zoneNo,
      zoneName,
      sectorNo: zoneType === "special" ? sectorNo : "",
      sectorName: zoneType === "special" ? sectorName : "",
      branch: zoneType === "special" ? "" : branch || sectorName,
      category: String(input.category || "").trim(),
      role: String(input.role || "").trim(),
      instrument: String(input.instrument || "").trim(),
    },
  };
}

// ---------------------------------------------------------------------------
// Accounts: "username:pin:role:name,..." (role defaults to recorder)
// ---------------------------------------------------------------------------

export function parseUsersEnv(raw, fallback = []) {
  const entries = String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [username, pin, role, name] = s.split(":").map((x) => x.trim());
      if (!username || !pin) return null;
      return {
        username,
        pin,
        role: isValidEventRole(role) ? role : EVENT_ROLES.RECORDER,
        name: name || username,
      };
    })
    .filter(Boolean);
  return entries.length ? entries : fallback || [];
}

// ---------------------------------------------------------------------------
// Slug helpers
// ---------------------------------------------------------------------------

export function normalizeSlug(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function isValidSlug(s) {
  return /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/.test(String(s || ""));
}



