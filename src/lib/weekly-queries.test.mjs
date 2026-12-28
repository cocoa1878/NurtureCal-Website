import assert from "node:assert/strict";
import test from "node:test";
import { weeklyQueries, parseActivity } from "./weekly-data.ts";

test("the report compares complete Chicago weeks and ends before today", () => {
  const [totals, funnels, versions] = weeklyQueries(new Date("2026-03-09T05:15:00Z"));
  for (const sql of [totals, funnels, versions]) {
    assert.match(sql, /timestamp >= toDateTime\('2026-03-02 00:00:00', 'America\/Chicago'\)/);
    assert.match(sql, /timestamp < toDateTime\('2026-03-09 00:00:00', 'America\/Chicago'\)/);
    assert.doesNotMatch(sql, /SELECT\s+(?:\*|distinct_id|person_id)/i);
  }
  assert.match(totals, /timestamp >= toDateTime\('2026-02-23/);
  assert.match(funnels, /GROUP BY distinct_id/);
  assert.equal(funnels.match(/windowFunnel\(86400\)/g)?.length, 2);
  assert.match(funnels, /properties\.\$screen_name = 'Paywall'/);
});

test("old versions can submit and save photos without sending detailed outcomes", () => {
  const week = parseActivity(
    [[15, 20, 10, 0, 0, 8, 0, 0, 0, 0, 0, 0, 30, 3, 0, 0, 0]],
    [[4, 3, 2, 1]], [["unknown", "unknown", "unknown", 30, 0, 0]],
  );
  assert.equal(week.saved, 8);
  assert.equal(week.versionedSaves, 0);
  assert.equal(week.averageSeconds, null);
  assert.equal(week.versions[0].platform, "unknown");
});
