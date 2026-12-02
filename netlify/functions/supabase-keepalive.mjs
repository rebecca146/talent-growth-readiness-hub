// supabase-keepalive: Netlify scheduled function
//
// Supabase pauses free-plan projects after about a week with no activity,
// which would take the hub's assessments and the coach dashboard offline.
// This function makes one small, read-only database request twice a day so
// the project always counts as active.
//
// Schedule: 06:00 and 18:00 UTC (1 AM and 1 PM Eastern, standard time).
// Runs on Netlify's servers, so your computer doesn't need to be on.
//
// Environment variables (already set on the Netlify site, nothing new to add):
//   VITE_SUPABASE_URL              the project's API URL
//   VITE_SUPABASE_PUBLISHABLE_KEY  the public key the website already uses
//
// What it calls: lep_cohort_info('keepalive-ping'), a public database
// function that looks up a cohort by invite name. No cohort has that name, so
// it reads nothing and changes nothing, but it is a real database query.
//
// Check it ran: Netlify > Logs > Functions > supabase-keepalive.

export default async () => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    console.error('Supabase keep-alive FAILED: VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not set for functions.');
    return new Response('missing configuration', { status: 500 });
  }

  const started = Date.now();
  try {
    const res = await fetch(`${url}/rest/v1/rpc/lep_cohort_info`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: 'keepalive-ping' }),
      signal: AbortSignal.timeout(20_000),
    });
    const ms = Date.now() - started;

    if (!res.ok) {
      console.error(`Supabase keep-alive FAILED: HTTP ${res.status} after ${ms} ms: ${(await res.text()).slice(0, 300)}`);
      return new Response('keep-alive failed', { status: 502 });
    }

    console.log(`Supabase keep-alive OK: HTTP ${res.status} in ${ms} ms`);
    return new Response('ok');
  } catch (err) {
    console.error(`Supabase keep-alive FAILED after ${Date.now() - started} ms: ${err}`);
    return new Response('keep-alive failed', { status: 502 });
  }
};

export const config = {
  schedule: '0 6,18 * * *',
};
