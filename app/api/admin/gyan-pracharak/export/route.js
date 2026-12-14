import { NextResponse } from "next/server";
import { requireAdminSession } from "../../../../../lib/auth";
import { getAllGyanPracharakRows } from "../../../../../lib/db";
import { LANGUAGE_LABELS, formatDate } from "../../../../../lib/gyan-pracharak";

export const runtime = "nodejs";

function csvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCreatedAt(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// GET /api/admin/gyan-pracharak/export — one row per pracharak.
export async function GET() {
  if (!(await requireAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await getAllGyanPracharakRows();
    const header = [
      "SR No", "Name of Gyan Pracharak", "Zone No", "Zone Name", "Sector",
      "Age", "Language", "Phone No", "Available From", "Available To",
      "Days", "Submitted At", "Submission ID",
    ];
    const lines = [header.map(csvCell).join(",")];

    rows.forEach((row, i) => {
      const p = row.payload || {};
      const languages = Array.isArray(p.languages)
        ? p.languages.map((l) => LANGUAGE_LABELS[l] || l).join(", ")
        : "";
      lines.push([
        i + 1,
        p.gyanName || row.name || "",
        row.zone_no || "",
        row.zone_name || "",
        row.sector_name || "",
        p.age ?? "",
        languages,
        row.phone || "",
        formatDate(p.availableFrom),
        formatDate(p.availableTo),
        p.availableDays ?? "",
        formatCreatedAt(row.created_at),
        row.id,
      ].map(csvCell).join(","));
    });

    const csv = "\uFEFF" + lines.join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="gyan-pracharak-${new Date().toISOString().slice(0, 10)}.csv"`,
        "X-Export-Count": String(rows.length),
      },
    });
  } catch (err) {
    console.error("Gyan pracharak export error:", err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
