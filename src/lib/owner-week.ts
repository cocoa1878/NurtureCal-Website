import "server-only";
import { isOwnerAuthenticated } from "@/app/owner-guide/auth";
import { parseActivity, parseVersions, parseMembership, weekDates, weeklyQueries } from "./weekly-data";
import type { OwnerWeek, WeeklyActivity, ScanVersion } from "./owner-week-types";

const reportUrl = "https://us.posthog.com/api/projects/453060/query/";
const freshnessMs = 15 * 60 * 1000;

// This website has one owner guide. Keep only its anonymous totals in server memory.
// Recheck the owner session for every render, including when a report is cached.
let cache: { date: string; expires: number; report: Promise<WeeklyActivity>; versions?: Promise<ScanVersion[]> } | undefined;

async function queryReport(query: string, key: string): Promise<unknown> {
  const response = await fetch(reportUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw new Error("Weekly report unavailable");
  const payload = await response.json();
  return payload.results;
}

async function readActivity(now: Date, key: string): Promise<WeeklyActivity> {
  const [events, steps] = weeklyQueries(now);
  const [totals, funnels] = await Promise.all([queryReport(events, key), queryReport(steps, key)]);
  return parseActivity(totals, funnels, []);
}

export async function getOwnerWeek(): Promise<OwnerWeek> {
  if (!(await isOwnerAuthenticated())) throw new Error("Owner sign-in required");
  const now = new Date();
  const { start, end, updated } = weekDates(now);
  const membership = parseMembership(process.env.OWNER_MEMBERSHIP_SNAPSHOT);
  const week = { start, end, updated, membership: membership && membership.asOf <= updated ? membership : null };
  const key = process.env.OWNER_POSTHOG_QUERY_KEY?.trim();
  if (!key) return { ...week, activity: null };

  if (!cache || cache.date !== updated || cache.expires <= now.getTime()) {
    cache = { date: updated, expires: now.getTime() + freshnessMs, report: readActivity(now, key) };
  }
  const current = cache;
  try {
    return { ...week, activity: await current.report };
  } catch {
    // Do not retain errors, log provider responses or show fabricated zeros on failure.
    if (current === cache) cache = undefined;
    return { ...week, activity: null };
  }
}

// Fetch the version breakdown only when the signed-in owner expands the report.
export async function getWeeklyDetails(displayDate: string): Promise<WeeklyActivity | null> {
  const now = new Date();
  if (displayDate !== weekDates(now).updated) return null;
  const week = await getOwnerWeek();
  const current = cache;
  const key = process.env.OWNER_POSTHOG_QUERY_KEY?.trim();
  if (!key || !week.activity || !current || current.date !== displayDate) return null;
  try {
    current.versions ??= queryReport(weeklyQueries(now)[2], key).then(parseVersions);
    return { ...week.activity, versions: await current.versions };
  } catch {
    current.versions = undefined;
    return null;
  }
}
