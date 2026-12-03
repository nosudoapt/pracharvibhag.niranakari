import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity, eventDay } from "../../../../../../lib/event-attendance-auth";
import {
  ensureEvent,
  getEventRoster,
  getEventMarks,
} from "../../../../../../lib/event-attendance-db";
import { canExport } from "../../../../../../lib/event-attendance.js";
import { buildXlsx } from "../../../../../../lib/xlsx-writer";

export const runtime = "nodejs";

// GET → .xlsx of the whole roster with a single "Present or Not" column for the
// active attendance day, plus who/when marked. Admin + writer can export.
export async function GET(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });
  try {
    const event = await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity || !canExport(identity.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const day = eventDay(event);
    const [roster, marks] = await Promise.all([getEventRoster(slug), getEventMarks(slug, day)]);

    const header = [
      "Zone No", "Zone", "Sector / Branch", "Name", "Name (original)", "Mobile",
      "Category", "Role", "Instrument / Skill", "Present or Not", "Marked by", "Marked at",
    ].map((v) => ({ v, bold: true }));

    const rows = roster.map((r) => {
      const m = marks[r.personId];
      const present = !!m && !m.revokedAt;
      const area = r.zoneType === "special"
        ? [r.sectorNo, r.sectorName].filter(Boolean).join(" ")
        : r.branch || r.sectorName || "";
      return [
        r.zoneNo || "",
        r.zoneName || "",
        area,
        r.name || "",
        r.nameLocal || "",
        r.phone || "",
        r.category || "",
        r.role || "",
        r.instrument || "",
        present ? "Present" : "Not present",
        present ? m.by || "" : "",
        present ? String(m.at || "") : "",
      ];
    });

    const buf = buildXlsx([
      {
        name: "Attendance",
        columns: [
          { width: 9 }, { width: 20 }, { width: 24 }, { width: 30 }, { width: 24 },
          { width: 16 }, { width: 16 }, { width: 20 }, { width: 22 }, { width: 14 },
          { width: 18 }, { width: 22 },
        ],
        rows: [header, ...rows],
      },
    ]);

    const filename = `${slug}-attendance-${day}.xlsx`;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Event attendance export error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
