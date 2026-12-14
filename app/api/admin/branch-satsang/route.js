import { NextResponse } from "next/server";
import { requireAdminSession } from "../../../../lib/auth";
import {
  getBranchSatsangPage,
  getBranchSatsangSummary,
  getBranchSatsangCoverage,
  getBranchSatsangSubmittedBranches,
} from "../../../../lib/db";
import { listAllZones } from "../../../../lib/zones";
import { DAY_LABELS, DAY_ORDER, branchKey } from "../../../../lib/branch-satsang";

export const runtime = "nodejs";

// GET /api/admin/branch-satsang
// → list + coverage for the dedicated Branch / Satsang tracker page.
export async function GET(request) {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const params = {
      q: searchParams.get("q") || "",
      zone: searchParams.get("zone") || "",
      day: searchParams.get("day") ?? "",
      category: searchParams.get("category") || "",
      session: searchParams.get("session") || "",
      language: searchParams.get("language") || "",
      sort: searchParams.get("sort") || "created_at",
      order: searchParams.get("order") || "desc",
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
    };

    const [{ rows, total }, summary, coverage, submitted] = await Promise.all([
      getBranchSatsangPage(params),
      getBranchSatsangSummary(),
      getBranchSatsangCoverage(),
      getBranchSatsangSubmittedBranches(),
    ]);

    // Every zone from the roster, marked done / pending.
    const zones = listAllZones().map((z) => {
      const hit = coverage.byZone.get(String(z.zoneNo));
      return {
        zoneNo: z.zoneNo,
        zoneName: z.zoneName,
        kind: z.kind,
        count: hit?.count || 0,
        done: Boolean(hit?.count),
      };
    });

    const dayCounts = DAY_ORDER.map((d) => ({
      day: d,
      label: DAY_LABELS[d],
      count: coverage.byDay.find((r) => Number(r.day) === d)?.count || 0,
    }));

    // "Who has not submitted": only possible for branches that exist in the
    // admin branch master (duty_branches). Empty master = empty list, and the
    // UI falls back to zone-level coverage.
    let notSubmitted = [];
    try {
      const dutyDb = await import("../../../../lib/duty-db");
      const master = await dutyDb.getAllActiveBranches();
      const seen = new Set(submitted.map((s) => branchKey(s.zoneNo, s.branchName)));
      notSubmitted = master
        .filter((b) => !seen.has(branchKey(b.sectorId || "", b.name)))
        .map((b) => ({
          branchName: b.name,
          branchCode: b.branchCode || "",
          zoneNo: b.sectorId || "",
          city: b.city || "",
          contactPerson: b.contactPerson || "",
          contactPhone: b.contactPhone || "",
        }));
    } catch {
      notSubmitted = [];
    }

    return NextResponse.json({
      rows,
      total,
      page: Math.max(1, params.page),
      limit: Math.min(Math.max(1, params.limit), 100),
      summary,
      zones,
      dayCounts,
      categories: coverage.byCategory.map((r) => ({ value: r.value, count: r.count })),
      languages: coverage.byLanguage.map((r) => ({ value: r.value, count: r.count })),
      submitted,
      notSubmitted,
    });
  } catch (err) {
    console.error("Branch-satsang tracker error:", err);
    return NextResponse.json({ error: "Failed to load branch submissions" }, { status: 500 });
  }
}
