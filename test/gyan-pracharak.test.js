// test/gyan-pracharak.test.js
// Run with:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isIsoDate,
  daysBetween,
  parseAge,
  sanitizeLanguages,
  sanitizeGyanPayload,
  availabilityState,
  formatLanguages,
  MIN_AGE,
  MAX_AGE,
  MAX_AVAILABILITY_DAYS,
} from "../lib/gyan-pracharak.js";

const valid = {
  gyanName: "Ramesh Kumar",
  age: 42,
  languages: ["hindi", "punjabi"],
  availableFrom: "2026-01-10",
  availableTo: "2026-02-10",
};

test("isIsoDate rejects impossible dates", () => {
  assert.equal(isIsoDate("2026-01-10"), true);
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(isIsoDate("2026-13-01"), false);
  assert.equal(isIsoDate("10-01-2026"), false);
  assert.equal(isIsoDate(""), false);
});

test("daysBetween is inclusive", () => {
  assert.equal(daysBetween("2026-01-10", "2026-01-10"), 1);
  assert.equal(daysBetween("2026-01-10", "2026-01-12"), 3);
  assert.equal(daysBetween("2026-01-10", "2025-01-10"), null);
});

test("parseAge bounds", () => {
  assert.equal(parseAge(42), 42);
  assert.equal(parseAge(MIN_AGE - 1), null);
  assert.equal(parseAge(MAX_AGE + 1), null);
  assert.equal(parseAge("x"), null);
});

test("sanitizeLanguages keeps known values, de-dupes, drops junk", () => {
  assert.deepEqual(sanitizeLanguages(["Hindi", "hindi", "klingon", "punjabi"]), ["hindi", "punjabi"]);
  assert.deepEqual(sanitizeLanguages("hindi"), []);
});

test("sanitizeGyanPayload accepts a valid payload and counts days", () => {
  const { value, errors } = sanitizeGyanPayload(valid);
  assert.equal(errors, undefined);
  assert.equal(value.availableDays, 32);
  assert.deepEqual(value.languages, ["hindi", "punjabi"]);
});

test("sanitizeGyanPayload rejects bad age, language, dates and window", () => {
  assert.ok(sanitizeGyanPayload({ ...valid, age: 4 }).errors.length);
  assert.ok(sanitizeGyanPayload({ ...valid, languages: [] }).errors.length);
  assert.ok(sanitizeGyanPayload({ ...valid, availableFrom: "2026-02-01", availableTo: "2026-01-01" }).errors.length);
  assert.ok(sanitizeGyanPayload({ ...valid, availableTo: "not-a-date" }).errors.length);
  const longWindow = sanitizeGyanPayload({ ...valid, availableTo: "2028-01-01" });
  assert.ok(longWindow.errors.some((e) => e.includes(String(MAX_AVAILABILITY_DAYS))));
});

test("availabilityState classifies the window", () => {
  assert.equal(availabilityState("2026-02-01", "2026-03-01", "2026-01-15"), "upcoming");
  assert.equal(availabilityState("2026-02-01", "2026-03-01", "2026-02-10"), "active");
  assert.equal(availabilityState("2026-02-01", "2026-03-01", "2026-04-01"), "ended");
});

test("formatLanguages renders labels", () => {
  assert.equal(formatLanguages(["hindi", "english"]), "Hindi, English");
  assert.equal(formatLanguages([]), "");
});
