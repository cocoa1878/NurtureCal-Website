import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { getOwnerWeek } from "@/lib/owner-week";
import type { MembershipSnapshot, OwnerWeek } from "@/lib/owner-week-types";
import { weekDates } from "@/lib/weekly-data";
import GuideShell from "./GuideShell";
import LoginView from "./LoginView";
import WeeklySummary from "./WeeklySummary";
import { isOwnerAuthenticated } from "./auth";
import styles from "./owner-guide.module.css";
import weekly from "./weekly.module.css";

export const metadata: Metadata = {
  title: "NurtureCal Owner Guide",
  description: "Private owner guide to NurtureCal downloads, members, and Apple Ads.",
  robots: { index: false, follow: false },
};

type OwnerGuidePageProps = {
  searchParams: Promise<{ error?: string }>;
};

const shortcuts = [
  {
    href: "/owner-guide/downloads",
    icon: "↓",
    title: "How many downloaded?",
    copy: "See new Apple and Android downloads.",
    tone: "teal",
  },
  {
    href: "/owner-guide/members",
    icon: "♥",
    title: "How many are paying?",
    copy: "See trials, members, and subscription revenue.",
    tone: "orange",
  },
  {
    href: "/owner-guide/apple-ads",
    icon: "↗",
    title: "How are my ads doing?",
    copy: "See spend, installs, and cost per install.",
    tone: "gold",
  },
  {
    href: "/owner-guide/billing",
    icon: "$",
    title: "What invoices are due?",
    copy: "See payment history and open secure invoices.",
    tone: "teal",
  },
] as const;

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const shortDateWithYear = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const longDateWithYear = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatCount = new Intl.NumberFormat("en-US").format;

function formatWeek(start: string, end: string, today: string) {
  const year = today.slice(0, 4);
  const dateFormat = start.startsWith(year) && end.startsWith(year) ? longDate : longDateWithYear;

  return dateFormat.formatRange(new Date(start), new Date(end)).replace(/\s*–\s*/g, "–");
}

type WeekHeadingProps = {
  children: ReactNode;
  dates: Pick<OwnerWeek, "start" | "end" | "updated">;
  showUpdated?: boolean;
  today?: string;
};

function WeekHeading({ children, dates, showUpdated, today = dates.updated }: WeekHeadingProps) {
  const updateFormat = dates.updated.slice(0, 4) === today.slice(0, 4) ? shortDate : shortDateWithYear;
  return (
    <>
      <header className={styles.topbar}>
        <span>
          {formatWeek(dates.start, dates.end, today)}
          {showUpdated && (
            <>
              {"  ·  "}Updated{" "}
              <time dateTime={dates.updated}>{updateFormat.format(new Date(dates.updated))}</time>
            </>
          )}
        </span>
        <span className={styles.avatar} aria-label="Account owner">N</span>
      </header>
      <section className={styles.homeHero} aria-labelledby="weekly-heading">
        <p className={styles.eyebrow}>Your NurtureCal owner guide</p>
        <h1 id="weekly-heading">Your week at a glance</h1>
        {children}
      </section>
    </>
  );
}

function ReportStatus({ loading = false, showsEarlierReport = false }: { loading?: boolean; showsEarlierReport?: boolean }) {
  return (
    <section className={weekly.note} role="status">
      {loading ? (
        <>
          <b>Getting this week’s numbers…</b>
          <p>You can use the shortcuts below while you wait.</p>
        </>
      ) : (
        <>
          <b>This week’s report is delayed.</b>
          <p>{showsEarlierReport
            ? "Showing the last available activity for the dates above."
            : "The last update didn’t finish. Your guide and invoices are still available."}</p>
          <a className={weekly.primary} href="/owner-guide">Try again</a>
        </>
      )}
    </section>
  );
}

function Membership({ snapshot, today }: { snapshot: MembershipSnapshot; today: string }) {
  const { active, renewing, ending, asOf, billingIssue } = snapshot;
  const dateFormat = asOf.slice(0, 4) === today.slice(0, 4) ? shortDate : shortDateWithYear;

  return (
    <section className={weekly.members} aria-label="Membership snapshot">
      <b><i aria-hidden="true">♥</i> {formatCount(active)} active {active === 1 ? "subscription" : "subscriptions"}</b>
      <span>
        {formatCount(renewing)} set to renew · {formatCount(ending)} ending
        {billingIssue ? ` · ${formatCount(billingIssue)} with billing ${billingIssue === 1 ? "issue" : "issues"}` : ""}
      </span>
      <small>
        {asOf === today ? "Membership snapshot" : "Last available membership snapshot"}
        {" · "}<time dateTime={asOf}>{dateFormat.format(new Date(asOf))}</time>
      </small>
    </section>
  );
}

async function WeeklyReport() {
  const week = await getOwnerWeek().catch(() => null);
  if (!week) return <GuideWithoutReport />;

  const membership = week.membership && <Membership snapshot={week.membership} today={week.today} />;
  const { activity, activityUpdatedAt } = week;

  return (
    <WeeklyHome source={activity || week.membership ? "supabase" : undefined}>
      <WeekHeading dates={week} showUpdated={Boolean(activity)} today={week.today}>
        {activity && activityUpdatedAt ? (
          <>
            {week.updated !== week.today && <ReportStatus showsEarlierReport />}
            <WeeklySummary
              key={activityUpdatedAt}
              updated={week.updated}
              updatedAt={activityUpdatedAt}
              hasScans={activity.attempts + activity.completed + activity.failed + activity.saved
                + activity.retries + activity.flagged + activity.corrected + activity.abandoned > 0}
              activity={{
                meals: activity.meals,
                previousMeals: activity.previousMeals,
                saved: activity.saved,
                versionedSaves: activity.versionedSaves,
                attempts: activity.attempts,
                completed: activity.completed,
                failed: activity.failed,
                setupsStarted: activity.setupsStarted,
                setupsFinished: activity.setupsFinished,
              }}
            >
              {membership}
            </WeeklySummary>
          </>
        ) : (
          <>
            <ReportStatus />
            {membership}
          </>
        )}
      </WeekHeading>
    </WeeklyHome>
  );
}

function GuideWithoutReport() {
  return (
    <GuideShell>
      <header className={styles.topbar}>
        <span>Guide updated July 9, 2026</span>
        <span className={styles.avatar} aria-label="Account owner">N</span>
      </header>

      <section className={styles.homeHero}>
        <p className={styles.eyebrow}>Your NurtureCal owner guide</p>
        <h1>What would you like to check?</h1>
        <p className={styles.heroIntro}>Choose the question that sounds most like yours. We’ll take you directly to the right place and show you exactly what to look for.</p>

        <div className={styles.questionGrid}>
          {shortcuts.map((card) => (
            <Link className={styles.questionCard} data-tone={card.tone} href={card.href} key={card.href}>
              <span className={styles.questionIcon} aria-hidden="true">{card.icon}</span>
              <strong>{card.title}</strong>
              <span>{card.copy}</span>
              <i aria-hidden="true">→</i>
            </Link>
          ))}
        </div>

        <p className={styles.returnNote}><i /> You’ll always return to this page when you sign in.</p>
      </section>
    </GuideShell>
  );
}

function WeeklyHome({ children, source }: { children: ReactNode; source?: "supabase" }) {
  return (
    <GuideShell>
      <div className={styles.weeklyHome} data-report-source={source}>
        {children}
        <section className={weekly.shortcuts}>
          <h2 className={weekly.topics}>Your usual shortcuts</h2>
          <div className={weekly.quick}>
            {shortcuts.map((shortcut) => (
              <Link href={shortcut.href} key={shortcut.href}>
                <b aria-hidden="true">{shortcut.icon}</b>
                {shortcut.title}
                <i aria-hidden="true">→</i>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </GuideShell>
  );
}

export default async function OwnerGuidePage({ searchParams }: OwnerGuidePageProps) {
  const authenticated = await isOwnerAuthenticated();
  const query = await searchParams;

  if (!authenticated) {
    return <LoginView hasError={query.error === "incorrect-password"} />;
  }

  return (
    <Suspense fallback={
      <WeeklyHome>
        <WeekHeading dates={weekDates(new Date())}><ReportStatus loading /></WeekHeading>
      </WeeklyHome>
    }>
      <WeeklyReport />
    </Suspense>
  );
}
