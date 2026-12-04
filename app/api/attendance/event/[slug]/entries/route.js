import { NextResponse } from "next/server";
import { resolveSlug, eventIdentity, eventDay } from "../../../../../../lib/event-attendance-auth";
import {
  ensureEvent,
  addEventEntries,
  deleteEventEntry,
  getEventCounts,
  markEvent,
  getEventRecentMarks,
} from "../../../../../../lib/event-attendance-db";
import {
  validateEntry,
  makePersonKey,
  canAddEntries,
  canUndo,
} from "../../../../../../lib/event-attendance.js";
import { findZoneByNo, getSectorDetails } from "../../../../../../lib/zones";
import { recordAudit } from "../../../../../../lib/access-db";

export const runtime = "nodejs";

// Resolve a writer's zone/sector pick against the SAME catalogue the forms use.
// Special zones (12 Delhi NCR, 39 Maharashtra) require a valid sector.
function resolveArea(input) {
  const zone = findZoneByNo(String(input.zoneNo || "").trim());
  if (!zone) return { error: "Unknown zone" };
  if (zone.kind === "special") {
    const sector = getSectorDetails(zone.zoneNo, String(input.sectorNo || "").trim());
    if (!sector) return { error: "Unknown sector for this zone" };
    return {
      zoneType: "special",
      zoneNo: zone.zoneNo,
      zoneName: zone.zoneName,
      sectorNo: sector.sectorNo,
      sectorName: sector.sectorName,
      branch: "",
    };
  }
  return {
    zoneType: "general",
    zoneNo: zone.zoneNo,
    zoneName: zone.zoneName,
    sectorNo: "",
    sectorName: "",
    branch: String(input.branch || input.sectorName || "").trim(),
  };
}

// Writer (and admin) add manual entries — concurrent-safe via deterministic id.
//   body { entries: [{ name, phone, zoneNo, sectorNo?, branch?, ... }] }
// Admin entry deletion:
//   body { delete: "<personId>" }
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

    if (body?.delete) {
      if (!canUndo(identity.role)) {
        return NextResponse.json({ error: "Only Admin can delete an entry" }, { status: 403 });
      }
      const result = await deleteEventEntry(slug, String(body.delete));
      await recordAudit({
        actorEmail: identity.username,
        action: "attendance.event.entry.delete",
        target: `${slug}/${body.delete}`,
      });
      const counts = await getEventCounts(slug, day);
      return NextResponse.json({ ok: true, removed: result.removed, counts });
    }

    if (!canAddEntries(identity.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const list = Array.isArray(body?.entries) ? body.entries : [body];
    const prepared = [];
    const errors = [];
    for (const input of list.slice(0, 500)) {
      const v = validateEntry(input);
      if (!v.ok) {
        errors.push({ name: input?.name || "", errors: v.errors });
        continue;
      }
      const area = resolveArea(input);
      if (area.error) {
        errors.push({ name: input?.name || "", errors: [area.error] });
        continue;
      }
      const record = { ...v.normalized, ...area };
      record.personId = makePersonKey(record);
      record.source = "writer";
      record.createdBy = identity.username;
      prepared.push(record);
    }

    const result = prepared.length
      ? await addEventEntries(slug, prepared, identity.username)
      : { added: [] };

    // ADDING A PERSON = PRESENT. Mark every submitted person (new or already on
    // the list) present for the active day so the counter and the card update at
    // the same moment.
    let marked = 0;
    const ids = result.added.map((a) => a.personId).filter(Boolean);
    if (ids.length) {
      const mr = await markEvent(slug, day, ids.map((id) => ({ id })), identity.username, "writer");
      marked = mr.updated;
    }
    if (prepared.length) {
      await recordAudit({
        actorEmail: identity.username,
        action: "attendance.event.entry.add",
        target: `${slug}/${identity.username}`,
        detail: { added: result.added.filter((a) => !a.duplicate).length, attempted: prepared.length, marked },
      });
    }
    const [counts, recent] = await Promise.all([
      getEventCounts(slug, day),
      getEventRecentMarks(slug, {}),
    ]);
    return NextResponse.json({ ok: true, added: result.added, errors, counts, marked, recent });
  } catch (err) {
    console.error("Event attendance entries error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
