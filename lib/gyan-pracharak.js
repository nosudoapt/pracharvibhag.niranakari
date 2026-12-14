// lib/gyan-pracharak.js
//
// Shared, PURE helpers for the "Gyan Pracharak Availability" public form and
// its admin tracker. No DB / framework imports — unit-tested with node --test
// and mirrored by the inline JS in public/gyan-pracharak.html.
//
// Stored row: submissions.category = "gyan-pracharak"
// payload = {
//   gyanName, age, languages: ["hindi", ...],
//   availableFrom: "YYYY-MM-DD", availableTo: "YYYY-MM-DD",
//   availableDays, zoneNo, zoneName, zoneType,
//   sectorNo, sectorName, sectorInchargeName, zonalInchargeName,
// }

export const CATEGORY = "gyan-pracharak";

export const LANGUAGES = [
  { value: "hindi", label: "Hindi" },
  { value: "punjabi", label: "Punjabi" },
  { value: "english", label: "English" },
  { value: "urdu", label: "Urdu" },
  { value: "sanskrit", label: "Sanskrit" },
  { value: "other", label: "Other" },
];
export const LANGUAGE_LABELS = Object.fromEntries(LANGUAGES.map((l) => [l.value, l.label]));

export const MIN_AGE = 15;
export const MAX_AGE = 100;
export const MAX_AVAILABILITY_DAYS = 400;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value.trim())) return false;
  const [y, m, d] = value.trim().split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function daysBetween(from, to) {
  if (!isIsoDate(from) || !isIsoDate(to)) return null;
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  if (b < a) return null;
  return Math.round((b - a) / 86400000) + 1; // inclusive
}

export function parseAge(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < MIN_AGE || n > MAX_AGE) return null;
  return n;
}

export function sanitizeLanguages(list) {
  if (!Array.isArray(list)) return [];
  const allowed = new Set(LANGUAGES.map((l) => l.value));
  const out = [];
  for (const raw of list) {
    const v = String(raw || "").trim().toLowerCase();
    if (allowed.has(v) && !out.includes(v)) out.push(v);
    if (out.length >= LANGUAGES.length) break;
  }
  return out;
}

// Normalize/validate the whole payload. Returns { value } or { errors }.
export function sanitizeGyanPayload(body) {
  const errors = [];
  if (!body || typeof body !== "object") return { errors: ["Invalid payload"] };

  const gyanName = String(body.gyanName || body.name || "").trim();
  if (!gyanName || gyanName.length > 200) errors.push("Enter the Gyan Pracharak name");

  const age = parseAge(body.age);
  if (age === null) errors.push(`Age must be between ${MIN_AGE} and ${MAX_AGE}`);

  const languages = sanitizeLanguages(body.languages);
  if (languages.length === 0) errors.push("Select at least one language");

  const availableFrom = String(body.availableFrom || "").trim();
  const availableTo = String(body.availableTo || "").trim();
  if (!isIsoDate(availableFrom)) errors.push("Enter a valid availability FROM date");
  if (!isIsoDate(availableTo)) errors.push("Enter a valid availability TO date");
  if (isIsoDate(availableFrom) && isIsoDate(availableTo)) {
    if (availableTo < availableFrom) errors.push("TO date cannot be before FROM date");
    else if (daysBetween(availableFrom, availableTo) > MAX_AVAILABILITY_DAYS) {
      errors.push(`Availability window cannot exceed ${MAX_AVAILABILITY_DAYS} days`);
    }
  }

  if (errors.length) return { errors };

  return {
    value: {
      gyanName,
      age,
      languages,
      availableFrom,
      availableTo,
      availableDays: daysBetween(availableFrom, availableTo),
    },
  };
}

// upcoming | active | ended, relative to an ISO "today".
export function availabilityState(from, to, today) {
  if (!isIsoDate(from) || !isIsoDate(to) || !isIsoDate(today)) return "unknown";
  if (today < from) return "upcoming";
  if (today > to) return "ended";
  return "active";
}

export function formatDate(iso) {
  if (!isIsoDate(iso)) return iso || "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatLanguages(languages) {
  const list = Array.isArray(languages) ? languages : [];
  return list.map((l) => LANGUAGE_LABELS[l] || l).join(", ");
}
