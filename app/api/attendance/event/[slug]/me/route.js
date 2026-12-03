import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity } from "../../../../../../lib/event-attendance-auth";
import { ensureEvent } from "../../../../../../lib/event-attendance-db";

export const runtime = "nodejs";

// "Who am I?" for this event. Returns the DB-authoritative role so the client
// can render the right console (recorder / writer / admin).
export async function GET(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });
  try {
    await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({
      ok: true,
      slug,
      aud: identity.aud,
      user: { username: identity.username, name: identity.name, role: identity.role },
    });
  } catch (err) {
    console.error("Event attendance me error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
