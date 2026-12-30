# NurtureCal Website

Vercel-ready NurtureCal marketing site with:
- public landing page
- waitlist form stored in Supabase and emailed with Resend
- questionnaire route kept for internal kickoff use

## Run locally

1. Copy `.env.local.example` to `.env.local`
2. Add the real `RESEND_API_KEY`
3. Add the real Supabase server credentials
4. Install dependencies
5. Start the dev server

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Deploy to Vercel

1. Log in with `vercel login`
2. Verify the existing `nurturecal` project under `corinne-s-projects-063ebf78` before changing settings. The GitHub integration builds previews for branches and deploys `main` to production.
3. Add these environment variables in Vercel:
   - `RESEND_API_KEY`
   - `RESEND_FROM_EMAIL`
   - `CHECKLIST_TO_EMAIL`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Deploy

## Notes

- The landing-page waitlist stores each signup in `public.waitlist_signups` and also sends email notifications.
- The internal questionnaire still emails submissions only.
- Draft answers are saved in the browser on the client side.

## Supabase table setup

Run the SQL in `supabase/waitlist_signups.sql` against the target Supabase project before the first live submission.

## Private Owner Guide weekly report

The signed-in home page at `/owner-guide` reads the two latest successful daily snapshots from `public.owner_weekly_reports`, using the same private Supabase server connection as owner billing. The server checks the existing owner session before requesting or returning any report data. The activity window covers the seven complete calendar days before the activity snapshot’s `as_of` date in America/Chicago. The membership card has its own snapshot date. Each source can appear independently. Earlier snapshots are clearly dated. Yesterday’s activity is marked delayed from 12:20 UTC, after the scheduled refresh and retry. Missing or invalid counts are never shown as zeros. The original four-question guide is available before any snapshots have been published.

The NurtureCal app repository maintains the Supabase report refresh and provisioning runbook at `docs/operations/owner-report.md`. The website uses its existing `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) and private `SUPABASE_SERVICE_ROLE_KEY`. Keep the service credential in the private server environment.

The activity snapshot includes weekly totals, two ordered 24-hour funnels and counts by platform and build. The funnel counts are anonymous identifiers within the displayed week. Reopening the app can create another identifier. The purchase event can include trials. The RevenueCat membership snapshot counts active subscriptions by renewal, ending and billing issue status. Meal counts cover manual and photo log events. App opens can include repeat visits. Photo attempts and saves are separate event totals. Detailed outcomes, times and builds start with mobile 1.0.9. The report only receives aggregates. Expanding details rechecks the owner session and the displayed snapshot before returning its metrics.

Run `pnpm test`, `pnpm exec tsc --noEmit` and `pnpm build`. Verify signed-out requests show only sign-in. In an authorized environment check the date range, membership date, totals, report details, guide links and sign-out on a phone and a desktop. The authenticated report layout has `data-report-source="supabase"` when it has validated data from at least one snapshot. Check an earlier snapshot and each source on its own before deploying. Revert the website release to roll back the report independently of mobile releases.
