# Talent Growth Readiness Hub

React + TypeScript + Vite site for Authentic Talent Edge's Talent Growth Readiness Hub.

## What's here

- **Landing page** (`/`): hero, stats, problem/solution, turnover calculator, testimonials, FAQ, footer. Fully responsive (mobile drawer nav, sticky mobile CTA). Header uses the real Authentic Talent Edge logo (`public/logo-icon.png`, sourced from the brand system files).
- **Assessment** (`/assessment`): 20-question readiness assessment (5 questions each across Ownership, Process, Onboarding, Metrics), one question per screen with a progress bar. Ends with a contact-capture step, then an instant results screen: overall score, per-dimension breakdown, and a prioritized roadmap of recommendations.
- Every assessment submission (name, email, per-dimension scores, overall score, raw answers) is saved to Supabase, and triggers an email notification to rebecca@authentictalentedge.com via a Resend-backed Edge Function.
- Each roadmap recommendation includes 2-3 live "free resources" links, fetched at request time via a Supabase Edge Function that calls the Firecrawl search API server-side (the Firecrawl key never reaches the browser).
- The results page "Book a Consultation" button links directly to Calendly (https://calendly.com/rebecca-authentictalentedge/30min).

## Local development

```bash
npm install
npm run dev
```

Opens at http://localhost:5173.

## Environment variables

Copy `.env.example` to `.env` and fill in your Supabase project's URL and publishable key:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

A project (`talent-growth-readiness-hub`, Supabase org `wsexzjjtuhvcjmneebtt`) is set up with:
- an `assessment_results` table (`name`, `email`, `ownership_score`, `process_score`, `onboarding_score`, `metrics_score`, `overall_score`, `answers` jsonb, `created_at`). Row-level security only allows anonymous inserts, nothing can be read back from the browser.
- a `resource-links` Edge Function that proxies Firecrawl search. Its `FIRECRAWL_API_KEY` secret is set directly in the Supabase dashboard (Project Settings > Edge Functions), not in this repo.
- a `notify-lead` Edge Function that emails a new-lead notification via Resend. Its `RESEND_API_KEY` secret is set the same way. Sends from `onboarding@resend.dev` (Resend's sandbox sender) to rebecca@authentictalentedge.com; swap in a verified sending domain in Resend if a branded "from" address is wanted later.

### Leadership Edge Profile tables (in progress)

Added by `supabase/migrations/20261202170000_leadership_edge_profile.sql`, already applied to the project. These back the leadership and behavioral assessment (behavioral style, motivational drivers, leadership capabilities) for individual clients and cohorts.

| Table | Holds | Who can access |
|---|---|---|
| `lep_cohorts` | A client group: `slug` (used in invite links, e.g. `acme-hipo-27`), `client_name`, `cohort_name`, `is_open` | Admins only |
| `lep_responses` | One completed assessment: name, optional email and role, `instrument_version`, raw `answers`, and `behavior_scores` / `motivator_scores` / `capability_scores` (jsonb), `consent_at`. `cohort_id` is null for individual clients. | Admins can read and delete. Nobody can edit a response. |
| `lep_admins` | Supabase Auth users allowed to read results | A signed-in user sees only their own row |

The browser never writes to these tables directly. It calls two functions:

- `lep_cohort_info(p_slug)` returns the client and cohort name for an **open** cohort, or nothing.
- `lep_submit_response(...)` saves a response. It rejects missing consent, closed or unknown cohorts, and oversized payloads, and returns nothing.

The Supabase security advisor flags both functions as "callable without signing in". That is intentional: they are the only public entry points, and they're written so they can't read data back.

**Admins.** Emails in `lep_admin_allowlist` become admins automatically the first time they sign in (`supabase/migrations/20261202190000_lep_admin_allowlist.sql`). rebecca@authentictalentedge.com is already on it. To add someone else, in the SQL editor run:

```sql
insert into public.lep_admin_allowlist (email) values ('name@example.com');
```

If that person has already signed in once, also run the backfill `insert` at the bottom of that migration.

Deleting a cohort that still has responses is blocked on purpose. Delete or export its responses first.

### Leadership Edge Profile page (`/leadership`)

Code lives in `src/leadership/`:

- `lepData.ts`: every statement, scale label, and piece of report text. **Bump `INSTRUMENT_VERSION` whenever you change, add, or reorder a statement.**
- `lepScoring.ts`: scoring and interpretation (style name, driver ranking, capability bands, focus areas, watch-outs). Pure functions, reused by the admin view.
- `LeadershipAssessment.tsx`: the participant flow (intro, about you and consent, three question sections, report).
- `LeadershipReport.tsx`: the individual report.
- `leadership.css`: styles, all scoped under `.lep`.

Links:

- Individual client: `/leadership`
- Cohort member: `/leadership?c=<cohort slug>`. A closed or unknown slug shows a message and the assessment won't start.

Unfinished answers are kept in the participant's browser, so they can close the tab and come back. On finish, the response is saved with `lep_submit_response`, then the `notify-leadership` Edge Function (source in `supabase/functions/notify-leadership/`) emails a summary to rebecca@authentictalentedge.com. It uses the same `RESEND_API_KEY` secret as `notify-lead`.

### Coach dashboard (`/leadership/admin`)

Code lives in `src/leadership/admin/`. Sign in with an emailed link (Supabase Auth, no password). What it does:

- **Groups:** all responses, individual clients, or one cohort, with counts.
- **Cohorts:** create one (the link name is generated from the client and cohort names and can be edited), copy its invite link, close it to stop new responses, or reopen it.
- **People:** each response with role, program, style pattern, and date. Click a name for the full report. Responses can be deleted from the report page (two-step confirm).
- **Team view:** for any group of two or more. Shows where each person sits on the four style scales, team insights (shared blind spots, wide ranges, the team's development priority, most shared driver, peer-coaching pairs), driver ranks, and capability ratings.
- **Export CSV:** the selected group, one row per person: details, style pattern, all scores, and all 59 raw answers.

The group, tab, and open report are kept in the URL, so refreshing or bookmarking returns to the same view.

**One-time Supabase Auth setup** (Authentication > URL Configuration in the dashboard), or the sign-in link may send you to the wrong address:

- Site URL: `https://talent-growth-readiness-hub.netlify.app` (or the custom domain once DNS is connected)
- Redirect URLs: add `https://talent-growth-readiness-hub.netlify.app/**` and `http://localhost:5173/**`

To check how well each scale holds together and build norms from real responses, export a CSV and run `scripts/reporting/scale_reliability.py` (see `scripts/reporting/README.md`).

Supabase's built-in email sender only allows a few sign-in emails per hour. That's fine for one coach. For more, connect a custom SMTP sender (Resend works) under Authentication > Emails.

## Building for production

```bash
npm run build
```

Outputs to `dist/`. Because this is a client-side-routed SPA (`/assessment` via react-router), the host needs a catch-all rewrite to `index.html` so a direct load of `/assessment` doesn't 404 (`public/_redirects` handles this on Netlify).

## Deployment

Live on Netlify: https://talent-growth-readiness-hub.netlify.app

- Deploy: `npx netlify-cli deploy --prod --build`
- Env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) are set on the Netlify site directly.
- Custom domain: https://hub.authentictalentedge.com, via a CNAME record for host `hub` pointing to `talent-growth-readiness-hub.netlify.app` in Wix's DNS settings (the domain is managed through Wix).
- A scheduled function, `netlify/functions/supabase-keepalive.mjs`, makes a small database request twice a day so Supabase doesn't pause the project for inactivity. See `netlify/functions/README.md`.
