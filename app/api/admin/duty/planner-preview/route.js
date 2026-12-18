import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { requireAdminSession } from "../../../../../lib/auth";
import { buildMockDataset } from "../../../../../lib/duty-mock";
import { generateSundayDutyPlan } from "../../../../../lib/duty-sunday-planner";

export const runtime = "nodejs";

const SEED = 20270101;
const MONTHS = [
  { year: 2027, month: 1, label: "January 2027" },
  { year: 2027, month: 2, label: "February 2027" },
];

function buildSheets(plan, branches, sectors) {
  const byAssign = new Map(plan.assignments.map((a) => [`${a.branchId}|${a.date}`, a]));
  const byBranch = new Map(plan.byBranch.map((b) => [b.branchId, b]));
  return sectors
    .map((sector) => {
      const rows = branches
        .filter((b) => b.sectorId === sector.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((b) => ({
          branchId: b.id,
          branchName: b.name,
          language: b.language || null,
          plannedOutside: byBranch.get(b.id)?.plannedOutside ?? 0,
          outsideFilled: byBranch.get(b.id)?.outsideFilled ?? 0,
          cells: plan.sundays.map((s) => {
            const a = byAssign.get(`${b.id}|${s.date}`);
            if (!a) return { date: s.date, weekOfMonth: s.weekOfMonth, kind: "none" };
            return {
              date: s.date,
              weekOfMonth: s.weekOfMonth,
              kind: a.kind,
              status: a.status,
              pracharakName: a.pracharakName || null,
              reason: a.reason || null,
            };
          }),
        }));
      return { sectorId: sector.id, sectorName: sector.name, rows };
    })
    .filter((sheet) => sheet.rows.length > 0);
}

// GET /api/admin/duty/planner-preview
// Admin-only, READ-ONLY preview of the new Sunday planner using deterministic
// mock data built from the real sector names and pracharak records. It never
// writes to the database.
export async function GET() {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    // Strictly read-only SELECTs — no schema-ensure DDL, no writes.
    const sql = neon(process.env.DATABASE_URL);
    const [sectorRows, pracharakRows] = await Promise.all([
      sql`SELECT id, name FROM duty_sectors WHERE is_active = true ORDER BY name ASC`,
      sql`SELECT id, name, sector_id, rating, is_active FROM duty_pracharaks WHERE is_active = true ORDER BY name ASC`,
    ]);
    const sectors = sectorRows.map((s) => ({ id: s.id, name: s.name }));
    if (!sectors.length) {
      return NextResponse.json({ error: "No sectors found" }, { status: 400 });
    }
    if (!pracharakRows.length) {
      return NextResponse.json({ error: "No active pracharaks found" }, { status: 400 });
    }
    const pracharaks = pracharakRows.map((p) => ({
      id: p.id,
      name: p.name,
      sectorId: p.sector_id || null,
      rating: p.rating ?? 2,
      isActive: p.is_active !== false,
    }));

    const mock = buildMockDataset({ sectors, pracharaks, seed: SEED, branchCount: 190 });
    const months = MONTHS.map(({ year, month, label }) => {
      const plan = generateSundayDutyPlan({
        year,
        month,
        branches: mock.branches,
        pracharaks: mock.pracharaks,
        seed: SEED,
      });
      return {
        monthKey: plan.monthKey,
        label,
        fiveSunday: plan.fiveSunday,
        oLolCount: plan.oLolCount,
        sundays: plan.sundays,
        summary: plan.summary,
        sheets: buildSheets(plan, mock.branches, sectors),
      };
    });

    return NextResponse.json({
      seed: SEED,
      generatedAt: new Date().toISOString(),
      mockMeta: mock.meta,
      sectors: sectors.map((s) => ({ id: s.id, name: s.name })),
      months,
    });
  } catch (err) {
    console.error("Planner preview error:", err);
    return NextResponse.json({ error: "Failed to build preview: " + err.message }, { status: 500 });
  }
}
