// lib/branch-satsang.js
//
// Shared, PURE helpers for the "Branch / Satsang Requirement" public form and
// the admin tracker. No DB, no framework imports — unit-tested with node --test
// and mirrored by the inline JS in public/branch-satsang.html.
//
// Stored row: submissions.category = "branch-satsang"
// Submissions.payload.satsangs = [{
//   day: 0-6 (0 = Sunday, same as duty_satsangs.day_of_week),
//   category: "regular" | "main" | "bal" | "mahila" | "ems",
//   startTime: "HH:MM", endTime: "HH:MM", durationMin: number,
//   session: "morning" | "evening",
//   language: "hindi" | "english" | "punjabi" | "mixed",
// }]

export const CATEGORY = "branch-satsang";

// Display order is Monday-first (as the authorities listed it), while the stored
// index stays 0=Sunday so it lines up with the duty roster tables.
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const SATSANG_CATEGORIES = [
  { value: "regular", label: "Regular Satsang" },
  { value: "main", label: "Main Satsang" },
  { value: "bal", label: "Bal Samagam" },
  { value: "mahila", label: "Mahila Samagam" },
  { value: "ems", label: "EMS (English Medium)" },
];
export const CATEGORY_LABELS = Object.fromEntries(SATSANG_CATEGORIES.map((c) => [c.value, c.label]));

export const SESSIONS = [
  { value: "morning", label: "Morning" },
  { value: "evening", label: "Evening" },
];
export const SESSION_LABELS = Object.fromEntries(SESSIONS.map((c) => [c.value, c.label]));

export const LANGUAGES = [
  { value: "hindi", label: "Hindi" },
  { value: "english", label: "English" },
  { value: "punjabi", label: "Punjabi" },
  { value: "mixed", label: "Mixed" },
];
export const LANGUAGE_LABELS = Object.fromEntries(LANGUAGES.map((c) => [c.value, c.label]));

export const LOCATION_TYPES = [
  { value: "urban", label: "Urban" },
  { value: "semi_urban", label: "Semi-urban" },
  { value: "rural", label: "Rural" },
  { value: "village", label: "Village / Kheda" },
];
export const LOCATION_TYPE_LABELS = Object.fromEntries(LOCATION_TYPES.map((c) => [c.value, c.label]));

export const MAX_SATSANGS_PER_DAY = 4;
export const MAX_SATSANGS_TOTAL = 21;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value) {
  return typeof value === "string" && TIME_RE.test(value.trim());
}

// "HH:MM" -> minutes since midnight, or null.
export function toMinutes(value) {
  if (!isTime(value)) return null;
  const [h, m] = value.trim().split(":").map(Number);
  return h * 60 + m;
}

// Normalize one submitted satsang entry. Returns { value } or { error }.
export function sanitizeSatsang(raw) {
  if (!raw || typeof raw !== "object") return { error: "Missing satsang entry" };

  const day = clampDay(raw.day);
  if (day === null) return { error: "Invalid day" };

  const category = pick(raw.category, SATSANG_CATEGORIES);
  if (!category) return { error: "Choose the satsang category" };

  const session = pick(raw.session, SESSIONS);
  if (!session) return { error: "Choose morning or evening" };

  const language = pick(raw.language, LANGUAGES);
  if (!language) return { error: "Choose the language" };

  if (!isTime(raw.startTime)) return { error: "Enter a valid start time" };
  const start = toMinutes(raw.startTime);

  let end = toMinutes(raw.endTime);
  let durationMin = Number(raw.durationMin);

  if (end === null) {
    if (!Number.isFinite(durationMin) || durationMin < 15 || durationMin > 600) {
      return { error: "Enter a valid end time or duration" };
    }
  } else {
    if (end <= start) return { error: "End time must be after start time" };
    durationMin = end - start;
  }

  return {
    value: {
      day,
      dayName: DAY_LABELS[day],
      category,
      startTime: raw.startTime.trim(),
      endTime: end === null ? null : raw.endTime.trim(),
      durationMin: Number.isFinite(durationMin) ? durationMin : null,
      session,
      language,
    },
  };
}

// Normalize the full list. Caps per day + overall so a bad payload cannot
// grow the row unbounded.
export function sanitizeSatsangs(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return { satsangs: [], errors: ["Add at least one satsang"] };
  }

  const errors = [];
  const satsangs = [];
  const perDay = new Map();

  for (let i = 0; i < list.length; i += 1) {
    if (satsangs.length >= MAX_SATSANGS_TOTAL) {
      errors.push(`Too many satsangs (max ${MAX_SATSANGS_TOTAL})`);
      break;
    }
    const result = sanitizeSatsang(list[i]);
    if (result.error) {
      errors.push(`Satsang ${i + 1}: ${result.error}`);
      continue;
    }
    const count = (perDay.get(result.value.day) || 0) + 1;
    if (count > MAX_SATSANGS_PER_DAY) {
      errors.push(`${DAY_LABELS[result.value.day]}: max ${MAX_SATSANGS_PER_DAY} satsangs`);
      continue;
    }
    perDay.set(result.value.day, count);
    satsangs.push(result.value);
  }

  satsangs.sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime));
  return { satsangs, errors };
}

export function summarizeSatsangs(satsangs) {
  const list = Array.isArray(satsangs) ? satsangs : [];
  const days = [...new Set(list.map((s) => s.day))].sort((a, b) => a - b);
  const byCategory = {};
  const bySession = {};
  const byLanguage = {};
  for (const s of list) {
    byCategory[s.category] = (byCategory[s.category] || 0) + 1;
    bySession[s.session] = (bySession[s.session] || 0) + 1;
    byLanguage[s.language] = (byLanguage[s.language] || 0) + 1;
  }
  return {
    total: list.length,
    days,
    dayLabels: days.map((d) => DAY_LABELS[d]),
    byCategory,
    bySession,
    byLanguage,
  };
}

// Case/space-insensitive key used to match a submitted branch against the
// admin branch master (for the "who has not submitted" list).
export function branchKey(zoneNo, branchName) {
  const norm = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `${norm(zoneNo)}|${norm(branchName)}`;
}

export function formatDayList(days) {
  const list = Array.isArray(days) ? days : [];
  return list
    .slice()
    .sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b))
    .map((d) => DAY_LABELS[d])
    .join(", ");
}


export function clampDay(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 6) return null;
  return n;
}

function pick(value, allowed) {
  const s = String(value || "").trim().toLowerCase();
  return allowed.some((a) => a.value === s) ? s : null;
}
