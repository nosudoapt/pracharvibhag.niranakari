import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AUD_ATTENDANCE, createSessionToken, adminCookieOptions } from "../../../../../../lib/auth";
import { verifyEventUser } from "../../../../../../lib/event-attendance-db";
import { recordAudit } from "../../../../../../lib/access-db";
import { resolveSlug } from "../../../../../../lib/event-attendance-auth";

export const runtime = "nodejs";

// Login for THIS event slug (shared recorder login, writers, event admins).
// Accounts live in event_attendance_users, so these credentials can never sign
// into the SNM feedback admin area (which checks its own table/env only), and
// the issued cookie carries the "attendance" audience so /admin stays closed.
export async function POST(request, { params }) {
  const slug = await resolveSlug(params);
  if (!slug) return NextResponse.json({ error: "Unknown attendance link" }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const username = String(body?.username || "").trim();
  const password = String(body?.password ?? body?.pin ?? "");
  if (!username || !password) {
    return NextResponse.json({ error: "Username and password required" }, { status: 400 });
  }

  try {
    const user = await verifyEventUser(slug, username, password);
    if (!user) {
      return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
    }
    const store = await cookies();
    // Role in the cookie is irrelevant (routes read it from the DB); use the
    // lowest site role so even a leaked cookie cannot act elsewhere.
    const token = createSessionToken(user.username, "viewer", Date.now(), AUD_ATTENDANCE);
    store.set("snm_admin_session", token, adminCookieOptions());
    await recordAudit({
      actorEmail: user.username,
      action: "attendance.event.login",
      target: `${slug}/${user.username}`,
      detail: { role: user.role, slug },
    });
    return NextResponse.json({ ok: true, slug, user });
  } catch (err) {
    console.error("Event attendance login error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
