# Netlify functions

Server-side functions that Netlify runs for this site. They deploy automatically with the site (`npx netlify-cli deploy --prod --build`).

## `supabase-keepalive.mjs`

Keeps the Supabase project from being paused for inactivity. Supabase pauses free-plan projects after about a week without activity, which would take the readiness assessment, the Leadership Edge Profile, and the coach dashboard offline.

| | |
|---|---|
| **Runs** | Twice a day, 06:00 and 18:00 UTC (1 AM and 1 PM Eastern in winter, 2 AM and 2 PM in summer) |
| **Where** | On Netlify's servers. Your computer doesn't need to be on. |
| **Does** | One read-only database request: `lep_cohort_info('keepalive-ping')`. It reads nothing and changes nothing. |
| **Needs** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, already set on the Netlify site. No new secrets. |

### Check it's working

In Netlify, go to **Logs > Functions > supabase-keepalive**. Each run logs one line:

```
Supabase keep-alive OK: HTTP 200 in 143 ms
```

A failed run logs `Supabase keep-alive FAILED` with the reason. To run it right away, open the function in Netlify and click **Run now**.

### Change the schedule

Edit `schedule` at the bottom of the file (standard cron format, UTC), then redeploy. For example, `0 */8 * * *` runs every 8 hours.

### Good to know

- Scheduled functions only run on the published production deploy, not on previews or on `localhost`.
- If you upgrade Supabase to a paid plan, projects aren't paused and this function can be deleted.
