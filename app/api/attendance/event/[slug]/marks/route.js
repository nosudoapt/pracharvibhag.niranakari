import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity, eventDay } from "../../../../../../lib/event-attendance-auth";
import {
  ensureEvent,
  markEvent,
  unmarkEvent,
  getEventCounts,
  getEventRecentMarks,
} from "../../../../../../lib/event-attendance-db";
import { canMark, canUndo } from "../../../../../../lib/event-attendance.js";
import { recordAudit } from "../../../../../../lib/access-db";

export const runtime = "nodejs";

// Mark present (recorder/admin):
//   body { marks: [{ id, at? }] }
// Revoke (ADMIN ONLY — recorders can never take attendance back):
//   body { unmark: [{ id }] }
// Both are idempotent PK operations and safe under 10 phones at once. The
// response carries fresh DB counts + recently-changed marks so the caller's
// screen true itself up immediately.
export async function POST(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const event = await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const day = eventDay(event);

    if (Array.isArray(body?.unmark)) {
      if (!canUndo(identity.role)) {
        return NextResponse.json({ error: "Only Admin can revoke a mark" }, { status: 403 });
      }
      const result = await unmarkEvent(slug, day, body.unmark, identity.username);
      await recordAudit({
        actorEmail: identity.username,
        action: "attendance.event.unmark",
        target: `${slug}/${identity.username}`,
        detail: { removed: result.removed },
      });
      const [counts, recent] = await Promise.all([
        getEventCounts(slug, day),
        getEventRecentMarks(slug, {}),
      ]);
      return NextResponse.json({ ok: true, removed: result.removed, counts, recent });
    }

    if (!canMark(identity.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!Array.isArray(body?.marks)) {
      return NextResponse.json({ error: "Invalid body: marks array required" }, { status: 400 });
    }

    const prepared = body.marks.slice(0, 5000).map((m) => ({
      id: m.id || m.personId,
      at: m.at,
    }));
    const result = await markEvent(
      slug,
      day,
      prepared,
      identity.username,
      body?.source === "payload" ? "payload" : "live"
    );
    await recordAudit({
      actorEmail: identity.username,
      action: "attendance.event.mark",
      target: `${slug}/${identity.username}`,
      detail: { updated: result.updated, via: body?.source || "live" },
    });
    const [counts, recent] = await Promise.all([
      getEventCounts(slug, day),
      getEventRecentMarks(slug, {}),
    ]);
    return NextResponse.json({ ok: true, updated: result.updated, counts, recent });
  } catch (err) {
    console.error("Event attendance marks error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
