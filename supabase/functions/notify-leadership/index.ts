// notify-leadership: emails the coach when someone completes the
// Leadership Edge Profile. Called by src/leadership/LeadershipAssessment.tsx
// after the response is saved.
//
// Secret: RESEND_API_KEY (shared with notify-lead), set in the Supabase
// dashboard under Project Settings > Edge Functions. Never commit it.
//
// The email holds only a summary. The full response lives in lep_responses.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const NOTIFY_TO = 'rebecca@authentictalentedge.com';

interface Payload {
  name: string;
  email?: string | null;
  role?: string | null;
  cohort?: string | null;
  archetype: string;
  topDrivers: string[];
  priorities: string[];
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Keep any one field short so the function can't be used to send long spam
const clip = (s: unknown, max = 120) => escapeHtml(String(s ?? '').slice(0, max));

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const p = (await req.json()) as Payload;
    if (!p?.name || !p.archetype || !Array.isArray(p.topDrivers) || !Array.isArray(p.priorities)) {
      return json({ error: 'name, archetype, topDrivers, and priorities are required' }, 400);
    }

    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) return json({ error: 'Resend not configured' }, 500);

    const email = p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) ? p.email.slice(0, 254) : null;
    const list = (xs: string[]) => xs.slice(0, 3).map((x) => `<li>${clip(x)}</li>`).join('');

    const html = `
      <h2>New Leadership Edge Profile completed</h2>
      <p><strong>Name:</strong> ${clip(p.name, 80)}</p>
      ${email ? `<p><strong>Email:</strong> ${clip(email, 254)}</p>` : ''}
      ${p.role ? `<p><strong>Role:</strong> ${clip(p.role)}</p>` : ''}
      <p><strong>Program:</strong> ${p.cohort ? clip(p.cohort, 250) : 'Individual (no cohort)'}</p>
      <p><strong>Style pattern:</strong> ${clip(p.archetype)}</p>
      <p><strong>Top drivers:</strong></p><ul>${list(p.topDrivers)}</ul>
      <p><strong>Development priorities:</strong></p><ul>${list(p.priorities)}</ul>
      <p>Full answers and scores are in the lep_responses table in Supabase.</p>
      <p>Submitted ${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} ET</p>
    `;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: 'Leadership Edge Profile <onboarding@resend.dev>',
        to: [NOTIFY_TO],
        ...(email ? { reply_to: email } : {}),
        subject: `Leadership Edge Profile completed: ${String(p.name).slice(0, 80)}`,
        html,
      }),
    });

    if (!res.ok) return json({ error: 'Resend request failed', detail: await res.text() }, 502);
    return json({ ok: true });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
