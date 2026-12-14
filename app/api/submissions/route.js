import { NextResponse } from "next/server";
import { createSubmission } from "../../../lib/db";
import { sanitizeSatsangs, summarizeSatsangs, LOCATION_TYPES as LOCATION_TYPE_OPTIONS } from "../../../lib/branch-satsang";
import { sanitizeGyanPayload } from "../../../lib/gyan-pracharak";

const SUBMISSIONS = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 5;
const CATEGORIES = ["gbm-ebm", "branch-incharge", "pracharak-mahatma", "mahila", "bal", "ems", "branch-satsang", "gyan-pracharak"];
const LOCATION_TYPES = ["urban", "semi_urban", "rural", "village"];

function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim() : "unknown";
}

function isRateLimited(ip) {
  const now = Date.now();
  const entries = SUBMISSIONS.get(ip) || [];
  const recent = entries.filter((t) => now - t < WINDOW_MS);
  SUBMISSIONS.set(ip, recent);
  return recent.length >= MAX_PER_WINDOW;
}

function markSubmission(ip) {
  const entries = SUBMISSIONS.get(ip) || [];
  entries.push(Date.now());
  SUBMISSIONS.set(ip, entries);
}

function sanitize(str) {
  if (typeof str !== "string") return str;
  return str.replace(/[<>]/g, "").trim();
}

function stripTags(obj) {
  if (typeof obj === "string") return sanitize(obj);
  if (Array.isArray(obj)) return obj.map(stripTags);
  if (obj && typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = stripTags(v);
    }
    return out;
  }
  return obj;
}

export async function POST(request) {
  try {
    const ip = getClientIp(request);

    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: "Too many submissions. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { name, phone, zoneNo, zoneName, zoneType, category } = body;

    if (!name || !phone || !zoneNo || !zoneName || !zoneType || !category) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (typeof name !== "string" || name.length > 200) {
      return NextResponse.json({ error: "Invalid name" }, { status: 400 });
    }
    if (typeof phone !== "string" || phone.length > 15 || !/^\d{7,15}$/.test(phone.replace(/[\s\-+]/g, ""))) {
      return NextResponse.json({ error: "Invalid phone number" }, { status: 400 });
    }
    if (typeof zoneNo !== "string" || zoneNo.length > 10) {
      return NextResponse.json({ error: "Invalid zone number" }, { status: 400 });
    }
    if (typeof zoneName !== "string" || zoneName.length > 200) {
      return NextResponse.json({ error: "Invalid zone name" }, { status: 400 });
    }
    if (!["general", "special"].includes(zoneType)) {
      return NextResponse.json({ error: "Invalid zone type" }, { status: 400 });
    }
    if (!CATEGORIES.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    let cleaned = stripTags(body);

    // Branch / Satsang Requirement form has a structured payload. Validate and
    // normalize it server-side so the tracker and the duty roster can trust it.
    if (category === "branch-satsang") {
      const branchName = cleaned.branchName ? String(cleaned.branchName).trim() : "";
      if (!branchName || branchName.length > 200) {
        return NextResponse.json({ error: "Branch name is required" }, { status: 400 });
      }
      const branchCode = cleaned.branchCode ? String(cleaned.branchCode).trim().slice(0, 60) : "";
      const address = cleaned.address ? String(cleaned.address).trim() : "";
      if (!address) {
        return NextResponse.json({ error: "Branch address is required" }, { status: 400 });
      }
      const locationType = LOCATION_TYPE_OPTIONS.some((l) => l.value === cleaned.locationType)
        ? cleaned.locationType
        : "urban";

      const { satsangs, errors } = sanitizeSatsangs(cleaned.satsangs);
      if (errors.length || satsangs.length === 0) {
        return NextResponse.json({ error: errors[0] || "Add at least one satsang" }, { status: 400 });
      }
      const summary = summarizeSatsangs(satsangs);

      cleaned = {
        ...cleaned,
        branchName,
        branchCode,
        address,
        area: cleaned.area ? String(cleaned.area).trim() : "",
        city: cleaned.city ? String(cleaned.city).trim() : "",
        locationType,
        mukhiName: name,
        mukhiPhone: phone,
        satsangs,
        days: summary.days,
        satsangCount: summary.total,
        category,
      };
    }

    // Gyan Pracharak availability form: age, languages and a FROM/TO window.
    if (category === "gyan-pracharak") {
      const { value, errors } = sanitizeGyanPayload(cleaned);
      if (errors && errors.length) {
        return NextResponse.json({ error: errors[0] }, { status: 400 });
      }
      cleaned = {
        ...cleaned,
        ...value,
        zoneNo: cleaned.zoneNo,
        zoneName: cleaned.zoneName,
        zoneType: cleaned.zoneType,
        category,
      };
    }

    markSubmission(ip);

    const result = await createSubmission({
      name: cleaned.name,
      phone: cleaned.phone,
      zoneNo: cleaned.zoneNo,
      zoneName: cleaned.zoneName,
      zoneType: cleaned.zoneType,
      sectorNo: cleaned.sectorNo || null,
      sectorName: cleaned.sectorName || null,
      zonalInchargeName: cleaned.zonalInchargeName || null,
      sectorInchargeName: cleaned.sectorInchargeName || null,
      category: cleaned.category,
      payload: cleaned,
    });

    return NextResponse.json({ success: true, id: result.id, regNo: result.regNo });
  } catch (err) {
    console.error("Submission error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
