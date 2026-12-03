import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity } from "../../../../../../lib/event-attendance-auth";
import {
  ensureEvent,
  listEventUsers,
  upsertEventUser,
  setEventUserActive,
} from "../../../../../../lib/event-attendance-db";
import { canManageUsers, isValidEventRole, EVENT_ROLES } from "../../../../../../lib/event-attendance.js";
import { recordAudit } from "../../../../../../lib/access-db";

export const runtime = "nodejs";

// Manage the event's field-team accounts (ADMIN ONLY).
//   recorder -> shared login that marks present (many phones)
//   writer   -> adds manual entries (3-4 concurrent people)
//   admin    -> everything incl. revoke
export async function GET(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });
  try {
    await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity || !canManageUsers(identity.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const users = await listEventUsers(slug);
    return NextResponse.json({ ok: true, users });
  } catch (err) {
    console.error("Event attendance users GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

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
    await ensureEvent(slug);
    const identity = await eventIdentity(slug);
    if (!identity || !canManageUsers(identity.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const username = String(body?.username || "").trim().toLowerCase();
    if (!username) return NextResponse.json({ error: "username required" }, { status: 400 });
    if (!/^[\w.\- @]{2,40}$/.test(username)) {
      return NextResponse.json({ error: "Username may contain letters, numbers, dot, dash, underscore" }, { status: 400 });
    }

    // Plain activation toggle (no other fields supplied).
    if (body?.active !== undefined && !body.password && !body.pin && !body.name && !body.role) {
      const user = await setEventUserActive(slug, username, !!body.active);
      await recordAudit({
        actorEmail: identity.username,
        action: "attendance.event.user.toggle",
        target: `${slug}/${username}`,
        detail: { active: !!body.active },
      });
      return NextResponse.json({ ok: true, user });
    }

    const pin = String(body?.password ?? body?.pin ?? "");
    if (pin && !/^[A-Za-z0-9@#._-]{4,20}$/.test(pin)) {
      return NextResponse.json({ error: "Password must be 4-20 letters/digits" }, { status: 400 });
    }
    if (!isValidEventRole(body?.role) && body?.role !== undefined) {
      return NextResponse.json({ error: "role must be recorder | writer | admin" }, { status: 400 });
    }

    const user = await upsertEventUser(slug, {
      username,
      name: body?.name ? String(body.name).slice(0, 80) : undefined,
      pin: pin || undefined,
      role: body?.role || EVENT_ROLES.RECORDER,
      active: body?.active === undefined ? true : !!body.active,
    });
    await recordAudit({
      actorEmail: identity.username,
      action: "attendance.event.user.upsert",
      target: `${slug}/${username}`,
      detail: { role: user?.role, active: user?.active, passwordChanged: !!pin },
    });
    return NextResponse.json({ ok: true, user });
  } catch (err) {
    console.error("Event attendance users POST error:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
