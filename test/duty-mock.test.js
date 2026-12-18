// test/duty-mock.test.js
// Run with: node --test test/duty-mock.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMockDataset } from "../scripts/mock/mock-build.mjs";

const sectors = [
  { id: "s1", name: "Alpha" },
  { id: "s2", name: "Beta" },
  { id: "s3", name: "Gamma" },
];
const pracharaks = Array.from({ length: 12 }, (_, i) => ({
  id: `p${i + 1}`,
  name: `Real Pracharak ${i + 1}`,
  sectorId: sectors[i % sectors.length].id,
  rating: (i % 3) + 1,
  isActive: true,
}));

test("mock dataset: 190 branches, all prefixed MOCK, spread across sectors", () => {
  const data = buildMockDataset({ sectors, pracharaks, seed: 7, branchCount: 190 });
  assert.equal(data.branches.length, 190);
  assert.equal(new Set(data.branches.map((b) => b.id)).size, 190);
  assert.ok(data.branches.every((b) => b.name.startsWith("MOCK ")));
  assert.ok(data.branches.every((b) => b.category === "general"));
  assert.ok(data.branches.every((b) => b.dayOfWeek === 0));
  assert.ok(data.branches.every((b) => b.requiredCount === 1));

  const perSector = new Map();
  for (const b of data.branches) perSector.set(b.sectorId, (perSector.get(b.sectorId) || 0) + 1);
  assert.equal(perSector.size, sectors.length);
  for (const s of sectors) assert.ok(perSector.get(s.id) >= 63, `${s.name} too few branches`);
  assert.equal([...perSector.values()].reduce((a, n) => a + n, 0), 190);
});

test("mock dataset: varied limits, languages, unavailable dates and outside history", () => {
  const data = buildMockDataset({ sectors, pracharaks, seed: 7, branchCount: 190 });

  const histories = new Set(data.branches.map((b) => b.outsideCountLast3Months));
  assert.ok(histories.size > 1, "outside history should vary");
  for (const b of data.branches) {
    assert.ok(b.outsideCountLast3Months >= 0 && b.outsideCountLast3Months <= 5);
    assert.ok(b.language === null || ["hindi", "punjabi", "english"].includes(b.language));
  }

  assert.equal(data.pracharaks.length, pracharaks.length);
  assert.ok(new Set(data.pracharaks.map((p) => p.maxPerWeek)).size > 1);
  assert.ok(new Set(data.pracharaks.map((p) => p.maxPerMonth)).size > 1);
  assert.ok(data.pracharaks.some((p) => p.unavailable.length > 0));
  for (const p of data.pracharaks) {
    assert.ok(Array.isArray(p.languages) && p.languages.length > 0);
    assert.ok(p.maxPerWeek >= 0 && p.maxPerWeek <= 2);
    assert.ok(p.maxPerMonth >= 3 && p.maxPerMonth <= 6);
    assert.ok(p.recentOutsideCount >= 0 && p.recentOutsideCount <= 8);
  }
  // The real records' identity is preserved.
  assert.deepEqual(data.pracharaks.map((p) => p.id), pracharaks.map((p) => p.id));
});

test("mock dataset is deterministic for a fixed seed", () => {
  const a = buildMockDataset({ sectors, pracharaks, seed: 12345, branchCount: 190 });
  const b = buildMockDataset({ sectors, pracharaks, seed: 12345, branchCount: 190 });
  assert.deepEqual(a, b);
});

test("mock dataset requires sectors and pracharaks", () => {
  assert.throws(() => buildMockDataset({ sectors: [], pracharaks, seed: 1 }), /sector/);
  assert.throws(() => buildMockDataset({ sectors, pracharaks: [], seed: 1 }), /pracharak/);
});
