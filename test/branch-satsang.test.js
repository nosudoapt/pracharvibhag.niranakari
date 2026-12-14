// test/branch-satsang.test.js
// Run with:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeSatsang,
  sanitizeSatsangs,
  summarizeSatsangs,
  toMinutes,
  clampDay,
  branchKey,
  formatDayList,
  MAX_SATSANGS_PER_DAY,
} from "../lib/branch-satsang.js";

const valid = {
  day: 1,
  category: "bal",
  startTime: "09:30",
  endTime: "11:00",
  session: "morning",
  language: "hindi",
};

test("toMinutes / clampDay parse correctly", () => {
  assert.equal(toMinutes("09:30"), 570);
  assert.equal(toMinutes("23:59"), 1439);
  assert.equal(toMinutes("24:00"), null);
  assert.equal(toMinutes("9:30"), null, "must be zero-padded HH:MM");
  assert.equal(clampDay(1), 1);
  assert.equal(clampDay(6), 6);
  assert.equal(clampDay(7), null);
  assert.equal(clampDay("x"), null);
});

test("sanitizeSatsang accepts a valid entry and derives duration", () => {
  const { value, error } = sanitizeSatsang(valid);
  assert.equal(error, undefined);
  assert.equal(value.day, 1);
  assert.equal(value.dayName, "Monday");
  assert.equal(value.durationMin, 90);
});

test("sanitizeSatsang computes end time from duration when end is missing", () => {
  const { value } = sanitizeSatsang({ ...valid, endTime: "", durationMin: 60 });
  assert.equal(value.durationMin, 60);
  assert.equal(value.endTime, null);
});

test("sanitizeSatsang rejects end before start and missing enums", () => {
  assert.ok(sanitizeSatsang({ ...valid, endTime: "08:00" }).error);
  assert.ok(sanitizeSatsang({ ...valid, category: "party" }).error);
  assert.ok(sanitizeSatsang({ ...valid, session: "" }).error);
  assert.ok(sanitizeSatsang({ ...valid, language: "klingon" }).error);
  assert.ok(sanitizeSatsang({ ...valid, startTime: "9am" }).error);
});

test("sanitizeSatsangs caps satsangs per day", () => {
  const many = Array.from({ length: MAX_SATSANGS_PER_DAY + 1 }, (_, i) => ({
    ...valid,
    startTime: `${String(8 + i).padStart(2, "0")}:00`,
    endTime: `${String(9 + i).padStart(2, "0")}:00`,
  }));
  const { satsangs, errors } = sanitizeSatsangs(many);
  assert.equal(satsangs.length, MAX_SATSANGS_PER_DAY);
  assert.ok(errors.some((e) => e.includes("max")));
});

test("sanitizeSatsangs requires at least one entry and sorts by day/time", () => {
  assert.ok(sanitizeSatsangs([]).errors.length > 0);
  const { satsangs } = sanitizeSatsangs([
    { ...valid, day: 3 },
    { ...valid, day: 1, startTime: "18:00", endTime: "19:00" },
    { ...valid, day: 1, startTime: "07:00", endTime: "08:00" },
  ]);
  assert.deepEqual(satsangs.map((s) => s.day), [1, 1, 3]);
  assert.equal(satsangs[0].startTime, "07:00");
});

test("summarizeSatsangs counts days, categories, sessions and languages", () => {
  const { satsangs } = sanitizeSatsangs([
    valid,
    { ...valid, day: 0, category: "mahila", language: "punjabi", session: "evening" },
  ]);
  const summary = summarizeSatsangs(satsangs);
  assert.equal(summary.total, 2);
  assert.deepEqual(summary.days, [0, 1]);
  assert.equal(summary.byCategory.bal, 1);
  assert.equal(summary.byCategory.mahila, 1);
  assert.equal(summary.byLanguage.punjabi, 1);
  assert.equal(summary.bySession.evening, 1);
});

test("branchKey ignores case, spaces and punctuation", () => {
  assert.equal(branchKey("12", "Ashok Vihar"), branchKey("12", " ashok-vihar "));
  assert.notEqual(branchKey("12", "Ashok Vihar"), branchKey("13", "Ashok Vihar"));
});

test("formatDayList renders Monday-first", () => {
  assert.equal(formatDayList([0, 1, 3]), "Monday, Wednesday, Sunday");
});
