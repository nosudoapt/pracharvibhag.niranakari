import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity, eventDay } from "../../../../../../lib/event-attendance-auth";
import {
  ensureEvent,
  getEventRoster,
  getEventMarks,
  getEventCounts,
} from "../../../../../../lib/event-attendance-db";
import { toCompactRow, DEFAULT_EVENT_FIELDS } from "../../../../../../lib/event-attendance.js";
import { listAllZones, getZoneDetails } from "../../../../../../lib/zones";

export const runtime = "nodejs";

// Full load: roster (compact rows) + marks + exact counts + zone/sector
// catalogue, fetched once per login. After that phones only pull /sync.
function zoneCatalogue() {
  return listAllZones().map((z) => {
    if (z.kind === "special") {
      const details = getZoneDetails(z.zoneNo);
      return {
        zoneNo: z.zoneNo,
        zoneName: z.zoneName,
        kind: "special",
        sectors: (details?.sectors || []).map((s) => ({
          sectorNo: s.sectorNo,
          sectorName: s.sectorName,
        })),
      };
    }
    return { zoneNo: z.zoneNo, zoneName: z.zoneName, kind: "general" };
  });
}

export async function GET(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });
  try {
    const event = await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const day = eventDay(event);
    const [roster, marks, counts] = await Promise.all([
      getEventRoster(slug),
      getEventMarks(slug, day),
      getEventCounts(slug, day),
    ]);

    return NextResponse.json({
      ok: true,
      slug,
      day,
      loadedAt: new Date().toISOString(),
      event,
      fields: Array.isArray(event.fields) && event.fields.length ? event.fields : DEFAULT_EVENT_FIELDS,
      user: { username: identity.username, name: identity.name, role: identity.role },
      zones: zoneCatalogue(),
      counts,
      marks,
      roster: roster.map(toCompactRow),
    });
  } catch (err) {
    console.error("Event attendance roster error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
