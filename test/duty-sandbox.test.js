// test/duty-sandbox.test.js
// Run with: node --test test/duty-sandbox.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultSandbox,
  createDemoSandbox,
  generateSandboxMonth,
  sandboxQuality,
  sandboxUnavailable,
} from "../lib/duty-sandbox.js";

test("demo sandbox has 4 branches, 10 satsangs and 5 pracharaks", () => {
  const sb = createDemoSandbox();
  assert.equal(sb.branches.length, 4);
  assert.equal(sb.satsangs.length, 10);
  assert.equal(sb.pracharaks.length, 5);
  assert.equal(sb.satsangs.filter((s) => s.category === "general" && s.dayOfWeek === 0).length, 4);
});

test("default sandbox generates January 2027 duties and shows local names", () => {
  const sb = createDefaultSandbox();
  const plan = generateSandboxMonth(sb, { year: 2027, month: 1, seed: 20270101 });
  assert.equal(plan.summary.total, 14);
  assert.equal(plan.summary.discourse, 2);
  assert.equal(plan.summary.local, 8);
  assert.equal(plan.summary.outside, 4);
  assert.equal(plan.summary.unfilled, 0);

  const localNames = plan.assignments.filter((a) => a.kind === "local").map((a) => a.pracharakName);
  assert.ok(localNames.includes("Ramesh Ji"), "branch-local name must appear on local slots");
  assert.ok(localNames.includes("Local Pracharak"), "fallback local label must still work");
  assert.equal(plan.summary.byBranch.find((b) => b.branchId === "br-1").outsideFilled, 2);
});

test("local pracharak name comes from the satsang/branch master", () => {
  const sb = createDefaultSandbox();
  const plan = generateSandboxMonth(sb, { year: 2027, month: 1, seed: 20270101 });
  const evening = plan.assignments.filter(
    (a) => a.satsangId === "sat-3" && a.kind === "local",
  );
  assert.ok(evening.length > 0);
  assert.ok(evening.every((a) => a.pracharakName === "Ramesh Ji"));
});

test("demo sandbox generates a complete January 2027 list", () => {
  const sb = createDemoSandbox();
  const plan = generateSandboxMonth(sb, { year: 2027, month: 1, seed: 20270101 });
  assert.equal(plan.summary.total, 46);
  assert.equal(plan.summary.unfilled, 0);
  assert.equal(plan.summary.outsideFilled, plan.summary.outside);
  const names = new Set(plan.assignments.filter((a) => a.kind === "local").map((a) => a.pracharakName));
  assert.ok(names.has("Ramesh Ji"));
  assert.ok(names.has("Suresh Ji"));
  assert.ok(names.has("Mahesh Ji"));
});

test("month generation grows with the master data", () => {
  const sb = createDefaultSandbox();
  const before = generateSandboxMonth(sb, { year: 2027, month: 1, seed: 1 });
  const grown = {
    ...sb,
    pracharaks: [...sb.pracharaks, { ...sb.pracharaks[0], id: "pr-extra", name: "Extra Ji" }],
    satsangs: [...sb.satsangs, { id: "sat-extra", branchId: "br-2", name: "Extra Satsang", category: "regular", dayOfWeek: 5, time: "19:00", language: "punjabi", rating: 2, localPracharakName: "" }],
  };
  const after = generateSandboxMonth(grown, { year: 2027, month: 1, seed: 1 });
  assert.ok(after.summary.total > before.summary.total);
  assert.equal(after.summary.branches, before.summary.branches);
});

test("data quality reports missing local names and unavailable dates", () => {
  const sb = createDefaultSandbox();
  const quality = sandboxQuality(sb);
  assert.equal(quality.summary.errors, 0);
  assert.ok(quality.issues.some((i) => /local pracharak/i.test(i.message)));

  const demo = createDemoSandbox();
  assert.equal(sandboxUnavailable(demo).length, 1);
  assert.equal(sandboxUnavailable(demo)[0].name, "Dinesh Ji");
});
