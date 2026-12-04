// lib/event-attendance-db.js
// Persistence for the slug-scoped Event Attendance feature.
//
// Conventions copied from lib/gp-attendance-db.js / lib/bal-attendance-db.js:
// lazily-initialised neon() client, idempotent ensureSchema() guarded by a
// module-level promise, tagged-template SQL.
//
// Concurrency story (10 recorders + 3-4 writers at once):
//   marks  -> PRIMARY KEY (slug, person_id, marked_on); a mark is an idempotent
//             upsert and REVOKE is a soft delete (revoked_at) so every phone can
//             learn about it on its next sync.
//   roster -> PRIMARY KEY (slug, person_id) with a DETERMINISTIC person_id, so
//             two writers adding the same person cannot create a duplicate.

import crypto from "crypto";
import { makeNeon } from "./neon-connection.js";
import {
  EVENT_ROLES,
  normalizeEventRole,
  isValidEventRole,
  normalizeSlug,
  isValidSlug,
  parseUsersEnv,
  makePersonKey,
  shortCode,
  istTodayISO,
} from "./event-attendance.js";

let sqlClient = null;
let schemaPromise = null;
const seededSlugs = new Set();

function sql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  if (!sqlClient) sqlClient = makeNeon(connectionString);
  return sqlClient;
}

// ---------------------------------------------------------------------------
// Schema (idempotent)
// ---------------------------------------------------------------------------

export async function ensureEventSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const db = sql();
      await db`
        CREATE TABLE IF NOT EXISTS event_attendance_events (
          slug text PRIMARY KEY,
          title text NOT NULL DEFAULT '',
          subtitle text NOT NULL DEFAULT '',
          event_date date,
          fields jsonb NOT NULL DEFAULT '[]'::jsonb,
          active boolean NOT NULL DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await db`
        CREATE TABLE IF NOT EXISTS event_attendance_roster (
          slug text NOT NULL,
          person_id text NOT NULL,
          code text NOT NULL DEFAULT '',
          name text NOT NULL DEFAULT '',
          name_local text NOT NULL DEFAULT '',
          phone text NOT NULL DEFAULT '',
          zone_type text NOT NULL DEFAULT '',
          zone_no text NOT NULL DEFAULT '',
          zone_name text NOT NULL DEFAULT '',
          sector_no text NOT NULL DEFAULT '',
          sector_name text NOT NULL DEFAULT '',
          branch text NOT NULL DEFAULT '',
          category text NOT NULL DEFAULT '',
          role text NOT NULL DEFAULT '',
          instrument text NOT NULL DEFAULT '',
          designation text NOT NULL DEFAULT '',
          notes text NOT NULL DEFAULT '',
          needs_check boolean NOT NULL DEFAULT false,
          source text NOT NULL DEFAULT 'import',
          created_by text NOT NULL DEFAULT '',
          created_at timestamptz NOT NULL DEFAULT now(),
          meta jsonb NOT NULL DEFAULT '{}'::jsonb,
          PRIMARY KEY (slug, person_id)
        )
      `;
      await db`CREATE INDEX IF NOT EXISTS event_roster_zone_idx ON event_attendance_roster (slug, zone_no, sector_no)`;
      await db`
        CREATE TABLE IF NOT EXISTS event_attendance_marks (
          slug text NOT NULL,
          person_id text NOT NULL,
          marked_on date NOT NULL,
          at timestamptz NOT NULL DEFAULT now(),
          by text NOT NULL DEFAULT '',
          source text NOT NULL DEFAULT 'live',
          revoked_at timestamptz,
          revoked_by text NOT NULL DEFAULT '',
          PRIMARY KEY (slug, person_id, marked_on)
        )
      `;
      await db`CREATE INDEX IF NOT EXISTS event_marks_day_idx ON event_attendance_marks (slug, marked_on)`;
      await db`CREATE INDEX IF NOT EXISTS event_marks_at_idx ON event_attendance_marks (slug, at DESC)`;
      await db`
        CREATE TABLE IF NOT EXISTS event_attendance_users (
          slug text NOT NULL,
          username text NOT NULL,
          name text,
          role text NOT NULL DEFAULT 'recorder',
          pin_hash text NOT NULL,
          salt text NOT NULL,
          active boolean NOT NULL DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now(),
          last_login_at timestamptz,
          PRIMARY KEY (slug, username)
        )
      `;
    })();
  }
  return schemaPromise;
}

// ---------------------------------------------------------------------------
// PIN hashing (scrypt + per-user salt) — same scheme as the other attendance apps
// ---------------------------------------------------------------------------

export function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), String(salt), 32).toString("hex");
}

export function makeSalt() {
  return crypto.randomBytes(16).toString("hex");
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

// ---------------------------------------------------------------------------
// Event bootstrap + field-team accounts
// ---------------------------------------------------------------------------

// Create the event row (and seed accounts) if missing. Safe to call on every
// login/roster load — it is one SELECT in the common case.
export async function ensureEvent(slug, defaults = {}) {
  const s = normalizeSlug(slug);
  if (!isValidSlug(s)) throw new Error("Invalid slug");
  await ensureEventSchema();
  const db = sql();

  let rows = await db`
    SELECT slug, title, subtitle, event_date::text AS event_date, fields, active, created_at
    FROM event_attendance_events WHERE slug = ${s}
  `;
  if (!rows.length) {
    const title = String(defaults.title || s).slice(0, 200);
    const subtitle = String(defaults.subtitle || "").slice(0, 400);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(defaults.eventDate || ""))
      ? defaults.eventDate
      : istTodayISO();
    const fields = JSON.stringify(
      Array.isArray(defaults.fields) && defaults.fields.length ? defaults.fields : []
    );
    await db`
      INSERT INTO event_attendance_events (slug, title, subtitle, event_date, fields)
      VALUES (${s}, ${title}, ${subtitle}, ${day}::date, ${fields}::jsonb)
      ON CONFLICT (slug) DO NOTHING
    `;
    rows = await db`
      SELECT slug, title, subtitle, event_date::text AS event_date, fields, active, created_at
      FROM event_attendance_events WHERE slug = ${s}
    `;
  }

  if (!seededSlugs.has(s)) {
    await seedEventUsers(s);
    seededSlugs.add(s);
  }
  return mapEvent(rows[0]);
}

// Update event details (title/subtitle/day/fields). Used by the seeder; each
// value is optional and COALESCE keeps whatever is already stored.
export async function updateEvent(slug, { title, subtitle, eventDate, fields } = {}) {
  await ensureEventSchema();
  const db = sql();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(eventDate || "")) ? eventDate : null;
  await db`
    UPDATE event_attendance_events SET
      title = COALESCE(${title != null ? String(title).slice(0, 200) : null}, title),
      subtitle = COALESCE(${subtitle != null ? String(subtitle).slice(0, 400) : null}, subtitle),
      event_date = COALESCE(${day}::date, event_date),
      fields = COALESCE(${fields ? JSON.stringify(fields) : null}::jsonb, fields)
    WHERE slug = ${slug}
  `;
}

function mapEvent(row) {
  if (!row) return null;
  return {
    slug: row.slug,
    title: row.title || row.slug,
    subtitle: row.subtitle || "",
    eventDate: row.event_date ? String(row.event_date).slice(0, 10) : "",
    fields: Array.isArray(row.fields) ? row.fields : [],
    active: !!row.active,
    createdAt: row.created_at,
  };
}

async function seedEventUsers(slug) {
  const db = sql();
  const [row] = await db`SELECT COUNT(*)::int AS n FROM event_attendance_users WHERE slug = ${slug}`;
  if (row?.n > 0) return;

  const entries = parseUsersEnv(process.env.EVENT_ATTENDANCE_USERS, []);
  if (entries.length) {
    for (const e of entries) {
      await insertUser(slug, e);
    }
    return;
  }
  // Break-glass admin so the console is always operable.
  const pin = process.env.EVENT_ADMIN_PIN || "event-admin-1234";
  console.warn(
    "[event-attendance] EVENT_ATTENDANCE_USERS not set — seeded default admin (username: admin). Change its PIN in the admin console."
  );
  await insertUser(slug, { username: "admin", pin, role: EVENT_ROLES.ADMIN, name: "Admin" });
}

async function insertUser(slug, { username, pin, role, name }) {
  const db = sql();
  const u = normalizeUsername(username);
  if (!u || !pin) return;
  const r = isValidEventRole(role) ? role : EVENT_ROLES.RECORDER;
  const salt = makeSalt();
  await db`
    INSERT INTO event_attendance_users (slug, username, name, role, pin_hash, salt, active)
    VALUES (${slug}, ${u}, ${name || u}, ${r}, ${hashPin(pin, salt)}, ${salt}, true)
    ON CONFLICT (slug, username) DO NOTHING
  `;
}

export async function verifyEventUser(slug, username, password) {
  const u = normalizeUsername(username);
  if (!u || !password) return null;
  await ensureEvent(slug);
  const db = sql();
  const rows = await db`
    SELECT username, name, role, pin_hash, salt, active
    FROM event_attendance_users WHERE slug = ${slug} AND username = ${u}
  `;
  const row = rows[0];
  if (!row || !row.active) return null;
  if (!safeEqualHex(row.pin_hash, hashPin(password, row.salt))) return null;
  await db`
    UPDATE event_attendance_users SET last_login_at = now()
    WHERE slug = ${slug} AND username = ${u}
  `;
  const role = normalizeEventRole(row.role);
  if (!role) return null;
  return { username: row.username, name: row.name || row.username, role };
}

// Authoritative role/active lookup — routes use this instead of trusting the
// role embedded in the signed cookie (so disabling an account is immediate).
export async function getEventUser(slug, username) {
  const u = normalizeUsername(username);
  if (!u) return null;
  await ensureEventSchema();
  const db = sql();
  const rows = await db`
    SELECT username, name, role, active
    FROM event_attendance_users WHERE slug = ${slug} AND username = ${u}
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    username: row.username,
    name: row.name || row.username,
    role: normalizeEventRole(row.role),
    active: !!row.active,
  };
}

// ---------------------------------------------------------------------------
// Account management (admin console)
// ---------------------------------------------------------------------------

export async function listEventUsers(slug) {
  await ensureEventSchema();
  const db = sql();
  return db`
    SELECT username, name, role, active, created_at, last_login_at
    FROM event_attendance_users
    WHERE slug = ${slug}
    ORDER BY active DESC, username ASC
  `;
}

// `pin` optional on update (keeps the existing PIN).
export async function upsertEventUser(slug, { username, name, pin, role, active }) {
  const u = normalizeUsername(username);
  if (!u) throw new Error("username required");
  const r = isValidEventRole(role) ? role : EVENT_ROLES.RECORDER;
  const a = active === undefined ? true : !!active;
  await ensureEventSchema();
  const db = sql();
  if (pin) {
    const salt = makeSalt();
    await db`
      INSERT INTO event_attendance_users (slug, username, name, role, pin_hash, salt, active)
      VALUES (${slug}, ${u}, ${name || u}, ${r}, ${hashPin(pin, salt)}, ${salt}, ${a})
      ON CONFLICT (slug, username) DO UPDATE
        SET name = ${name || u}, role = ${r}, active = ${a},
            pin_hash = ${hashPin(pin, salt)}, salt = ${salt}
    `;
  } else {
    await db`
      UPDATE event_attendance_users SET name = ${name || u}, role = ${r}, active = ${a}
      WHERE slug = ${slug} AND username = ${u}
    `;
  }
  const rows = await db`
    SELECT username, name, role, active, created_at, last_login_at
    FROM event_attendance_users WHERE slug = ${slug} AND username = ${u}
  `;
  return rows[0] || null;
}

export async function setEventUserActive(slug, username, active) {
  const u = normalizeUsername(username);
  await ensureEventSchema();
  const db = sql();
  return db`
    UPDATE event_attendance_users SET active = ${!!active}
    WHERE slug = ${slug} AND username = ${u}
    RETURNING username, name, role, active
  `;
}

// ---------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------

function mapRosterRow(r) {
  return {
    personId: r.person_id,
    code: r.code || "",
    name: r.name || "",
    nameLocal: r.name_local || "",
    phone: r.phone || "",
    zoneType: r.zone_type || "",
    zoneNo: r.zone_no || "",
    zoneName: r.zone_name || "",
    sectorNo: r.sector_no || "",
    sectorName: r.sector_name || "",
    branch: r.branch || "",
    category: r.category || "",
    role: r.role || "",
    instrument: r.instrument || "",
    designation: r.designation || "",
    notes: r.notes || "",
    needsCheck: !!r.needs_check,
    source: r.source || "import",
    createdBy: r.created_by || "",
    createdAt: r.created_at,
  };
}

export async function getEventRoster(slug) {
  await ensureEventSchema();
  const db = sql();
  const rows = await db`
    SELECT person_id, code, name, name_local, phone, zone_type, zone_no, zone_name,
           sector_no, sector_name, branch, category, role, instrument, designation,
           notes, needs_check, source, created_by, created_at
    FROM event_attendance_roster
    WHERE slug = ${slug}
    ORDER BY zone_no ASC, sector_no ASC, name ASC
  `;
  return rows.map(mapRosterRow);
}

// Fast bulk import (used by scripts/event-attendance/seed.mjs). Chunked
// multi-row INSERT so 1000+ rows take a handful of round trips.
export async function importEventRoster(slug, records = []) {
  await ensureEventSchema();
  const db = sql();
  const COLS = [
    "slug", "person_id", "code", "name", "name_local", "phone", "zone_type",
    "zone_no", "zone_name", "sector_no", "sector_name", "branch", "category",
    "role", "instrument", "designation", "notes", "needs_check", "source",
    "created_by", "meta",
  ];
  let inserted = 0;
  const CHUNK = 250;
  for (let start = 0; start < records.length; start += CHUNK) {
    const chunk = records.slice(start, start + CHUNK);
    const values = [];
    const params = [];
    let p = 1;
    for (const r of chunk) {
      const cells = [];
      for (const col of COLS) {
        cells.push(col === "meta" ? `$${p++}::jsonb` : `$${p++}`);
      }
      values.push(`(${cells.join(",")})`);
      params.push(
        slug, r.personId, r.code || "", r.name || "", r.nameLocal || "",
        r.phone || "", r.zoneType || "", r.zoneNo || "", r.zoneName || "",
        r.sectorNo || "", r.sectorName || "", r.branch || "", r.category || "",
        r.role || "", r.instrument || "", r.designation || "", r.notes || "",
        !!r.needsCheck, r.source || "import", r.createdBy || "import",
        JSON.stringify(r.meta || {})
      );
    }
    const text =
      `INSERT INTO event_attendance_roster (${COLS.join(", ")}) VALUES ` +
      values.join(",") +
      ` ON CONFLICT (slug, person_id) DO NOTHING RETURNING person_id`;
    const res = await db.query(text, params);
    inserted += Array.isArray(res) ? res.length : 0;
  }
  return { inserted, total: records.length };
}

// Full refresh: wipe this event's roster + marks, then import the new file.
// Use ONLY when the file is authoritative and there is no attendance to keep
// (the seeder prints a warning and requires --fresh explicitly).
export async function replaceEventRoster(slug, records = []) {
  await ensureEventSchema();
  const db = sql();
  await db`DELETE FROM event_attendance_marks WHERE slug = ${slug}`;
  await db`DELETE FROM event_attendance_roster WHERE slug = ${slug}`;
  return importEventRoster(slug, records);
}

// Every person a writer/admin adds at the gate is present by definition. Mark
// all writer-added roster rows present for the active day (idempotent — already
// marked / revoked rows are left as they are).
export async function backfillWriterMarks(slug, day) {
  await ensureEventSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO event_attendance_marks (slug, person_id, marked_on, at, by, source)
    SELECT r.slug, r.person_id, ${day}::date, COALESCE(r.created_at, now()),
           COALESCE(NULLIF(r.created_by, ''), 'writer'), 'writer'
    FROM event_attendance_roster r
    WHERE r.slug = ${slug} AND r.source = 'writer'
    ON CONFLICT (slug, person_id, marked_on) DO NOTHING
    RETURNING person_id
  `;
  return { marked: rows.length };
}

// Writer entries (few rows at a time). Deterministic personId + ON CONFLICT
// makes concurrent writers safe.
export async function addEventEntries(slug, entries = [], by = "") {
  await ensureEventSchema();
  const db = sql();
  const added = [];
  for (const r of entries.slice(0, 500)) {
    const personId = r.personId || makePersonKey(r);
    const code = r.code || shortCode(personId);
    const rows = await db`
      INSERT INTO event_attendance_roster
        (slug, person_id, code, name, name_local, phone, zone_type, zone_no, zone_name,
         sector_no, sector_name, branch, category, role, instrument, designation,
         notes, needs_check, source, created_by, meta)
      VALUES
        (${slug}, ${personId}, ${code}, ${r.name || ""}, ${r.nameLocal || ""}, ${r.phone || ""},
         ${r.zoneType || ""}, ${r.zoneNo || ""}, ${r.zoneName || ""}, ${r.sectorNo || ""},
         ${r.sectorName || ""}, ${r.branch || ""}, ${r.category || ""}, ${r.role || ""},
         ${r.instrument || ""}, ${r.designation || ""}, ${r.notes || ""}, ${!!r.needsCheck},
         ${r.source || "writer"}, ${by || ""}, ${JSON.stringify(r.meta || {})}::jsonb)
      ON CONFLICT (slug, person_id) DO NOTHING
      RETURNING person_id, code, name, name_local, phone, zone_type, zone_no, zone_name,
                sector_no, sector_name, branch, category, role, instrument,
                designation, notes, needs_check, source, created_by, created_at
    `;
    if (rows[0]) added.push(mapRosterRow(rows[0]));
    else added.push({ duplicate: true, personId, name: r.name });
  }
  return { added };
}

export async function deleteEventEntry(slug, personId) {
  await ensureEventSchema();
  const db = sql();
  const rows = await db`
    DELETE FROM event_attendance_roster
    WHERE slug = ${slug} AND person_id = ${personId}
    RETURNING person_id
  `;
  await db`DELETE FROM event_attendance_marks WHERE slug = ${slug} AND person_id = ${personId}`;
  return { removed: rows.length };
}

// ---------------------------------------------------------------------------
// Marks (present / revoked)
// ---------------------------------------------------------------------------
// A mark is an idempotent PK upsert. Re-marking an active mark changes nothing
// (the first mark's moment is preserved). Re-marking a REVOKED one re-activates
// it. Revoke is a soft delete so every phone learns about it on the next sync.

export async function markEvent(slug, day, marks = [], by = "", source = "live") {
  await ensureEventSchema();
  const db = sql();
  let updated = 0;
  for (const m of marks.slice(0, 5000)) {
    const pid = String(m.id || m.personId || "").trim();
    if (!pid) continue;
    const at = m.at ? new Date(m.at) : new Date();
    const atIso = Number.isNaN(at.getTime()) ? new Date().toISOString() : at.toISOString();
    const rows = await db`
      INSERT INTO event_attendance_marks (slug, person_id, marked_on, at, by, source)
      VALUES (${slug}, ${pid}, ${day}::date, ${atIso}::timestamptz, ${by || ""}, ${source})
      ON CONFLICT (slug, person_id, marked_on) DO UPDATE
        SET revoked_at = NULL, revoked_by = ''
        WHERE event_attendance_marks.revoked_at IS NOT NULL
      RETURNING person_id
    `;
    updated += rows.length;
  }
  return { updated };
}

// ADMIN ONLY (enforced by the route): revoke attendance.
export async function unmarkEvent(slug, day, entries = [], by = "") {
  await ensureEventSchema();
  const db = sql();
  let removed = 0;
  for (const e of entries.slice(0, 5000)) {
    const pid = String(e.id || e.personId || "").trim();
    if (!pid) continue;
    const rows = await db`
      UPDATE event_attendance_marks
      SET revoked_at = now(), revoked_by = ${by || ""}
      WHERE slug = ${slug} AND person_id = ${pid} AND marked_on = ${day}::date
        AND revoked_at IS NULL
      RETURNING person_id
    `;
    removed += rows.length;
  }
  return { removed };
}

export async function getEventMarks(slug, day) {
  await ensureEventSchema();
  const db = sql();
  const rows = await db`
    SELECT person_id, at, by, revoked_at
    FROM event_attendance_marks
    WHERE slug = ${slug} AND marked_on = ${day}::date
    ORDER BY at DESC
  `;
  const map = {};
  for (const r of rows) {
    map[r.person_id] = { at: r.at, by: r.by || "", revokedAt: r.revoked_at || null };
  }
  return map;
}

// Exact counts (server-computed, never accumulated client-side).
export async function getEventCounts(slug, day) {
  await ensureEventSchema();
  const db = sql();
  const [overall] = await db`
    SELECT COUNT(*)::int AS total FROM event_attendance_roster WHERE slug = ${slug}
  `;
  const [present] = await db`
    SELECT COUNT(*)::int AS present
    FROM event_attendance_marks
    WHERE slug = ${slug} AND marked_on = ${day}::date AND revoked_at IS NULL
  `;
  const zoneRows = await db`
    SELECT r.zone_no, r.zone_name, COUNT(*)::int AS total, COUNT(m.person_id)::int AS present
    FROM event_attendance_roster r
    LEFT JOIN event_attendance_marks m
      ON m.slug = r.slug AND m.person_id = r.person_id
      AND m.marked_on = ${day}::date AND m.revoked_at IS NULL
    WHERE r.slug = ${slug}
    GROUP BY r.zone_no, r.zone_name
    ORDER BY r.zone_no ASC
  `;
  return {
    total: overall?.total || 0,
    present: present?.present || 0,
    byZone: zoneRows.map((z) => ({
      zoneNo: z.zone_no || "",
      zoneName: z.zone_name || "",
      total: z.total,
      present: z.present,
    })),
  };
}

// Marks changed recently (new or revoked) — the lightweight poll payload.
export async function getEventRecentMarks(slug, { minutes = 20, limit = 2000 } = {}) {
  await ensureEventSchema();
  const db = sql();
  const lim = Math.min(Math.max(1, Number(limit) || 2000), 5000);
  const mins = Math.min(Math.max(1, Number(minutes) || 20), 1440);
  const rows = await db`
    SELECT person_id, at, by, revoked_at
    FROM event_attendance_marks
    WHERE slug = ${slug}
      AND (
        at >= now() - ${`${mins} minutes`}::interval
        OR revoked_at >= now() - ${`${mins} minutes`}::interval
      )
    ORDER BY GREATEST(at, COALESCE(revoked_at, at)) DESC
    LIMIT ${lim}
  `;
  return rows.map((r) => ({
    id: r.person_id,
    at: r.at,
    by: r.by || "",
    revokedAt: r.revoked_at || null,
  }));
}





