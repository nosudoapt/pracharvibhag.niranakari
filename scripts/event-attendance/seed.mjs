// scripts/event-attendance/seed.mjs
// Push an extracted roster JSON into Neon for a slug.
//
//   node scripts/event-attendance/seed.mjs --slug samagam-2026 \
//     --title "Samagam Attendance" [--subtitle "..."] [--date 2026-12-05] \
//     --users "recorder:1234:recorder,writer:abcd:writer" --commit
//
// Without --commit it only prints a dry run. Re-running is idempotent: existing
// (slug, person_id) rows are left untouched.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  ensureEvent,
  updateEvent,
  importEventRoster,
  replaceEventRoster,
  upsertEventUser,
} from "../../lib/event-attendance-db.js";
import { normalizeSlug, parseUsersEnv, EVENT_ROLES } from "../../lib/event-attendance.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      out[key] = val;
    }
  }
  return out;
}

// Minimal .env.local loader (no dependency), so DATABASE_URL is picked up.
function loadEnv() {
  const f = path.join(ROOT, ".env.local");
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  const slug = normalizeSlug(args.slug || "event");
  const file = args.file ? path.resolve(args.file) : path.join(__dirname, `${slug}-roster.json`);
  if (!fs.existsSync(file)) {
    console.error("Roster JSON not found:", file);
    console.error("Run extract-xlsx.mjs first.");
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const records = data.records || [];

  console.log("Slug:    ", slug);
  console.log("Source:  ", file);
  console.log("Records: ", records.length);
  if (data.stats) console.log("Stats:   ", data.stats);
  for (const r of records.slice(0, 3)) {
    console.log("  sample:", r.code, "|", r.name, "|", r.phone || "(no phone)", "|", r.zoneNo, r.zoneName);
  }

  if (args.fresh) {
    console.log("Mode:     FRESH (deletes this event's roster + marks, then imports)");
  }

  if (!args.commit) {
    console.log("\nDRY RUN — nothing written. Re-run with --commit to push to the database.");
    return;
  }
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set (expected in .env.local).");
    process.exit(1);
  }

  const title = args.title || "Samagam Attendance";
  const subtitle = args.subtitle || "";
  const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || "")) ? args.date : "";

  await ensureEvent(slug, { title, subtitle, eventDate: eventDate || undefined });
  await updateEvent(slug, { title, subtitle, eventDate: eventDate || undefined });

  const res = args.fresh
    ? await replaceEventRoster(slug, records)
    : await importEventRoster(slug, records);
  if (args.fresh) console.log("Replaced with:", res.inserted, "of", res.total, "rows (full refresh)");
  else console.log("Inserted new rows:", res.inserted, "of", res.total, "(existing rows untouched)");

  const usersRaw = args.users || process.env.EVENT_ATTENDANCE_USERS || "";
  const users = parseUsersEnv(usersRaw, []);
  for (const u of users) {
    await upsertEventUser(slug, { username: u.username, name: u.name, pin: u.pin, role: u.role, active: true });
    console.log("  account:", u.username, "->", u.role);
  }

  const adminPin = args["admin-pin"] || process.env.EVENT_ADMIN_PIN || "event-admin-1234";
  await upsertEventUser(slug, { username: "admin", name: "Admin", pin: adminPin, role: EVENT_ROLES.ADMIN, active: true });
  console.log("  account: admin -> admin (change the PIN in the admin console)");

  console.log("\nDone. Open /attendance/" + slug + " to sign in.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
