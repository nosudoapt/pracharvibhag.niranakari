// test/duty-sunday-planner.test.js
// Run with: node --test test/duty-sunday-planner.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateSundayDutyPlan,
  sundaysInMonth,
  LOCAL_LABEL,
  KIND,
  STATUS,
} from "../lib/duty-sunday-planner.js";

const S1 = { id: "s1", name: "Alpha" };
const S2 = { id: "s2", name: "Beta" };

function branch(id, sectorId = S1.id, outsideCountLast3Months = 0, language = null) {
  return {
    id,
    name: `MOCK ${sectorId} ${id}`,
    sectorId,
    category: "general",
    language,
    outsideCountLast3Months,
    satsangId: `sat-${id}`,
    satsangName: `Satsang ${id}`,
  };
}

function prac(id, extra = {}) {
  return {
    id,
    name: `Pracharak ${id}`,
    sectorId: S1.id,
    isActive: true,
    languages: ["general"],
    maxPerWeek: 1,
    maxPerMonth: 4,
    recentOutsideCount: 0,
    unavailable: [],
    ...extra,
  };
}

function byWom(plan, branchId) {
  return plan.assignments
    .filter((a) => a.branchId === branchId)
    .sort((a, b) => a.weekOfMonth - b.weekOfMonth);
}

test("sundaysInMonth: Jan 2027 has 5 Sundays, Feb 2027 has 4", () => {
  assert.deepEqual(sundaysInMonth(2027, 1).map((s) => s.date), [
    "2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31",
  ]);
  assert.deepEqual(sundaysInMonth(2027, 2).map((s) => s.date), [
    "2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28",
  ]);
});

test("5-Sunday month pattern: discourse, local, outside, local, outside", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1")],
    pracharaks: [prac("p1", { maxPerMonth: 10 })],
    seed: 1,
  });
  const rows = byWom(plan, "b1");
  assert.deepEqual(rows.map((r) => r.kind), [
    KIND.DISCOURSE, KIND.LOCAL, KIND.OUTSIDE, KIND.LOCAL, KIND.OUTSIDE,
  ]);
  assert.equal(rows[1].pracharakName, LOCAL_LABEL);
  assert.equal(rows[3].pracharakName, LOCAL_LABEL);
  assert.equal(rows[0].status, STATUS.DISCOURSE);
});

test("local slot shows the assigned local pracharak name when present", () => {
  const b = { ...branch("b1"), localPracharakName: "Ramesh Ji" };
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [b],
    pracharaks: [],
    seed: 1,
  });
  const locals = plan.assignments.filter((a) => a.kind === KIND.LOCAL);
  assert.ok(locals.length > 0);
  assert.ok(locals.every((a) => a.pracharakName === "Ramesh Ji"));
});

test("local slots never need a pracharak and are never unfilled", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1"), branch("b2")],
    pracharaks: [],
    seed: 1,
  });
  const locals = plan.assignments.filter((a) => a.kind === KIND.LOCAL);
  // 2 branches x (wom2, wom4, wom5) — wom5 is Local because no second outside.
  assert.equal(locals.length, 6);
  assert.ok(locals.every((a) => a.status === STATUS.LOCAL && a.pracharakName === LOCAL_LABEL));
  const firstMisses = plan.assignments.filter((a) => a.status === STATUS.UNFILLED);
  assert.equal(firstMisses.length, 2); // one per branch, on wom3
  assert.ok(firstMisses.every((a) => a.weekOfMonth === 3 && a.reason === "no_first_outside"));
  assert.equal(plan.summary.outsideFilled, 0);
  assert.equal(plan.summary.outsideUnfilled, 2);
});

test("outside slots are unfilled and reported when all pracharaks are unavailable", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1"), branch("b2")],
    pracharaks: [
      prac("p1", { unavailable: [{ startDate: "2027-01-01", endDate: "2027-01-31" }] }),
      prac("p2", { unavailable: [{ startDate: "2027-01-01", endDate: "2027-01-31" }] }),
    ],
    seed: 1,
  });
  assert.equal(plan.summary.outsideFilled, 0);
  assert.equal(plan.summary.outsideUnfilled, 2); // only the FIRST attempt is Unfilled
  assert.equal(plan.unfilled.length, 2);
  assert.ok(plan.unfilled.every((u) => u.blockers.noCapacity === 1));
});

test("hard monthly limit is respected", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1")],
    pracharaks: [prac("p1", { maxPerMonth: 1 })],
    seed: 1,
  });
  assert.equal(plan.summary.outsideFilled, 1);
  // The unplanned second outside is Local Pracharak, not Unfilled.
  assert.equal(plan.summary.outsideUnfilled, 0);
  const secondSunday = plan.assignments.find((a) => a.date === "2027-01-31");
  assert.equal(secondSunday.kind, KIND.LOCAL);
  assert.equal(secondSunday.pracharakName, LOCAL_LABEL);
});

test("hard weekly limit of 0 blocks every outside assignment", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1")],
    pracharaks: [prac("p1", { maxPerWeek: 0, maxPerMonth: 10 })],
    seed: 1,
  });
  assert.equal(plan.summary.outsideFilled, 0);
  assert.equal(plan.summary.outsideUnfilled, 1); // only the FIRST attempt
});

test("unavailable dates exclude a pracharak on that Sunday", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1")],
    pracharaks: [
      prac("p1", { unavailable: ["2027-01-17"] }),
      prac("p2", { unavailable: ["2027-01-31"] }),
    ],
    seed: 1,
  });
  const on17 = plan.assignments.find((a) => a.date === "2027-01-17");
  const on31 = plan.assignments.find((a) => a.date === "2027-01-31");
  assert.equal(on17.pracharakId, "p2");
  assert.equal(on31.pracharakId, "p1");
});

test("language requirement excludes pracharaks without the language", () => {
  const noMatch = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1", S1.id, 0, "punjabi")],
    pracharaks: [prac("p1", { languages: ["hindi"] })],
    seed: 1,
  });
  assert.equal(noMatch.summary.outsideFilled, 0);

  const match = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1", S1.id, 0, "punjabi")],
    pracharaks: [prac("p1", { languages: ["punjabi"] })],
    seed: 1,
  });
  assert.equal(match.summary.outsideFilled, 2);
});

test("one pracharak cannot take two outside slots on the same Sunday", () => {
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches: [branch("b1"), branch("b2")],
    pracharaks: [prac("p1", { maxPerMonth: 10 })],
    seed: 1,
  });
  for (const date of ["2027-01-17", "2027-01-31"]) {
    const ids = plan.assignments
      .filter((a) => a.date === date && a.kind === KIND.OUTSIDE && a.status === STATUS.ASSIGNED)
      .map((a) => a.pracharakId);
    assert.equal(new Set(ids).size, ids.length, `duplicate pracharak on ${date}`);
    assert.equal(ids.length, 1);
  }
  // One pracharak can cover two branches on two different Sundays.
  assert.equal(plan.summary.outsideFilled, 2);
  assert.equal(plan.summary.outsideUnfilled, 0);
});

test("4-Sunday month: fewest outside history gets the O-L-O (2 outside) pattern", () => {
  const branches = [
    branch("b0", S1.id, 0),
    branch("b1", S1.id, 1),
    branch("b5", S1.id, 5),
    branch("b6", S1.id, 6),
  ];
  // Two pracharaks => C(wom2)=C(wom4)=2, so only 2 branches can get O-L-O.
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 2,
    branches,
    pracharaks: [prac("p1", { maxPerMonth: 5 }), prac("p2", { maxPerMonth: 5 })],
    seed: 1,
  });
  assert.equal(plan.oLolCount, 2);
  const rows0 = byWom(plan, "b0");
  const rows5 = byWom(plan, "b5");
  assert.deepEqual(rows0.map((r) => r.kind), [KIND.DISCOURSE, KIND.OUTSIDE, KIND.LOCAL, KIND.OUTSIDE]);
  assert.deepEqual(rows5.map((r) => r.kind), [KIND.DISCOURSE, KIND.LOCAL, KIND.OUTSIDE, KIND.LOCAL]);
  assert.equal(plan.summary.outsideFilled, 6);
  assert.equal(plan.summary.outsideUnfilled, 0);
  assert.deepEqual(plan.summary.distribution, { 0: 0, 1: 2, 2: 2, "3+": 0 });
});

test("sector-level satsang creates ONE slot per Sunday, never one per branch", () => {
  const branches = [branch("b1"), branch("b2"), branch("b3"), branch("b4"), branch("b5")];
  const pracharaks = Array.from({ length: 10 }, (_, i) => prac(`p${i + 1}`, { maxPerMonth: 10 }));
  const plan = generateSundayDutyPlan({
    year: 2027,
    month: 1,
    branches,
    pracharaks,
    sectorSatsangs: [{ id: "sec-sat-1", name: "Sector Satsang", sectorId: S1.id }],
    seed: 1,
  });
  const sectorSlots = plan.assignments.filter((a) => a.satsangId === "sec-sat-1");
  const outsideSundays = plan.sundays.filter((s) => s.weekOfMonth === 3 || s.weekOfMonth === 5).length;
  // One slot per outside Sunday (2), NOT one per branch (5 x 2 = 10).
  assert.equal(sectorSlots.length, outsideSundays);
  assert.ok(sectorSlots.length < branches.length * outsideSundays);
  assert.equal(sectorSlots.filter((a) => a.branchId === null).length, outsideSundays);
});

test("deterministic: same seed and inputs produce identical plans", () => {
  const input = {
    year: 2027,
    month: 2,
    branches: [branch("b0", S1.id, 0), branch("b1", S1.id, 3)],
    pracharaks: [prac("p1"), prac("p2"), prac("p3")],
    seed: 42,
  };
  assert.deepEqual(generateSundayDutyPlan(input), generateSundayDutyPlan(input));
});

function mockScale() {
  const branches = Array.from({ length: 190 }, (_, i) => branch(`b${i}`, S1.id, i % 6));
  const pracharaks = Array.from({ length: 109 }, (_, i) =>
    prac(`p${i}`, { maxPerMonth: 4, maxPerWeek: 1, languages: ["general"], unavailable: [] }),
  );
  return { branches, pracharaks };
}

test("January mock-scale: every branch gets a FIRST outside before any SECOND", () => {
  const { branches, pracharaks } = mockScale();
  const plan = generateSundayDutyPlan({ year: 2027, month: 1, branches, pracharaks, seed: 20270101 });

  // 218 outside slots for 190 branches: 190 firsts, then 28 seconds.
  assert.equal(plan.summary.plannedDistribution[0], 0);
  assert.equal(plan.summary.plannedDistribution[1], 162);
  assert.equal(plan.summary.plannedDistribution[2], 28);
  assert.equal(plan.summary.outsideUnfilled, 0);
  assert.deepEqual(plan.summary.distribution, { 0: 0, 1: 162, 2: 28, "3+": 0 });
  assert.ok(plan.byBranch.every((r) => r.outsideFilled >= 1), "no branch should have 0 outside");

  // Lowest history gets the second outside duty.
  assert.equal(plan.byBranch.find((r) => r.branchId === "b0").outsideFilled, 2);
  assert.equal(plan.byBranch.find((r) => r.branchId === "b5").outsideFilled, 1);
});

test("February mock-scale: one or two outside per branch, none with zero", () => {
  const { branches, pracharaks } = mockScale();
  const plan = generateSundayDutyPlan({ year: 2027, month: 2, branches, pracharaks, seed: 20270101 });

  assert.equal(plan.summary.plannedDistribution[0], 0);
  assert.equal(plan.summary.plannedDistribution[1], 81);
  assert.equal(plan.summary.plannedDistribution[2], 109);
  assert.equal(plan.summary.outsideUnfilled, 0);
  assert.deepEqual(plan.summary.distribution, { 0: 0, 1: 81, 2: 109, "3+": 0 });
  assert.equal(plan.byBranch.find((r) => r.branchId === "b0").outsideFilled, 2);
  assert.equal(plan.byBranch.find((r) => r.branchId === "b5").outsideFilled, 1);
});

test("capacity-starved January: no branch gets a second while another has zero", () => {
  const branches = Array.from({ length: 10 }, (_, i) => branch(`b${i}`, S1.id, i % 3));
  const pracharaks = [prac("p1"), prac("p2"), prac("p3")]; // 3 per Sunday => 6 firsts
  const plan = generateSundayDutyPlan({ year: 2027, month: 1, branches, pracharaks, seed: 1 });

  assert.equal(plan.summary.plannedDistribution[2], 0);
  assert.equal(plan.summary.distribution[2], 0);
  assert.equal(plan.summary.plannedDistribution[1], 6);
  assert.equal(plan.summary.plannedDistribution[0], 4);
  // The four branches that cannot get a first outside are Unfilled (wom3).
  assert.equal(plan.summary.outsideUnfilled, 4);
});

