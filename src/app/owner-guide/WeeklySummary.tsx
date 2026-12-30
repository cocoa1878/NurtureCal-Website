"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import type { WeeklyActivity } from "@/lib/owner-week-types";
import { loadWeeklyDetails } from "./weekly-actions";
import styles from "./weekly.module.css";

const formatCount = new Intl.NumberFormat("en-US").format;
const formatSeconds = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format;
const formatPercentage = new Intl.NumberFormat("en-US", { style: "percent" }).format;
const smallNumbers = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

const platforms = [
  ["ios", "iPhone"],
  ["android", "Android"],
  ["unknown", "Other platform"],
] as const;

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={styles.stat}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <b>{typeof value === "number" ? formatCount(value) : value}</b>
    </div>
  );
}

const coverageNote = "Detailed results start with version 1.0.9.";

function ScannerDetails({
  activity,
  hasScans,
  incompleteCoverage,
}: {
  activity: WeeklyActivity;
  hasScans: boolean;
  incompleteCoverage: boolean;
}) {
  if (!hasScans) return <p>No photo scans recorded for these dates.</p>;

  const outcomes = activity.completed + activity.failed;

  if (!outcomes) {
    return (
      <>
        <Row label="Scan attempts" value={activity.attempts} />
        <Row label="Scan results saved" value={activity.saved} />
        <p className={styles.muted}>{coverageNote}</p>
      </>
    );
  }

  return (
    <>
      <Row label="Scan attempts" value={activity.attempts} />
      <Row label="Completed" value={activity.completed} />
      <div className={styles.bar} aria-hidden="true">
        <i style={{ width: `${(activity.completed / outcomes) * 100}%` }} />
      </div>
      <Row label="Failed attempts" value={activity.failed} />
      <Row label="Retries" value={activity.retries} />
      <Row
        label="Average scan time"
        value={activity.averageSeconds === null ? "—" : `${formatSeconds(activity.averageSeconds)} seconds`}
      />
      <Row label="Flagged for review" value={activity.flagged} />
      <Row label="Saved after an edit" value={activity.corrected} />
      <Row label="Closed without saving" value={activity.abandoned} />
      {incompleteCoverage && <p className={styles.muted}>{coverageNote}</p>}
      <p className={styles.muted}>A review flag asks someone to double-check a result. It doesn’t mean the estimate was wrong.</p>
    </>
  );
}

function VersionDetails({ versions }: { versions: WeeklyActivity["versions"] }) {
  if (!versions.length) return <p>No app versions recorded for these dates.</p>;

  return (
    <>
      {versions.map(({ platform, version, build, opens }) => {
        const label = platforms.find(([id]) => id === platform)?.[1];
        const release = version && version !== "unknown"
          ? [label, version, build && build !== "unknown" && `Build ${build}`].filter(Boolean).join(" · ")
          : "Version unavailable";

        return <Row key={`${platform}/${version}/${build}`} label={release} value={`${formatCount(opens)} opens`} />;
      })}
      {platforms.map(([platform, label]) => {
        const builds = versions.filter((version) => version.platform === platform);
        if (!builds.length) return null;

        const completed = builds.reduce((total, build) => total + build.completed, 0);
        const failed = builds.reduce((total, build) => total + build.failed, 0);
        const outcomes = completed + failed;

        return outcomes > 0 && (
          <Row
            key={platform}
            label={`${label} · scans completed`}
            value={`${formatCount(completed)} of ${formatCount(outcomes)}`}
          />
        );
      })}
      <p className={styles.muted}>App opens include repeat visits. One person can log several meals.</p>
    </>
  );
}

function ReportDetails({ activity, heading }: { activity: WeeklyActivity; heading: Ref<HTMLElement> }) {
  const { attempts, completed, failed, saved, versionedSaves, retries, flagged, corrected, abandoned } = activity;
  const hasScans = attempts + completed + failed + saved + retries + flagged + corrected + abandoned > 0;
  const incompleteCoverage = completed + failed !== attempts || (versionedSaves ?? saved) !== saved;
  const hasPlatformData = activity.iosSaves + activity.androidSaves > 0
    || activity.versions.some(({ platform }) => platform !== "unknown");

  return (
    <>
      <details open>
        <summary ref={heading}>How well did photo scanning work?</summary>
        <ScannerDetails activity={activity} hasScans={hasScans} incompleteCoverage={incompleteCoverage} />
      </details>
      <details>
        <summary>Did people finish signing up?</summary>
        <Row label="Started setup" value={activity.setupsStarted} />
        <Row label="Finished within one day" value={activity.setupsFinished} />
        <Row label="Reached the subscription screen" value={activity.paywallVisits} />
        <Row label="Purchases or trials within one day of a visit" value={activity.purchases} />
        <p className={styles.muted}>Each anonymous ID counts once per step, even across repeat visits. A return visit with a new ID can count again. For paid subscriptions, use your Members guide.</p>
      </details>
      <details>
        <summary>How often was the app used?</summary>
        <Row label="App opens" value={activity.opens} />
        <Row label="Meals logged" value={activity.meals} />
        <Row label="Reminders opened" value={activity.remindersOpened} />
        <Row label="Photo saves on iPhone" value={hasScans && hasPlatformData ? activity.iosSaves : "—"} />
        <Row label="Photo saves on Android" value={hasScans && hasPlatformData ? activity.androidSaves : "—"} />
      </details>
      <details>
        <summary>Which version are people using?</summary>
        <VersionDetails versions={activity.versions} />
      </details>
    </>
  );
}

type SummaryActivity = Pick<WeeklyActivity,
  "meals" | "previousMeals" | "saved" | "versionedSaves" | "attempts" | "completed" | "failed" | "setupsStarted" | "setupsFinished"
>;

type WeeklySummaryProps = {
  activity: SummaryActivity;
  hasScans: boolean;
  updated: string;
  updatedAt: string;
  children: ReactNode;
};

export default function WeeklySummary({ activity, hasScans, updated, updatedAt, children }: WeeklySummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState<WeeklyActivity | null>();
  const detailsInFlight = useRef(false);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const scannerHeading = useRef<HTMLElement>(null);

  useEffect(() => {
    if (expanded && details && document.activeElement === detailsButton.current) {
      scannerHeading.current?.focus();
    }
  }, [expanded, details]);

  async function requestDetails() {
    if (detailsInFlight.current) return;
    detailsInFlight.current = true;
    setDetails(undefined);

    try {
      setDetails(await loadWeeklyDetails(updated, updatedAt));
    } catch {
      setDetails(null);
    } finally {
      detailsInFlight.current = false;
    }
  }

  function toggleDetails() {
    setExpanded(!expanded);
    if (!expanded && !details) void requestDetails();
  }

  function retryDetails() {
    detailsButton.current?.focus();
    void requestDetails();
  }

  const { attempts, completed, failed, meals, previousMeals, saved } = activity;
  const mealChange = meals - previousMeals;
  const outcomes = completed + failed;
  const versionedSaves = activity.versionedSaves ?? saved;
  const incompleteCoverage = outcomes !== attempts || versionedSaves !== saved;
  const showSaveRate = !incompleteCoverage && completed > 0 && versionedSaves <= completed;
  const displayedSaves = showSaveRate ? formatPercentage(versionedSaves / completed) : formatCount(saved);
  const resultCount = outcomes > 0
    ? `${formatCount(completed)} ${incompleteCoverage ? "recorded results" : "results"}`
    : `${formatCount(attempts)} attempts`;
  const savesNote = showSaveRate ? `${formatCount(saved)} saves · ${resultCount}` : resultCount;
  const failedText = smallNumbers[failed] ?? formatCount(failed);
  const finishedText = outcomes === attempts
    ? `${formatCount(completed)} of ${formatCount(attempts)} attempts finished.`
    : `${formatCount(completed)} finished.`;
  const scannerSummary = outcomes > 0
    ? `${finishedText} ${failedText} failed.`
    : coverageNote;

  return (
    <>
      <p className={styles.lead}>
        {mealChange === 0 ? (
          <>The same number of meals were logged as last week.</>
        ) : (
          <>
            <b>{formatCount(Math.abs(mealChange))} {mealChange > 0 ? "more" : "fewer"} {Math.abs(mealChange) === 1 ? "meal" : "meals"}</b>
            {" "}{Math.abs(mealChange) === 1 ? "was" : "were"} logged than last week.
          </>
        )}
        {" "}
        {hasScans ? (
          <>
            <b>{formatCount(saved)} scan {saved === 1 ? "result" : "results"}</b> {saved === 1 ? "was" : "were"} saved.
          </>
        ) : "No photo scans were recorded."}
      </p>

      <section className={styles.book} aria-label="Weekly totals">
        <div className={styles.stats}>
          <Stat label="Meals logged" value={formatCount(meals)} note={`${formatCount(previousMeals)} last week`} />
          <Stat
            label="Finished setup"
            value={`${formatCount(activity.setupsFinished)} of ${formatCount(activity.setupsStarted)}`}
            note="Within one day"
          />
          <Stat
            label={showSaveRate ? "Saves per result" : "Scan results saved"}
            value={hasScans ? displayedSaves : "—"}
            note={hasScans ? savesNote : "No scans recorded"}
          />
        </div>
        <div className={styles.read}>
          <p>
            <b>{hasScans ? "How did the scanner do?" : "No scan results yet."}</b>
            <br />
            {hasScans ? scannerSummary : "This section fills in as people use the scanner."}
          </p>
          <button
            type="button"
            className={styles.primary}
            aria-controls="weekly-report"
            aria-expanded={expanded}
            ref={detailsButton}
            onClick={toggleDetails}
          >
            {expanded ? "Hide details" : "See details"} <span aria-hidden="true">{expanded ? "↑" : "↓"}</span>
          </button>
        </div>
      </section>

      {children}

      <section className={styles.report} id="weekly-report" aria-label="Weekly report details" hidden={!expanded}>
        {expanded && details && <ReportDetails activity={details} heading={scannerHeading} />}
        {expanded && details === undefined && <p role="status">Getting report details…</p>}
        {expanded && details === null && (
          <>
            <p role="alert">Report details are unavailable.</p>
            <button className={styles.primary} type="button" onClick={retryDetails}>Try again</button>
          </>
        )}
      </section>
    </>
  );
}
