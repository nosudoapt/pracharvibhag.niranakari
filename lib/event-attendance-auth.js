// lib/event-attendance-auth.js
// Shared helpers for the event attendance API routes:
//   resolveSlug()   — awaits Next 15's params and validates the slug
//   eventIdentity() — valid session + an ACTIVE account for THIS event slug,
//                     with the authoritative role read from the database (never
//                     trusted from the cookie).

import { getAdminIdentity } from "./auth.js";
import { getEventUser } from "./event-attendance-db.js";
import { normalizeSlug, isValidSlug, istTodayISO } from "./event-attendance.js";

export async function resolveSlug(params) {
  const p = params && typeof params.then === "function" ? await params : params;
  const slug = normalizeSlug(p?.slug);
  return isValidSlug(slug) ? slug : null;
}

export async function eventIdentity(slug) {
  const identity = await getAdminIdentity();
  if (!identity) return null;
  const user = await getEventUser(slug, identity.email);
  if (!user || !user.active) return null;
  return {
    username: user.username,
    name: user.name,
    role: user.role,
    aud: identity.aud,
    email: identity.email,
  };
}

// The single active attendance day for the event (IST civil day if unset).
export function eventDay(event) {
  const d = String(event?.eventDate || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : istTodayISO();
}
