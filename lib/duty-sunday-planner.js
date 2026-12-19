// lib/duty-sunday-planner.js
//
// PURE Sunday general/main satsang planner (Steps 1-3 of the duty plan).
// No DB, no framework imports. Mock data is supplied by callers/tests.
//
// Rules implemented:
//   1st Sunday  -> Sadguru Mata Ji's discourse: no pracharak.
//   5-Sunday month -> 2nd local, 3rd outside, 4th local, 5th outside.
//   4-Sunday month -> each branch gets L-O-L (1 outside) or O-L-O (2 outside).
//   "Give 2 first" -> O-L-O goes to branches with the fewest outside duties
//                     in the last 3 months (ascending, deterministic tie-break).
//   Local slots    -> never need a pracharak record; rendered "Local Pracharak"
//                     and are never unfilled.
//   Outside slots  -> exactly one named active pracharak per slot.
//   Unfilled       -> if no outside pracharak clears the rules, report it.
//   Hard limits    -> max per week, max per month, unavailable dates, one duty
//                     per pracharak per day, language match.
//   Sector-level satsang -> exactly ONE slot per satsang, never one per branch.

import { assignSlotsWithFlow } from "./duty-assignment-flow.js";

const DAY_MS = 24 * 60 * 60 * 1000;
export const LOCAL_LABEL = "Local Pracharak";

export const KIND = Object.freeze({ DISCOURSE: "discourse", LOCAL: "local", OUTSIDE: "outside" });
export const STATUS = Object.freeze({
  DISCOURSE: "discourse",
  LOCAL: "local",
  ASSIGNED: "assigned",
  UNFILLED: "unfilled",
});

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

export function ymd(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Every Sunday in the target month with its occurrence number (1..5).
export function sundaysInMonth(year, month) {
  const out = [];
  const total = daysInMonth(year, month);
  for (let day = 1; day <= total; day += 1) {
    if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0) {
      out.push({ date: ymd(year, month, day), day, weekOfMonth: Math.floor((day - 1) / 7) + 1 });
    }
  }
  return out;
}

// Stable FNV-1a hash → 32-bit int, used for deterministic tie-breaks.
export function hashStr(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ISO week key used for the weekly limit ("2027-W02").
export function isoWeekKey(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dow + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const fDow = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDow + 3);
  const week = 1 + Math.round((date - firstThursday) / (7 * DAY_MS));
  return `${date.getUTCFullYear()}-W${pad2(week)}`;
}

function toRange(entry) {
  if (!entry) return null;
  if (typeof entry === "string") return { startDate: entry, endDate: entry };
  const startDate = entry.startDate || entry.from || entry.start;
  const endDate = entry.endDate || entry.to || entry.end || startDate;
  if (!startDate || !endDate) return null;
  return { startDate: String(startDate).slice(0, 10), endDate: String(endDate).slice(0, 10) };
}

// Unavailable dates: [{startDate,endDate}] or ["YYYY-MM-DD"].
export function isUnavailable(pracharak, dateStr) {
  const list = pracharak?.unavailable || pracharak?.unavailableDates || [];
  for (const raw of list) {
    const r = toRange(raw);
    if (!r) continue;
    if (r.startDate <= dateStr && dateStr <= r.endDate) return true;
  }
  return false;
}

export function isActive(pracharak) {
  return pracharak && pracharak.isActive !== false;
}

// A branch language of null/""/"any" matches everyone. A pracharak with
// "general" matches every language; otherwise their languages must include it.
export function languageMatches(branch, pracharak) {
  const required = branch?.language || branch?.requiredLanguage || null;
  if (!required || required === "any") return true;
  const langs = Array.isArray(pracharak?.languages) ? pracharak.languages : [];
  if (langs.length === 0) return false;
  return langs.includes(required) || langs.includes("general");
}

function maxOf(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

// Local slots never need a pracharak and are never unfilled.
function localAssignment(branch, sunday) {
  return {
    date: sunday.date,
    weekOfMonth: sunday.weekOfMonth,
    sectorId: branch.sectorId || null,
    branchId: branch.id,
    branchName: branch.name,
    satsangId: branch.satsangId || null,
    satsangName: branch.satsangName || null,
    kind: KIND.LOCAL,
    status: STATUS.LOCAL,
    pracharakId: null,
    pracharakName: branch.localPracharakName || LOCAL_LABEL,
    localPracharakName: branch.localPracharakName || null,
    reason: "local_slot",
  };
}

function discourseAssignment(branch, sunday) {
  return {
    date: sunday.date,
    weekOfMonth: sunday.weekOfMonth,
    sectorId: branch?.sectorId || null,
    branchId: branch?.id || null,
    branchName: branch?.name || null,
    satsangId: branch?.satsangId || null,
    satsangName: branch?.satsangName || null,
    kind: KIND.DISCOURSE,
    status: STATUS.DISCOURSE,
    pracharakId: null,
    pracharakName: null,
    reason: "huzoor_discourse",
  };
}

// Main entry point.
//
// input = {
//   year, month,
//   branches: [{ id, name, sectorId, language?, outsideCountLast3Months?,
//                satsangId?, satsangName? }],
//   pracharaks: [{ id, name, sectorId, isActive?, languages?,
//                  maxPerWeek?, maxPerMonth?, recentOutsideCount?,
//                  unavailable?: [{startDate,endDate}|"YYYY-MM-DD"] }],
//   sectorSatsangs: [{ id, name, sectorId, language? }], // ONE slot each
//   seed
// }
export function generateSundayDutyPlan(input) {
  const { year, month, branches = [], pracharaks = [], sectorSatsangs = [], seed = 20270101 } = input || {};

  const sundays = sundaysInMonth(year, month);
  const nonDiscourse = sundays.filter((s) => s.weekOfMonth !== 1);
  const fiveSunday = nonDiscourse.length >= 4; // 5 Sundays in the month
  const activePracharaks = pracharaks.filter(isActive);

  // Fairness order: fewest outside duties in the last 3 months first.
  const orderedBranches = branches.slice().sort((a, b) => {
    const ao = Number(a.outsideCountLast3Months) || 0;
    const bo = Number(b.outsideCountLast3Months) || 0;
    if (ao !== bo) return ao - bo;
    return String(a.id).localeCompare(String(b.id));
  });

  // Outside Sundays: 3rd + 5th (5-Sunday month) or 2nd + 3rd + 4th (4-Sunday).
  const outsideSundayList = fiveSunday
    ? sundays.filter((s) => s.weekOfMonth === 3 || s.weekOfMonth === 5)
    : sundays.filter((s) => s.weekOfMonth >= 2 && s.weekOfMonth <= 4);

  const capacityByDate = new Map();
  for (const s of outsideSundayList) {
    capacityByDate.set(
      s.date,
      activePracharaks.filter(
        (p) => !isUnavailable(p, s.date) && maxOf(p.maxPerWeek, 1) >= 1 && maxOf(p.maxPerMonth, 4) >= 1,
      ).length,
    );
  }
  const totalMonthlyCapacity = activePracharaks.reduce((sum, p) => sum + maxOf(p.maxPerMonth, 4), 0);

  // outsidePlan: branchId -> Set of outside dates (0, 1 or 2). First pass fills
  // one outside duty for as many branches as possible; the second pass only
  // runs afterwards and gives seconds to the fewest-past-outside branches.
  const outsidePlan = new Map(branches.map((b) => [b.id, new Set()]));
  let oLolCount = 0;

  if (fiveSunday) {
    const dates = outsideSundayList.map((s) => s.date); // [wom3, wom5]
    const remaining = new Map(dates.map((d) => [d, capacityByDate.get(d) || 0]));
    const maxTotal = Math.min(
      dates.reduce((sum, d) => sum + (remaining.get(d) || 0), 0),
      totalMonthlyCapacity,
    );
    const withOne = [];
    let placed = 0;

    // First pass: every branch's FIRST outside duty.
    for (const b of orderedBranches) {
      if (placed >= maxTotal) break;
      let pick = null;
      for (const d of dates) {
        if ((remaining.get(d) || 0) <= 0) continue;
        if (!pick || remaining.get(d) > remaining.get(pick)) pick = d;
      }
      if (!pick) break;
      outsidePlan.get(b.id).add(pick);
      remaining.set(pick, remaining.get(pick) - 1);
      placed += 1;
      withOne.push(b);
    }

    // Second pass: only after every possible FIRST duty is placed.
    for (const b of withOne) {
      if (placed >= maxTotal) break;
      const plan = outsidePlan.get(b.id);
      const other = dates.find((d) => !plan.has(d));
      if (other && (remaining.get(other) || 0) > 0) {
        plan.add(other);
        remaining.set(other, remaining.get(other) - 1);
        placed += 1;
      }
    }
  } else {
    const d2 = outsideSundayList[0].date;
    const d3 = outsideSundayList[1].date;
    const d4 = outsideSundayList[2].date;
    const c2 = capacityByDate.get(d2) || 0;
    const c3 = capacityByDate.get(d3) || 0;
    const c4 = capacityByDate.get(d4) || 0;

    // O-L-O branches need wom2 + wom4; L-O-L branches need wom3.
    // B is capped by wom2/wom4 capacity and by total monthly capacity.
    const bMax = Math.max(0, Math.min(branches.length, c2, c4, totalMonthlyCapacity - branches.length));
    oLolCount = bMax;
    const twoOutside = orderedBranches.slice(0, oLolCount);
    const oneOutside = orderedBranches.slice(oLolCount);

    // First duties first: wom2 for O-L-O branches, then wom3 for the rest.
    for (const b of twoOutside) {
      outsidePlan.get(b.id).add(d2);
      outsidePlan.get(b.id).add(d4);
    }
    const w3Count = Math.min(oneOutside.length, c3);
    for (let i = 0; i < w3Count; i += 1) outsidePlan.get(oneOutside[i].id).add(d3);
  }

  const plannedDistribution = { 0: 0, 1: 0, 2: 0 };
  for (const plan of outsidePlan.values()) {
    plannedDistribution[plan.size] = (plannedDistribution[plan.size] || 0) + 1;
  }

  const assignments = [];
  const unfilled = [];
  const monthlyUsed = new Map(); // pracharakId -> assignments this month
  const pById = new Map(activePracharaks.map((p) => [p.id, p]));
  const weekByDate = new Map(sundays.map((s) => [s.date, s.weekOfMonth]));

  const recordOutside = (b, date, planned, chosenId, isSectorSatsang) => {
    const chosen = chosenId ? pById.get(chosenId) : null;
    const base = {
      date,
      weekOfMonth: weekByDate.get(date),
      sectorId: b.sectorId || null,
      branchId: b.id || null,
      branchName: b.name || null,
      satsangId: b.satsangId || null,
      satsangName: b.satsangName || null,
      kind: KIND.OUTSIDE,
    };
    if (chosen) {
      assignments.push({
        ...base,
        status: STATUS.ASSIGNED,
        pracharakId: chosen.id,
        pracharakName: chosen.name,
        reason: isSectorSatsang ? "sector_satsang_outside" : "outside_assigned",
      });
      return true;
    }
    const reason = isSectorSatsang
      ? "sector_satsang_unfilled"
      : planned === "second"
        ? "second_outside_unfilled"
        : "first_outside_unfilled";
    assignments.push({ ...base, status: STATUS.UNFILLED, pracharakId: null, pracharakName: null, reason });
    unfilled.push({
      date,
      weekOfMonth: weekByDate.get(date),
      branchId: b.id || null,
      branchName: b.name || null,
      satsangId: b.satsangId || null,
      sectorId: b.sectorId || null,
      reason,
      blockers: { noEligible: 1 },
    });
    return false;
  };

  const rankById = new Map(orderedBranches.map((b, i) => [b.id, i]));
  const outsideKeySet = new Set();
  for (const [branchId, plan] of outsidePlan) {
    for (const d of plan) outsideKeySet.add(`${branchId}|${d}`);
  }

  // 1) Non-outside assignments: discourse, local, or Unfilled when a branch
  //    cannot get its FIRST outside duty at all.
  for (const s of sundays) {
    for (const b of orderedBranches) {
      if (s.weekOfMonth === 1) {
        assignments.push(discourseAssignment(b, s));
        continue;
      }
      if (outsideKeySet.has(`${b.id}|${s.date}`)) continue;
      const plan = outsidePlan.get(b.id);
      if (plan.size === 0 && s.weekOfMonth === 3) {
        const reason = "no_first_outside";
        assignments.push({
          date: s.date,
          weekOfMonth: s.weekOfMonth,
          sectorId: b.sectorId || null,
          branchId: b.id,
          branchName: b.name,
          satsangId: b.satsangId || null,
          satsangName: b.satsangName || null,
          kind: KIND.OUTSIDE,
          status: STATUS.UNFILLED,
          pracharakId: null,
          pracharakName: null,
          reason,
        });
        unfilled.push({
          date: s.date,
          weekOfMonth: s.weekOfMonth,
          branchId: b.id,
          branchName: b.name,
          satsangId: b.satsangId || null,
          sectorId: b.sectorId || null,
          reason,
          blockers: { noCapacity: 1 },
        });
      } else {
        assignments.push(localAssignment(b, s));
      }
    }
  }

  // 2) Planned outside slots in two phases: every branch's FIRST duty before
  //    any SECOND duty. A planned second that cannot be filled is Unfilled.
  const branchSlots = [];
  for (const b of orderedBranches) {
    const plan = outsidePlan.get(b.id);
    if (plan.size === 0) continue;
    const dates = [...plan].sort();
    if (fiveSunday) {
      branchSlots.push({ branch: b, date: dates[0], phase: 1, planned: "first" });
      if (dates.length === 2) {
        branchSlots.push({ branch: b, date: dates[1], phase: 2, planned: "second" });
      }
    } else if (dates.length === 2) {
      branchSlots.push({ branch: b, date: outsideSundayList[0].date, phase: 1, planned: "first" });
      branchSlots.push({ branch: b, date: outsideSundayList[2].date, phase: 2, planned: "second" });
    } else {
      branchSlots.push({ branch: b, date: dates[0], phase: 1, planned: "first" });
    }
  }
  branchSlots.sort(
    (a, b) =>
      a.phase - b.phase ||
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (rankById.get(a.branch.id) ?? 0) - (rankById.get(b.branch.id) ?? 0),
  );

  const toFlowSlot = (slot, planned) => ({
    key: `${slot.date}|${slot.branch.id || "sector"}`,
    date: slot.date,
    language: slot.branch.language || null,
    order: rankById.get(slot.branch.id) ?? 0,
    branch: slot.branch,
    planned,
  });

  const firstFlowSlots = branchSlots.filter((s) => s.phase === 1).map((s) => toFlowSlot(s, "first"));
  const secondFlowSlots = branchSlots.filter((s) => s.phase === 2).map((s) => toFlowSlot(s, "second"));
  const sectorFlowSlots = [];
  for (const s of outsideSundayList) {
    for (const sat of sectorSatsangs) {
      sectorFlowSlots.push({
        key: `${s.date}|sector|${sat.id}`,
        date: s.date,
        language: sat.language || null,
        order: Number.MAX_SAFE_INTEGER,
        branch: {
          id: null,
          name: null,
          sectorId: sat.sectorId || null,
          language: sat.language || null,
          satsangId: sat.id,
          satsangName: sat.name,
        },
        planned: "first",
      });
    }
  }

  // Reserve one monthly slot for the last outside Sunday (for pracharaks with a
  // multi-duty limit) so the last Sunday does not run out of people.
  const capacityFor = (reserve) => (p) => {
    const maxMonth = maxOf(p.maxPerMonth, 4);
    const hold = maxMonth > 1 ? reserve : 0;
    return Math.max(0, maxMonth - (monthlyUsed.get(p.id) || 0) - hold);
  };
  const canAssign = (p, { date, language }) =>
    !isUnavailable(p, date) && maxOf(p.maxPerWeek, 1) >= 1 && languageMatches({ language }, p);
  const orderPracharaks = (a, b) =>
    (Number(a.recentOutsideCount) || 0) - (Number(b.recentOutsideCount) || 0) ||
    String(a.id).localeCompare(String(b.id));

  const applyFlow = (flow, slots, isSectorSatsang) => {
    for (const slot of slots) {
      recordOutside(
        slot.branch,
        slot.date,
        slot.planned || "first",
        flow.assignments.get(slot.key) || null,
        isSectorSatsang,
      );
    }
  };
  const addUsed = (flow) => {
    for (const [pid, n] of flow.used) monthlyUsed.set(pid, (monthlyUsed.get(pid) || 0) + n);
  };

  let firstFailures = 0;

  // Preferred: one combined matching for all branch outside duties. If it
  // covers every FIRST duty, use it (this shares language capacity optimally).
  const combinedSlots = [...firstFlowSlots, ...secondFlowSlots];
  let combinedUsed = false;
  if (combinedSlots.length) {
    const combined = assignSlotsWithFlow({
      pracharaks: activePracharaks,
      slots: combinedSlots,
      capacityFor: capacityFor(0),
      canAssign,
      orderPracharaks,
    });
    const firstsCovered = firstFlowSlots.every((s) => combined.assignments.has(s.key));
    if (firstsCovered) {
      applyFlow(combined, combinedSlots, false);
      addUsed(combined);
      combinedUsed = true;
    }
  }

  if (!combinedUsed) {
    // Fallback: every FIRST duty, then seconds only if every first is covered.
    // Retry without the last-Sunday reservation if it causes a first shortfall.
    let firstFlow = assignSlotsWithFlow({
      pracharaks: activePracharaks,
      slots: firstFlowSlots,
      capacityFor: capacityFor(1),
      canAssign,
      orderPracharaks,
    });
    if (firstFlow.filled < firstFlowSlots.length) {
      firstFlow = assignSlotsWithFlow({
        pracharaks: activePracharaks,
        slots: firstFlowSlots,
        capacityFor: capacityFor(0),
        canAssign,
        orderPracharaks,
      });
    }
    applyFlow(firstFlow, firstFlowSlots, false);
    addUsed(firstFlow);
    firstFailures = firstFlowSlots.length - firstFlow.filled;

    if (firstFailures === 0 && secondFlowSlots.length) {
      const secondFlow = assignSlotsWithFlow({
        pracharaks: activePracharaks,
        slots: secondFlowSlots,
        capacityFor: capacityFor(0),
        canAssign,
        orderPracharaks,
      });
      applyFlow(secondFlow, secondFlowSlots, false);
      addUsed(secondFlow);
    } else if (firstFailures > 0) {
      for (const slot of secondFlowSlots) {
        const sunday = sundays.find((x) => x.date === slot.date);
        if (sunday) assignments.push(localAssignment(slot.branch, sunday));
      }
    }
  }

  // 3) Sector-level satsangs: ONE slot per outside Sunday, never one per branch.
  if (firstFailures === 0 && sectorFlowSlots.length) {
    const sectorFlow = assignSlotsWithFlow({
      pracharaks: activePracharaks,
      slots: sectorFlowSlots,
      capacityFor: capacityFor(0),
      canAssign,
      orderPracharaks,
    });
    applyFlow(sectorFlow, sectorFlowSlots, true);
    addUsed(sectorFlow);
  } else if (sectorFlowSlots.length) {
    for (const slot of sectorFlowSlots) {
      recordOutside(slot.branch, slot.date, "first", null, true);
    }
  }

  assignments.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      String(a.branchName || a.satsangName || "").localeCompare(String(b.branchName || b.satsangName || "")),
  );

  // Per-branch planned/filled outside counts + 0/1/2 distribution.
  const byBranch = new Map();
  for (const b of branches) {
    byBranch.set(b.id, {
      branchId: b.id,
      branchName: b.name,
      sectorId: b.sectorId || null,
      language: b.language || null,
      plannedOutside: (outsidePlan.get(b.id) || new Set()).size,
      outsideFilled: 0,
    });
  }
  for (const a of assignments) {
    if (a.kind === KIND.OUTSIDE && a.status === STATUS.ASSIGNED && a.branchId && byBranch.has(a.branchId)) {
      byBranch.get(a.branchId).outsideFilled += 1;
    }
  }
  const distribution = { 0: 0, 1: 0, 2: 0, "3+": 0 };
  for (const row of byBranch.values()) {
    if (row.outsideFilled >= 3) distribution["3+"] += 1;
    else distribution[row.outsideFilled] += 1;
  }

  const localSlots = assignments.filter((a) => a.kind === KIND.LOCAL).length;
  const outsideSlots = assignments.filter((a) => a.kind === KIND.OUTSIDE).length;
  const outsideFilled = assignments.filter((a) => a.kind === KIND.OUTSIDE && a.status === STATUS.ASSIGNED).length;
  const outsideUnfilled = outsideSlots - outsideFilled;
  const pracharaksAtMonthlyCap = activePracharaks.filter(
    (p) => (monthlyUsed.get(p.id) || 0) >= maxOf(p.maxPerMonth, 4),
  ).length;

  return {
    year,
    month,
    monthKey: `${year}-${pad2(month)}`,
    fiveSunday,
    oLolCount: fiveSunday ? 0 : oLolCount,
    sundays,
    assignments,
    byBranch: [...byBranch.values()].sort((a, b) => a.branchName.localeCompare(b.branchName)),
    unfilled,
    summary: {
      branches: branches.length,
      pracharaks: activePracharaks.length,
      localSlots,
      outsideSlots,
      outsideFilled,
      outsideUnfilled,
      pracharaksAtMonthlyCap,
      distribution,
      plannedDistribution,
      branchesWithoutFirstOutside: plannedDistribution[0] || 0,
      totalMonthlyCapacity,
      capacityByDate: Object.fromEntries(capacityByDate),
      oLolCount: fiveSunday ? 0 : oLolCount,
    },
  };
}
