// scripts/mock/run-sample-lists.mjs
//
// LOCAL-ONLY sample generator. Reads the real sector names and active
// pracharak records with SELECTs, builds the deterministic mock dataset and
// prints/saves the January 2027 (5 Sundays) and February 2027 (4 Sundays)
// sample lists. Never writes to the database.
//
// Run: node --env-file=.env.local scripts/mock/run-sample-lists.mjs

import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import { buildMockDataset } from "./mock-build.mjs";
import { generateSundayDutyPlan } from "../../lib/duty-sunday-planner.js";

const OUT_DIR = path.join(process.cwd(), "scripts", "mock", "out");
const SEED = 20270101;
const MONTHS = [
  { year: 2027, month: 1, label: "January 2027" },
  { year: 2027, month: 2, label: "February 2027" },
];

function shortDate(dateStr) {
  const [, m, d] = dateStr.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(d).padStart(2, "0")} ${names[m - 1]}`;
}

function cellFor(assignmentsByKey, branchId, date) {
  const a = assignmentsByKey.get(`${branchId}|${date}`);
  if (!a) return "—";
  if (a.kind === "discourse") return "Discourse";
  if (a.kind === "local") return "Local Pracharak";
  if (a.status === "unfilled") return "Unfilled";
  return `Outside: ${a.pracharakName}`;
}

function printSectorSheet({ title, plan, sector, branches }) {
  const list = branches
    .filter((b) => b.sectorId === sector.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const byKey = new Map(plan.assignments.map((a) => [`${a.branchId}|${a.date}`, a]));
  const sundays = plan.sundays;

  console.log(`\n  ${title} — sector sheet: ${sector.name} (${list.length} branches)`);
  const headers = ["Branch", ...sundays.map((s) => shortDate(s.date))];
  const widths = [42, ...sundays.map(() => 24)];
  console.log("  " + headers.map((h, i) => String(h).padEnd(widths[i])).join(" "));
  console.log("  " + widths.map((w) => "-".repeat(w)).join(" "));
  for (const b of list) {
    const cells = [b.name, ...sundays.map((s) => cellFor(byKey, b.id, s.date))];
    console.log("  " + cells.map((c, i) => String(c).padEnd(widths[i]).slice(0, widths[i])).join(" "));
  }
}

// One "top blocker" per unfilled slot, so the report reads like a reason
// breakdown instead of summing every candidate looked at.
function unfilledReasonBreakdown(unfilled) {
  const keys = ["noCapacity", "noEligible", "unavailable", "alreadyToday", "weeklyLimit", "monthlyLimit", "language"];
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const u of unfilled) {
    let top = null;
    for (const k of keys) {
      const n = u.blockers?.[k] || 0;
      if (n > 0 && (top === null || n > (u.blockers?.[top] || 0))) top = k;
    }
    out[top || "unknown"] = (out[top || "unknown"] || 0) + 1;
  }
  return out;
}

const sql = neon(process.env.DATABASE_URL);
const [sectorRows, pracharakRows] = await Promise.all([
  sql`SELECT id, name FROM duty_sectors WHERE is_active = true ORDER BY name ASC`,
  sql`SELECT id, name, sector_id, rating, is_active FROM duty_pracharaks WHERE is_active = true ORDER BY name ASC`,
]);

const sectors = sectorRows.map((r) => ({ id: r.id, name: r.name }));
const pracharaks = pracharakRows.map((r) => ({
  id: r.id,
  name: r.name,
  sectorId: r.sector_id || null,
  rating: r.rating ?? 2,
  isActive: r.is_active !== false,
}));

const mock = buildMockDataset({ sectors, pracharaks, seed: SEED, branchCount: 190 });

// Pick one sector for the printed sheet: the one with the most mock branches.
const counts = new Map();
for (const b of mock.branches) counts.set(b.sectorId, (counts.get(b.sectorId) || 0) + 1);
const sheetSector = sectors
  .slice()
  .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || a.name.localeCompare(b.name))[0];

console.log("=".repeat(120));
console.log("MOCK DATA (local only — no database writes)");
console.log(`  seed: ${SEED}`);
console.log(`  real sectors used: ${sectors.length}`);
console.log(`  real pracharak records used: ${pracharaks.length}`);
console.log(`  mock branches: ${mock.branches.length} (all prefixed "MOCK")`);
console.log(`  branches with a language requirement: ${mock.meta.branchesWithLanguage}`);
console.log(`  pracharaks with unavailable dates: ${mock.meta.pracharaksWithUnavailable}`);
console.log(`  sector shown in sheet: ${sheetSector.name}`);
console.log("=".repeat(120));

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const { year, month, label } of MONTHS) {
  const plan = generateSundayDutyPlan({
    year,
    month,
    branches: mock.branches,
    pracharaks: mock.pracharaks,
    seed: SEED,
  });

  const s = plan.summary;
  console.log(`\n${label} — ${plan.sundays.length} Sundays (${plan.sundays.map((x) => x.date).join(", ")})`);
  console.log(`  pattern: ${plan.fiveSunday ? "5-Sunday (2L, 3O, 4L, 5O)" : "4-Sunday (L-O-L or O-L-O)"}`);
  if (!plan.fiveSunday) console.log(`  O-L-O branches (2 outside): ${plan.oLolCount} / ${s.branches}`);
  console.log(`  local slots: ${s.localSlots}  (always "Local Pracharak", never unfilled)`);
  console.log(`  outside slots: ${s.outsideSlots}`);
  console.log(`  outside filled: ${s.outsideFilled}`);
  console.log(`  outside unfilled: ${s.outsideUnfilled}`);
  console.log(`  pracharaks at monthly cap: ${s.pracharaksAtMonthlyCap} / ${s.pracharaks}`);
  console.log(`  branches by PLANNED outside duties: 0=${s.plannedDistribution[0]}  1=${s.plannedDistribution[1]}  2=${s.plannedDistribution[2]}`);
  console.log(`  branches by FILLED outside duties:  0=${s.distribution[0]}  1=${s.distribution[1]}  2=${s.distribution[2]}`);
  console.log(`  branches without a first outside duty: ${s.branchesWithoutFirstOutside}`);
  if (s.distribution["3+"]) console.log(`  branches with 3+ outside (unexpected): ${s.distribution["3+"]}`);
  console.log(`  total monthly capacity (sum maxPerMonth): ${s.totalMonthlyCapacity}`);
  console.log(`  capacity by Sunday: ${Object.entries(s.capacityByDate).map(([d, n]) => `${d}=${n}`).join(", ")}`);
  const rb = unfilledReasonBreakdown(plan.unfilled);
  console.log(
    `  unfilled top reasons: noEligible=${rb.noEligible || 0} noCapacity=${rb.noCapacity || 0} ` +
      `alreadyToday=${rb.alreadyToday || 0} monthlyLimit=${rb.monthlyLimit || 0} ` +
      `unavailable=${rb.unavailable || 0} language=${rb.language || 0} weeklyLimit=${rb.weeklyLimit || 0}`,
  );

  printSectorSheet({ title: label, plan, sector: sheetSector, branches: mock.branches });

  const outPath = path.join(OUT_DIR, `${plan.monthKey}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        label,
        seed: SEED,
        month: plan.monthKey,
        fiveSunday: plan.fiveSunday,
        oLolCount: plan.oLolCount,
        sundays: plan.sundays,
        summary: plan.summary,
        unfilled: plan.unfilled,
        byBranch: plan.byBranch,
        assignments: plan.assignments,
      },
      null,
      2,
    ),
  );
  console.log(`  saved: ${outPath}`);
}

console.log("\nDone. No database rows were written or changed.");
