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

Without a reporting key the original four-question guide stays in place. After setting the private key in Vercel and redeploying, the signed-in home page at `/owner-guide` displays the last seven complete calendar days in America/Chicago. Existing sign-in and sign-out still apply. The server checks the owner session before requesting or returning any weekly data. It keeps successful aggregate results in memory for up to 15 minutes on each server instance and starts a new week at local midnight. A slow or failed query leaves the guide links available. Missing data is never replaced with sample values.

Configure the following only in the website's private server environment. Keep reporting values out of source control, browser variables and build logs.

- `OWNER_POSTHOG_QUERY_KEY` is a server credential scoped to read queries for the NurtureCal PostHog project. The mobile analytics ingestion key cannot read reports. Never use a public share link.
- `OWNER_MEMBERSHIP_SNAPSHOT` is an optional dated RevenueCat aggregate in JSON, with fields `asOf` (YYYY-MM-DD), `active`, `renewing` and `ending`. The two renewal counts must sum to the active count for the same date. This is a manually supplied snapshot. Omit it if current figures are unavailable.

Two summary queries and a version query loaded when the owner opens details return activity totals, two ordered 24-hour funnels and counts by platform and build. The funnel counts are anonymous identifiers within the displayed week. Reopening the app can create another identifier. The purchase event can include trials. Use the membership snapshot for subscriptions. Meal counts cover manual and photo log events. App opens can include repeat visits. Photo attempts and saves are separate event totals, not linked photos. Detailed outcomes, times and builds start with mobile 1.0.9. The report never requests event rows, account details or meal contents from the API.

Run `pnpm test` and `pnpm build`. Verify signed-out requests show only sign-in. In an authorized environment check the date range, membership date, totals, report details, guide links and sign-out on a phone and a desktop. Check the delayed state with a local test provider before deploying. Revert the website release to roll back the report independently of mobile releases.
