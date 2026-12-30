import type { MembershipSnapshot, OwnerReportRow, OwnerWeek, ScanVersion, WeeklyActivity } from "./owner-week-types";

const chicago = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
});

export function weekDates(now: Date) {
  return reportDates(chicago.format(now));
}

function reportDates(updated: string) {
  // Subtract calendar days from the Chicago date, including across DST changes.
  const ago = (days: number) => new Date(Date.parse(updated) - days * 86400000).toISOString().slice(0, 10);
  return { start: ago(7), end: ago(1), updated, previousStart: ago(14) };
}

function count(n: unknown): number {
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw new Error("Invalid aggregate");
  return n;
}

function isCalendarDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function parseMembership(payload: unknown): MembershipSnapshot | null {
  if (!isRecord(payload)) return null;
  try {
    const { asOf } = payload;
    const active = count(payload.active);
    const renewing = count(payload.renewing);
    const ending = count(payload.ending);
    const billingIssue = count(payload.billingIssue);
    if (!isCalendarDate(asOf) || renewing + ending + billingIssue !== active) return null;
    return { asOf, active, renewing, ending, billingIssue };
  } catch {
    return null;
  }
}

function singleRow(input: unknown, length: number): number[] {
  if (!Array.isArray(input) || input.length !== 1 || !Array.isArray(input[0]) ||
      input[0].length !== length) throw new Error("Missing report row");
  return input[0].map(count);
}

function parseVersion(input: unknown): ScanVersion {
  if (!Array.isArray(input) || input.length !== 6) throw new Error("Invalid version row");
  const [platform, version, build, opens, completed, failed] = input;
  if (!["ios", "android", "unknown"].includes(platform) ||
      typeof version !== "string" || !/^(unknown|\d{1,4}(\.\d{1,4}){1,3})$/.test(version) ||
      typeof build !== "string" || !/^(unknown|\d{1,10})$/.test(build)) {
    throw new Error("Unexpected version label");
  }
  return { platform, version, build, opens: count(opens), completed: count(completed), failed: count(failed) };
}

export function parseVersions(versions: unknown): ScanVersion[] {
  if (!Array.isArray(versions) || versions.length > 100) throw new Error("Invalid breakdown");
  return versions.map(parseVersion);
}

export function parseActivity(totals: unknown, funnels: unknown, versions: unknown): WeeklyActivity {
  const [meals, previousMeals, attempts, completed, failed, saved, retries, durationSumMs,
    durationCount, flagged, corrected, abandoned, opens, remindersOpened, iosSaves, androidSaves, versionedSaves] = singleRow(totals, 17);
  const [setupsStarted, setupsFinished, paywallVisits, purchases] = singleRow(funnels, 4);
  if (setupsFinished > setupsStarted ||
      purchases > paywallVisits || flagged > completed || durationCount > completed + failed ||
      durationSumMs > durationCount * 300000 || iosSaves + androidSaves > saved || saved > meals || versionedSaves > saved) {
    throw new Error("Inconsistent aggregates");
  }
  return {
    meals, previousMeals, attempts, completed, failed, saved, versionedSaves, retries, flagged, corrected,
    abandoned, opens, remindersOpened, iosSaves, androidSaves, setupsStarted, setupsFinished,
    paywallVisits, purchases, versions: parseVersions(versions),
    averageSeconds: durationCount ? Math.round(durationSumMs / durationCount / 100) / 10 : null,
  };
}

export function readOwnerWeek(rows: OwnerReportRow[], now: Date): OwnerWeek {
  const current = weekDates(now);
  const report = rows.find(({ source }) => source === "activity");
  const snapshot = rows.find(({ source }) => source === "membership");
  const membership = parseMembership(snapshot?.payload);
  const week: OwnerWeek = {
    ...current,
    today: current.updated,
    activity: null,
    activityUpdatedAt: null,
    activityDelayed: false,
    membership: membership && membership.asOf === snapshot?.as_of && membership.asOf <= current.updated
      ? membership
      : null,
  };

  if (!report || !isCalendarDate(report.as_of) || report.as_of > week.today ||
      !isRecord(report.payload) || !Number.isFinite(Date.parse(report.updated_at))) return week;

  try {
    const { totals, funnels, versions } = report.payload;
    // The refresh and retry run at 12:00 and 12:15 UTC. Allow five minutes for the retry to finish.
    const updateDeadline = Date.parse(`${week.today}T12:20:00Z`);
    return {
      ...week,
      ...reportDates(report.as_of),
      activity: parseActivity(totals, funnels, versions),
      activityUpdatedAt: new Date(report.updated_at).toISOString(),
      activityDelayed: report.as_of < current.end ||
        (report.as_of === current.end && now.getTime() >= updateDeadline),
    };
  } catch {
    return week;
  }
}

// Only internally computed calendar dates enter these fixed, aggregate-only queries.
export function weeklyQueries(now: Date) {
  const { start, updated, previousStart } = weekDates(now);
  const midnight = (day: string) => "toDateTime('" + day + " 00:00:00', 'America/Chicago')";
  const week = 'timestamp >= ' + midnight(start) + ' AND timestamp < ' + midnight(updated);
  const current = 'timestamp >= ' + midnight(start);
  const logged = "event IN ('manual_food_logged', 'ai_photo_logged')";
  const timed = "event IN ('ai_photo_analysis_succeeded', 'ai_photo_analysis_failed') AND properties.duration_ms IS NOT NULL";
  const total = (where: string) => 'countIf(' + current + ' AND ' + where + ')';
  const counts = [
    total(logged),
    'countIf(timestamp < ' + midnight(start) + ' AND ' + logged + ')',
    ...['requested','succeeded','failed'].map(suffix => total("event = 'ai_photo_analysis_" + suffix + "'")),
    total("event = 'ai_photo_logged'"),
    total("event = 'ai_photo_analysis_retried'"),
    'ifNull(sumIf(toInt64OrZero(toString(properties.duration_ms)), ' + current + ' AND ' + timed + '), 0)',
    total(timed),
    total("event = 'ai_photo_analysis_succeeded' AND toString(properties.needs_review) IN ('true','1')"),
    total("event = 'ai_photo_corrected'"),
    total("event = 'ai_photo_abandoned'"),
    total("event = 'Application Opened'"),
    total("event = 'notification_opened'"),
    total("event = 'ai_photo_logged' AND properties.platform = 'ios'"),
    total("event = 'ai_photo_logged' AND properties.platform = 'android'"),
    total("event = 'ai_photo_logged' AND properties.app_version IS NOT NULL"),
  ];
  const totals = 'SELECT ' + counts.join(',\n') + ' FROM events WHERE timestamp >= ' +
    midnight(previousStart) + ' AND timestamp < ' + midnight(updated);
  const funnels = `SELECT countIf(setup >= 1), countIf(setup >= 2), countIf(pay >= 1), countIf(pay >= 2)
    FROM (SELECT
      windowFunnel(86400)(toDateTime(timestamp), event = 'onboarding_started', event = 'onboarding_completed') AS setup,
      windowFunnel(86400)(toDateTime(timestamp), event = '$screen' AND properties.$screen_name = 'Paywall', event = 'subscription_purchased') AS pay
      FROM events WHERE event IN ('onboarding_started', 'onboarding_completed', '$screen', 'subscription_purchased')
      AND ${week} GROUP BY distinct_id)`;
  const versions = `SELECT
    if(properties.platform IN ('ios','android'), toString(properties.platform), 'unknown') AS os_name,
    ifNull(toString(properties.app_version), 'unknown') AS release_version,
    ifNull(toString(properties.app_build), 'unknown') AS build_number,
    countIf(event = 'Application Opened') AS launches,
    countIf(event = 'ai_photo_analysis_succeeded'),
    countIf(event = 'ai_photo_analysis_failed')
    FROM events WHERE event IN ('Application Opened','ai_photo_analysis_succeeded','ai_photo_analysis_failed')
    AND ${week} GROUP BY os_name, release_version, build_number
    ORDER BY launches DESC, os_name, release_version, build_number LIMIT 101`;
  return [totals, funnels, versions];
}
