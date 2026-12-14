import { NextResponse } from "next/server";
import { requireAdminSession } from "../../../../lib/auth";
import {
  getGyanPracharakPage,
  getGyanPracharakSummary,
  getGyanPracharakCoverage,
  getGyanPracharakSubmittedPeople,
} from "../../../../lib/db";
import { listAllZones } from "../../../../lib/zones";
import { LANGUAGES, CATEGORY } from "../../../../lib/gyan-pracharak";

export const runtime = "nodejs";

function todayIso() {
  // IST is the operational timezone; "available today" should match it.
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function norm(v) {
  return String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// GET /api/admin/gyan-pracharak
export async function GET(request) {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const params = {
      q: searchParams.get("q") || "",
      zone: searchParams.get("zone") || "",
      language: searchParams.get("language") || "",
      availableOn: searchParams.get("availableOn") || "",
      sort: searchParams.get("sort") || "created_at",
      order: searchParams.get("order") || "desc",
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
    };

    const today = todayIso();
    const [{ rows, total }, summary, coverage] = await Promise.all([
      getGyanPracharakPage(params),
      getGyanPracharakSummary(today),
      getGyanPracharakCoverage(),
    ]);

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

    // "Who has not submitted" — against the duty-roster pracharak master.
    let notSubmitted = [];
    try {
      const dutyDb = await import("../../../../lib/duty-db");
      const [master, submitted] = await Promise.all([
        dutyDb.getAllActivePracharakContacts(),
        getGyanPracharakSubmittedPeople(),
      ]);
      const byName = new Set(submitted.map((s) => norm(s.name)));
      const byPhone = new Set(submitted.map((s) => norm(s.phone)));
      notSubmitted = master
        .filter((m) => {
          const nameHit = byName.has(norm(m.name));
          const phoneHit = m.contact ? byPhone.has(norm(m.contact)) : false;
          return !(nameHit || phoneHit);
        })
        .map((m) => ({
          name: m.name,
          contact: m.contact || "",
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
      languages: LANGUAGES.map((l) => ({
        value: l.value,
        label: l.label,
        count: coverage.byLanguage.find((r) => r.value === l.value)?.count || 0,
      })),
      notSubmitted,
      today,
      category: CATEGORY,
    });
  } catch (err) {
    console.error("Gyan pracharak tracker error:", err);
    return NextResponse.json({ error: "Failed to load gyan pracharak submissions" }, { status: 500 });
  }
}
