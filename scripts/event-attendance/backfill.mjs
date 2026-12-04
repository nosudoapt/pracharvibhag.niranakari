// scripts/event-attendance/backfill.mjs
// Mark every writer-added roster row present for the active day.
// Idempotent: rows already marked (or revoked) are left untouched.
//
//   node scripts/event-attendance/backfill.mjs --slug samagam-2026

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  ensureEvent,
  backfillWriterMarks,
  getEventCounts,
} from "../../lib/event-attendance-db.js";
import { normalizeSlug, istTodayISO } from "../../lib/event-attendance.js";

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
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set (expected in .env.local).");
    process.exit(1);
  }
  const event = await ensureEvent(slug);
  const day = event.eventDate || istTodayISO();
  const before = await getEventCounts(slug, day);
  const res = await backfillWriterMarks(slug, day);
  const after = await getEventCounts(slug, day);
  console.log("Slug:", slug, "| active day:", day);
  console.log("Before : present", before.present, "of", before.total);
  console.log("Marked :", res.marked, "writer-added rows backfilled");
  console.log("After  : present", after.present, "of", after.total);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
