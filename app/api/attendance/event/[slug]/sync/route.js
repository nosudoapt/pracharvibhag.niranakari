import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity, eventDay } from "../../../../../../lib/event-attendance-auth";
import { ensureEvent, getEventCounts, getEventRecentMarks } from "../../../../../../lib/event-attendance-db";

export const runtime = "nodejs";

const POLL_MINUTES = 20;

// Lightweight live-sync polled every few seconds by every phone:
//   - counts  — exact present/total from the DB (never accumulated client-side)
//   - recent  — marks set OR revoked in the last window, so a phone that was
//               showing stale cards catches up (and respects an admin revoke)
export async function GET(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });
  try {
    const event = await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const day = eventDay(event);
    const [counts, recent] = await Promise.all([
      getEventCounts(slug, day),
      getEventRecentMarks(slug, { minutes: POLL_MINUTES }),
    ]);
    return NextResponse.json({
      ok: true,
      day,
      serverTime: new Date().toISOString(),
      counts,
      recent,
    });
  } catch (err) {
    console.error("Event attendance sync error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
