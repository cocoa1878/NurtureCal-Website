import assert from "node:assert/strict";
import test from "node:test";
import { parseActivity, parseMembership, weekDates } from "./weekly-data.ts";

const totals = [[35, 23, 12, 8, 4, 6, 3, 25_750, 5, 2, 1, 2, 20, 4, 4, 2, 5]];
const funnels = [[7, 5, 4, 1]];
const versions = [
  ["ios", "1.2.3", "45", 14, 5, 3],
  ["android", "1.2.3", "46", 6, 3, 1],
];

test("uses the last seven completed Chicago dates across daylight saving changes", () => {
  const cases = [
    ["2026-03-09T04:59:59Z", "2026-03-01", "2026-03-07", "2026-03-08", "2026-02-22"],
    ["2026-03-09T05:00:00Z", "2026-03-02", "2026-03-08", "2026-03-09", "2026-02-23"],
    ["2026-11-02T05:59:59Z", "2026-10-25", "2026-10-31", "2026-11-01", "2026-10-18"],
    ["2026-11-02T06:00:00Z", "2026-10-26", "2026-11-01", "2026-11-02", "2026-10-19"],
    ["2027-01-01T06:00:00Z", "2026-12-25", "2026-12-31", "2027-01-01", "2026-12-18"],
  ];

  for (const [instant, start, end, updated, previousStart] of cases) {
    assert.deepEqual(weekDates(new Date(instant)), { start, end, updated, previousStart }, instant);
  }
});

test("keeps recorded zero members and exposes only reporting fields", () => {
  const empty = { asOf: "2028-02-29", active: 0, renewing: 0, ending: 0 };
  assert.deepEqual(parseMembership(JSON.stringify(empty)), empty);

  const snapshot = { asOf: "2026-12-28", active: 8, renewing: 7, ending: 1 };
  assert.deepEqual(parseMembership(JSON.stringify({ ...snapshot, extra: "discard me" })), snapshot);
});

test("treats missing or invalid membership as unavailable", () => {
  const snapshot = { asOf: "2026-12-28", active: 8, renewing: 7, ending: 1 };
  const invalid = [
    undefined,
    "",
    "{",
    "null",
    "[]",
    JSON.stringify({ asOf: snapshot.asOf, active: 8, renewing: 7 }),
    JSON.stringify({ ...snapshot, asOf: "2026-02-29" }),
    JSON.stringify({ ...snapshot, active: 9 }),
    JSON.stringify({ ...snapshot, renewing: 9, ending: -1 }),
    JSON.stringify({ ...snapshot, renewing: 7.5, ending: 0.5 }),
    JSON.stringify({ ...snapshot, active: "8" }),
  ];

  for (const input of invalid) {
    assert.equal(parseMembership(input), null, String(input));
  }
});

test("maps aggregate and version rows to the weekly reporting fields", () => {
  assert.deepEqual(parseActivity(totals, funnels, versions), {
    meals: 35,
    previousMeals: 23,
    setupsStarted: 7,
    setupsFinished: 5,
    paywallVisits: 4,
    purchases: 1,
    attempts: 12,
    completed: 8,
    failed: 4,
    saved: 6,
    retries: 3,
    averageSeconds: 5.2,
    flagged: 2,
    corrected: 1,
    abandoned: 2,
    opens: 20,
    remindersOpened: 4,
    iosSaves: 4,
    androidSaves: 2,
    versionedSaves: 5,
    versions: [
      { platform: "ios", version: "1.2.3", build: "45", opens: 14, completed: 5, failed: 3 },
      { platform: "android", version: "1.2.3", build: "46", opens: 6, completed: 3, failed: 1 },
    ],
  });
});

test("keeps recorded zero activity and leaves unsampled duration unavailable", () => {
  const activity = parseActivity([Array(17).fill(0)], [[0, 0, 0, 0]], []);
  const { averageSeconds, versions: reportedVersions, ...counts } = activity;

  assert.ok(Object.values(counts).every((value) => value === 0));
  assert.equal(averageSeconds, null);
  assert.deepEqual(reportedVersions, []);
});

test("rejects missing, malformed, or non-numeric PostHog rows", () => {
  const badTotals = [
    [],
    [[]],
    [totals[0].slice(0, -1)],
    [[...totals[0], "extra"]],
    [[-1, ...totals[0].slice(1)]],
    [["35", ...totals[0].slice(1)]],
  ];

  for (const input of badTotals) {
    assert.throws(() => parseActivity(input, funnels, versions));
  }
  assert.throws(() => parseActivity(totals, undefined, versions));
  assert.throws(() => parseActivity(totals, [], versions));
  assert.throws(() => parseActivity(totals, funnels, null));
  assert.throws(() => parseActivity(totals, funnels, [[...versions[0], "extra"]]));
});

test("rejects version labels outside the reporting format", () => {
  assert.throws(() => parseActivity(totals, funnels, [["ios", "unexpected text", "45", 14, 5, 3]]));
  assert.throws(() => parseActivity(totals, funnels, [["ios", "1.2.3", "unexpected text", 14, 5, 3]]));
});

test("rejects subset counts above their corresponding weekly totals", () => {
  const [flaggedMoreThanCompleted] = structuredClone(totals);
  flaggedMoreThanCompleted[9] = 9;
  const [morePlatformSavesThanSaves] = structuredClone(totals);
  morePlatformSavesThanSaves[14] = 5;
  const [moreVersionedSavesThanSaves] = structuredClone(totals);
  moreVersionedSavesThanSaves[16] = 7;

  assert.throws(() => parseActivity([flaggedMoreThanCompleted], funnels, versions));
  assert.throws(() => parseActivity([morePlatformSavesThanSaves], funnels, versions));
  assert.throws(() => parseActivity([moreVersionedSavesThanSaves], funnels, versions));
  assert.throws(() => parseActivity(totals, [[7, 8, 4, 1]], versions));
  assert.throws(() => parseActivity(totals, [[7, 5, 4, 5]], versions));
});
