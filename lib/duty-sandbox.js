// lib/duty-sandbox.js
//
// Feature-branch sandbox data + generation. Pure helpers plus browser
// localStorage persistence. Nothing here touches the live database.
//
// Sandbox shape:
//   sectors:    [{ id, name }]
//   branches:   [{ id, name, code, sectorId, city, language,
//                  localPracharakName, outsideCountLast3Months, contact }]
//   satsangs:   [{ id, branchId, name, category, dayOfWeek, time, language,
//                  rating, localPracharakName }]
//   pracharaks: [{ id, name, contact, sectorId, languages[], maxPerWeek,
//                  maxPerMonth, unavailable:[{startDate,endDate}],
//                  recentOutsideCount, isActive }]
//   preferences:[{ id, pracharakId, sectorIds[], days[], weeks[], times[] }]

import { generateSundayDutyPlan } from "./duty-sunday-planner.js";
import { assignSlotsWithFlow } from "./duty-assignment-flow.js";

export const SANDBOX_KEY = "snm_duty_sandbox_v1";
export const CATEGORY_LABELS = {
  general: "General Satsang",
  main: "Main Satsang",
  regular: "Regular Satsang",
  evening: "Evening Sangat",
  special: "Special Sangat",
};
export const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function newId(prefix = "sb") {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

function pad(n) {
  return n < 10 ? `0${n}` : `${n}`;
}
function ymd(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function occurrencesInMonth(year, month, dayOfWeek) {
  const out = [];
  const total = daysInMonth(year, month);
  for (let day = 1; day <= total; day += 1) {
    if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === dayOfWeek) {
      out.push({ date: ymd(year, month, day), dayOfWeek, weekOfMonth: Math.floor((day - 1) / 7) + 1 });
    }
  }
  return out;
}
function isUnavailable(p, date) {
  for (const raw of p.unavailable || []) {
    const r = typeof raw === "string"
      ? { startDate: raw, endDate: raw }
      : { startDate: raw.startDate || raw.from, endDate: raw.endDate || raw.to || raw.startDate || raw.from };
    if (!r.startDate || !r.endDate) continue;
    if (String(r.startDate).slice(0, 10) <= date && date <= String(r.endDate).slice(0, 10)) return true;
  }
  return false;
}
function languageMatches(satsang, p) {
  const req = satsang?.language || null;
  if (!req || req === "any") return true;
  const langs = Array.isArray(p.languages) ? p.languages : [];
  if (!langs.length) return false;
  return langs.includes(req) || langs.includes("general");
}

export function createDefaultSandbox() {
  const sectors = [
    { id: "sec-north", name: "North" },
    { id: "sec-south", name: "South" },
  ];
  const branches = [
    { id: "br-1", name: "Demo Branch One", code: "DEMO-01", sectorId: "sec-north", city: "City A", language: "hindi", localPracharakName: "Ramesh Ji", outsideCountLast3Months: 1, contact: "" },
    { id: "br-2", name: "Demo Branch Two", code: "DEMO-02", sectorId: "sec-south", city: "City B", language: "punjabi", localPracharakName: "", outsideCountLast3Months: 3, contact: "" },
  ];
  const satsangs = [
    { id: "sat-1", branchId: "br-1", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:00", language: "hindi", rating: 1, localPracharakName: "" },
    { id: "sat-2", branchId: "br-2", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:00", language: "punjabi", rating: 1, localPracharakName: "" },
    { id: "sat-3", branchId: "br-1", name: "Thursday Evening Satsang", category: "evening", dayOfWeek: 4, time: "18:30", language: "hindi", rating: 2, localPracharakName: "" },
  ];
  const pracharaks = [
    { id: "pr-1", name: "Ramesh Ji", contact: "", sectorId: "sec-north", languages: ["hindi", "general"], maxPerWeek: 1, maxPerMonth: 4, unavailable: [], recentOutsideCount: 1, isActive: true },
    { id: "pr-2", name: "Suresh Ji", contact: "", sectorId: "sec-north", languages: ["punjabi", "general"], maxPerWeek: 1, maxPerMonth: 4, unavailable: [], recentOutsideCount: 2, isActive: true },
    { id: "pr-3", name: "Mahesh Ji", contact: "", sectorId: "sec-south", languages: ["hindi", "english"], maxPerWeek: 2, maxPerMonth: 5, unavailable: [], recentOutsideCount: 0, isActive: true },
  ];
  return { sectors, branches, satsangs, pracharaks, preferences: [] };
}

// A ready-made 10-satsang / 5-pracharak demo built from the default sandbox.
export function createDemoSandbox() {
  const base = createDefaultSandbox();
  const branches = [
    ...base.branches,
    { id: "br-3", name: "Demo Branch Three", code: "DEMO-03", sectorId: "sec-north", city: "City A", language: "hindi", localPracharakName: "Suresh Ji", outsideCountLast3Months: 0, contact: "" },
    { id: "br-4", name: "Demo Branch Four", code: "DEMO-04", sectorId: "sec-south", city: "City C", language: "english", localPracharakName: "", outsideCountLast3Months: 5, contact: "" },
  ];
  const satsangs = [
    { id: "sat-1", branchId: "br-1", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:00", language: "hindi", rating: 1, localPracharakName: "" },
    { id: "sat-2", branchId: "br-2", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:00", language: "punjabi", rating: 1, localPracharakName: "" },
    { id: "sat-3", branchId: "br-3", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:30", language: "hindi", rating: 1, localPracharakName: "" },
    { id: "sat-4", branchId: "br-4", name: "Sunday General Satsang", category: "general", dayOfWeek: 0, time: "10:00", language: "english", rating: 2, localPracharakName: "" },
    { id: "sat-5", branchId: "br-1", name: "Thursday Evening Satsang", category: "evening", dayOfWeek: 4, time: "18:30", language: "hindi", rating: 2, localPracharakName: "" },
    { id: "sat-6", branchId: "br-2", name: "Saturday Evening Satsang", category: "evening", dayOfWeek: 6, time: "18:00", language: "punjabi", rating: 2, localPracharakName: "" },
    { id: "sat-7", branchId: "br-3", name: "Wednesday Regular Satsang", category: "regular", dayOfWeek: 3, time: "19:00", language: "hindi", rating: 3, localPracharakName: "" },
    { id: "sat-8", branchId: "br-4", name: "Friday Regular Satsang", category: "regular", dayOfWeek: 5, time: "19:00", language: "english", rating: 3, localPracharakName: "" },
    { id: "sat-9", branchId: "br-1", name: "Monthly Special Satsang", category: "special", dayOfWeek: 2, time: "19:00", language: "hindi", rating: 2, localPracharakName: "" },
    { id: "sat-10", branchId: "br-4", name: "Mahila Satsang", category: "special", dayOfWeek: 1, time: "16:00", language: "english", rating: 2, localPracharakName: "Mahesh Ji" },
  ];
  const pracharaks = [
    { id: "pr-1", name: "Ramesh Ji", contact: "9000000001", sectorId: "sec-north", languages: ["hindi", "general"], maxPerWeek: 1, maxPerMonth: 4, unavailable: [], recentOutsideCount: 1, isActive: true },
    { id: "pr-2", name: "Suresh Ji", contact: "9000000002", sectorId: "sec-north", languages: ["punjabi", "general"], maxPerWeek: 1, maxPerMonth: 4, unavailable: [], recentOutsideCount: 2, isActive: true },
    { id: "pr-3", name: "Mahesh Ji", contact: "9000000003", sectorId: "sec-south", languages: ["hindi", "english"], maxPerWeek: 2, maxPerMonth: 5, unavailable: [], recentOutsideCount: 0, isActive: true },
    { id: "pr-4", name: "Dinesh Ji", contact: "9000000004", sectorId: "sec-south", languages: ["english", "general"], maxPerWeek: 1, maxPerMonth: 3, unavailable: [{ startDate: "2027-01-31", endDate: "2027-01-31" }], recentOutsideCount: 4, isActive: true },
    { id: "pr-5", name: "Anil Ji", contact: "9000000005", sectorId: "sec-north", languages: ["hindi", "punjabi"], maxPerWeek: 2, maxPerMonth: 5, unavailable: [], recentOutsideCount: 3, isActive: true },
  ];
  return { sectors: base.sectors, branches, satsangs, pracharaks, preferences: [] };
}

// ---------- browser persistence (safe no-ops on the server) ----------
export function loadSandbox() {
  if (typeof window === "undefined") return createDefaultSandbox();
  try {
    const raw = window.localStorage.getItem(SANDBOX_KEY);
    if (!raw) return createDefaultSandbox();
    const data = JSON.parse(raw);
    return {
      sectors: data.sectors || [],
      branches: data.branches || [],
      satsangs: data.satsangs || [],
      pracharaks: data.pracharaks || [],
      preferences: data.preferences || [],
    };
  } catch {
    return createDefaultSandbox();
  }
}

export function saveSandbox(sandbox) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SANDBOX_KEY, JSON.stringify(sandbox));
  } catch {
    // storage blocked/full — sandbox still lives in memory
  }
}

export function resetSandbox() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SANDBOX_KEY);
  } catch {
    // ignore
  }
}


// ---------- generation ----------
export function generateSandboxMonth(sandbox, { year = 2027, month = 1, seed = 20270101 } = {}) {
  const { branches = [], satsangs = [], pracharaks = [] } = sandbox || {};
  const branchById = new Map(branches.map((b) => [b.id, b]));
  const satsangById = new Map(satsangs.map((s) => [s.id, s]));
  const activePracharaks = pracharaks.filter((p) => p.isActive !== false);

  // Sunday general/main satsang: one per branch feeds the Sunday planner rules.
  const sundayGeneral = satsangs.filter(
    (s) => Number(s.dayOfWeek) === 0 && (s.category === "general" || s.category === "main"),
  );
  const seenBranches = new Set();
  const handledSatsangIds = new Set();
  const sundayBranches = [];
  for (const s of sundayGeneral) {
    const b = branchById.get(s.branchId);
    if (!b || seenBranches.has(b.id)) continue;
    seenBranches.add(b.id);
    handledSatsangIds.add(s.id);
    sundayBranches.push({
      id: b.id,
      name: b.name,
      sectorId: b.sectorId || null,
      language: s.language || b.language || null,
      localPracharakName: s.localPracharakName || b.localPracharakName || null,
      outsideCountLast3Months: Number(b.outsideCountLast3Months) || 0,
      satsangId: s.id,
      satsangName: s.name,
    });
  }

  const sundayPlan = generateSundayDutyPlan({
    year,
    month,
    branches: sundayBranches,
    pracharaks: activePracharaks,
    seed,
  });

  const monthlyUsed = new Map();
  for (const a of sundayPlan.assignments) {
    if (a.status === "assigned" && a.pracharakId) {
      monthlyUsed.set(a.pracharakId, (monthlyUsed.get(a.pracharakId) || 0) + 1);
    }
  }

  const assignments = [];
  for (const a of sundayPlan.assignments) {
    const s = satsangById.get(a.satsangId);
    const b = branchById.get(a.branchId);
    assignments.push({
      date: a.date,
      weekOfMonth: a.weekOfMonth,
      dayOfWeek: 0,
      sectorId: a.sectorId,
      branchId: a.branchId,
      branchName: a.branchName || b?.name || null,
      satsangId: a.satsangId,
      satsangName: a.satsangName || s?.name || null,
      category: s?.category || "general",
      time: s?.time || "",
      kind: a.kind,
      status: a.status,
      pracharakId: a.pracharakId || null,
      pracharakName: a.pracharakName || null,
      reason: a.reason || null,
      source: "sunday_rule",
    });
  }

  // All other satsangs: one named pracharak per occurrence, or a named local.
  const otherSatsangs = satsangs.filter((s) => !handledSatsangIds.has(s.id));
  const flowSlots = [];
  const flowMeta = new Map();
  for (const s of otherSatsangs) {
    const b = branchById.get(s.branchId);
    if (!b) continue;
    const occs = occurrencesInMonth(year, month, Number(s.dayOfWeek) || 0);
    for (const o of occs) {
      const localName = s.localPracharakName || b.localPracharakName || null;
      if (localName) {
        assignments.push({
          date: o.date, weekOfMonth: o.weekOfMonth, dayOfWeek: o.dayOfWeek,
          sectorId: b.sectorId || null, branchId: b.id, branchName: b.name,
          satsangId: s.id, satsangName: s.name, category: s.category, time: s.time || "",
          kind: "local", status: "local", pracharakId: null, pracharakName: localName,
          reason: "local_slot", source: "other_satsang",
        });
      } else {
        const key = `${s.id}|${o.date}`;
        flowSlots.push({
          key,
          date: o.date,
          language: s.language || b.language || null,
          order: Number(b.outsideCountLast3Months) || 0,
        });
        flowMeta.set(key, { o, s, b });
      }
    }
  }


  if (flowSlots.length) {
    const flow = assignSlotsWithFlow({
      pracharaks: activePracharaks,
      slots: flowSlots,
      capacityFor: (p) => Math.max(0, Number(p.maxPerMonth ?? 4) - (monthlyUsed.get(p.id) || 0)),
      canAssign: (p, { date, language }) =>
        p.isActive !== false &&
        !isUnavailable(p, date) &&
        Number(p.maxPerWeek ?? 1) >= 1 &&
        languageMatches({ language }, p),
      orderPracharaks: (a, b) =>
        (Number(a.recentOutsideCount) || 0) - (Number(b.recentOutsideCount) || 0) ||
        String(a.id).localeCompare(String(b.id)),
    });
    for (const slot of flowSlots) {
      const meta = flowMeta.get(slot.key);
      const pid = flow.assignments.get(slot.key) || null;
      const p = pid ? activePracharaks.find((x) => x.id === pid) : null;
      assignments.push({
        date: meta.o.date, weekOfMonth: meta.o.weekOfMonth, dayOfWeek: meta.o.dayOfWeek,
        sectorId: meta.b.sectorId || null, branchId: meta.b.id, branchName: meta.b.name,
        satsangId: meta.s.id, satsangName: meta.s.name, category: meta.s.category, time: meta.s.time || "",
        kind: "outside", status: p ? "assigned" : "unfilled",
        pracharakId: p?.id || null, pracharakName: p?.name || null,
        reason: p ? "outside_assigned" : "outside_unfilled", source: "other_satsang",
      });
    }
  }

  assignments.sort((a, b) =>
    (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
    String(a.branchName || "").localeCompare(String(b.branchName || "")) ||
    String(a.time || "").localeCompare(String(b.time || "")),
  );

  const outside = assignments.filter((a) => a.kind === "outside");
  const outsideFilled = outside.filter((a) => a.status === "assigned").length;
  const local = assignments.filter((a) => a.kind === "local").length;
  const discourse = assignments.filter((a) => a.kind === "discourse").length;
  const unfilled = assignments.filter((a) => a.status === "unfilled").length;

  return {
    year,
    month,
    monthKey: `${year}-${pad(month)}`,
    sundays: sundayPlan.sundays,
    sundayPlan,
    assignments,
    summary: {
      total: assignments.length,
      discourse,
      local,
      outside: outside.length,
      outsideFilled,
      outsideUnfilled: outside.length - outsideFilled,
      unfilled,
      branches: branches.length,
      satsangs: satsangs.length,
      pracharaks: activePracharaks.length,
      byBranch: sundayPlan.byBranch,
      distribution: sundayPlan.summary.distribution,
    },
  };
}

// ---------- data quality / unavailable overview ----------
export function sandboxQuality(sandbox) {
  const { branches = [], satsangs = [], pracharaks = [] } = sandbox || {};
  const issues = [];
  const branchIds = new Set(branches.map((b) => b.id));
  const pracharakNames = new Set(pracharaks.map((p) => String(p.name || "").trim()));

  for (const b of branches) {
    const own = satsangs.filter((s) => s.branchId === b.id);
    if (!own.length) issues.push({ type: "warning", message: `${b.name} has no satsang.` });
    const sundayGeneral = own.filter((s) => Number(s.dayOfWeek) === 0 && (s.category === "general" || s.category === "main"));
    if (!sundayGeneral.length) issues.push({ type: "info", message: `${b.name} has no Sunday general/main satsang.` });
    if (sundayGeneral.length > 1) issues.push({ type: "warning", message: `${b.name} has ${sundayGeneral.length} Sunday general/main satsangs; only the first is used.` });
    if (sundayGeneral.length && !b.localPracharakName && !sundayGeneral.some((s) => s.localPracharakName)) {
      issues.push({ type: "info", message: `${b.name} has no local pracharak name for its Sunday general satsang.` });
    }
  }
  for (const s of satsangs) {
    if (!branchIds.has(s.branchId)) issues.push({ type: "error", message: `Satsang "${s.name}" has no valid branch.` });
    const local = s.localPracharakName || "";
    if (local && !pracharakNames.has(String(local).trim())) {
      issues.push({ type: "info", message: `Local pracharak "${local}" for "${s.name}" is not in the Pracharak Master (free-text local name).` });
    }
  }
  const seenNames = new Map();
  for (const p of pracharaks) {
    if (!Array.isArray(p.languages) || !p.languages.length) issues.push({ type: "warning", message: `${p.name} has no language.` });
    if (Number(p.maxPerMonth ?? 0) < 1) issues.push({ type: "error", message: `${p.name} has max per month below 1.` });
    if (seenNames.has(p.name)) issues.push({ type: "warning", message: `Duplicate pracharak name: ${p.name}.` });
    seenNames.set(p.name, true);
  }

  return {
    ok: issues.filter((i) => i.type === "error").length === 0,
    issues,
    summary: {
      errors: issues.filter((i) => i.type === "error").length,
      warnings: issues.filter((i) => i.type === "warning").length,
      info: issues.filter((i) => i.type === "info").length,
    },
  };
}

export function sandboxUnavailable(sandbox) {
  const { pracharaks = [] } = sandbox || {};
  const rows = [];
  for (const p of pracharaks) {
    for (const raw of p.unavailable || []) {
      const r = typeof raw === "string" ? { startDate: raw, endDate: raw } : raw;
      if (!r?.startDate) continue;
      rows.push({
        pracharakId: p.id,
        name: p.name,
        startDate: String(r.startDate).slice(0, 10),
        endDate: String(r.endDate || r.startDate).slice(0, 10),
      });
    }
  }
  return rows.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name));
}

