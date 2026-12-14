import { NextResponse } from "next/server";
import { requireAdminSession } from "../../../../../lib/auth";
import { getAllBranchSatsangRows } from "../../../../../lib/db";
import {
  DAY_LABELS,
  CATEGORY_LABELS,
  SESSION_LABELS,
  LANGUAGE_LABELS,
  LOCATION_TYPE_LABELS,
} from "../../../../../lib/branch-satsang";

export const runtime = "nodejs";

function csvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// GET /api/admin/branch-satsang/export
// One CSV row per SATSANG (a branch with 3 satsangs = 3 rows), so the output
// can be handed straight to the duty-roster algorithm.
export async function GET() {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await getAllBranchSatsangRows();
    const header = [
      "Branch", "Branch Code", "Zone No", "Zone Name", "Sector",
      "Area", "City", "Address", "Location Type",
      "Mukhi / Incharge", "Mobile",
      "Day", "Satsang Category", "Start Time", "End Time", "Duration (min)",
      "Session", "Language",
      "Satsangs at this branch", "Submitted At", "Submission ID",
    ];

    const lines = [header.map(csvCell).join(",")];

    for (const row of rows) {
      const p = row.payload || {};
      const list = Array.isArray(p.satsangs) ? p.satsangs : [];
      const base = [
        p.branchName || "",
        p.branchCode || "",
        row.zone_no || "",
        row.zone_name || "",
        row.sector_name || "",
        p.area || "",
        p.city || "",
        p.address || "",
        LOCATION_TYPE_LABELS[p.locationType] || p.locationType || "",
        row.name || "",
        row.phone || "",
      ];
      const tail = [p.satsangCount ?? list.length, formatDate(row.created_at), row.id];

      if (list.length === 0) {
        lines.push([...base, "", "", "", "", "", "", "", ...tail].map(csvCell).join(","));
        continue;
      }
      for (const s of list) {
        lines.push([
          ...base,
          DAY_LABELS[s.day] || s.day || "",
          CATEGORY_LABELS[s.category] || s.category || "",
          s.startTime || "",
          s.endTime || "",
          s.durationMin ?? "",
          SESSION_LABELS[s.session] || s.session || "",
          LANGUAGE_LABELS[s.language] || s.language || "",
          ...tail,
        ].map(csvCell).join(","));
      }
    }

    const csv = "\uFEFF" + lines.join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="branch-satsang-${new Date().toISOString().slice(0, 10)}.csv"`,
        "X-Export-Count": String(rows.length),
      },
    });
  } catch (err) {
    console.error("Branch-satsang export error:", err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
