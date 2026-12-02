// /leadership/admin: private coach dashboard for the Leadership Edge Profile.
//
//  * Sign-in by emailed link (Supabase Auth). Allowlisted emails become admins
//    on first sign-in (see supabase/migrations/*_lep_admin_allowlist.sql).
//  * Create cohorts and copy their invite links; open or close them.
//  * Browse responses by group, open anyone's report, delete a response.
//  * Team view for any group of two or more, and CSV export.
//
// Which group, tab, and report are showing lives in the URL (?g=&tab=&r=)
// so a page refresh or a bookmark lands in the same place.

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../supabaseClient';
import { archetype } from '../lepScoring';
import LeadershipReport from '../LeadershipReport';
import TeamView from './TeamView';
import {
  createCohort,
  deleteResponse,
  downloadCsv,
  fetchCohorts,
  fetchResponses,
  inviteLink,
  isAdmin,
  profileOf,
  responsesToCsv,
  setCohortOpen,
  slugify,
  toTeam,
  type Cohort,
  type ResponseRow,
} from './lepAdminData';
import '../leadership.css';

type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'notAdmin'; email: string } | { status: 'admin'; email: string };

export default function LeadershipAdmin() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });

  // Track the Supabase session and check admin status whenever it changes
  useEffect(() => {
    const check = async (session: Session | null) => {
      if (!session) return setAuth({ status: 'signedOut' });
      const email = session.user.email ?? '';
      setAuth((await isAdmin(session.user.id)) ? { status: 'admin', email } : { status: 'notAdmin', email });
    };
    supabase.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer so we don't call Supabase from inside its own auth callback
      setTimeout(() => check(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = () => supabase.auth.signOut();

  return (
    <div className="lep">
      <header className="lep-header wide lep-row between">
        <Link to="/" className="lep-brand">
          <img src="/logo-icon.png" alt="" />
          <span>
            Leadership Edge <span>Admin</span>
          </span>
        </Link>
        {(auth.status === 'admin' || auth.status === 'notAdmin') && (
          <span className="lep-row lep-small">
            {auth.email}
            <button className="lep-btn secondary small" onClick={signOut}>
              Sign out
            </button>
          </span>
        )}
      </header>
      <main className="lep-main wide">
        {auth.status === 'loading' && <p className="lep-muted">Loading…</p>}
        {auth.status === 'signedOut' && <SignIn />}
        {auth.status === 'notAdmin' && (
          <section className="lep-card">
            <h2>No admin access</h2>
            <p className="lep-muted">
              You're signed in as {auth.email}, but this account isn't on the admin list. Ask the account owner to add your email to{' '}
              <code>lep_admin_allowlist</code>, then sign out and back in.
            </p>
          </section>
        )}
        {auth.status === 'admin' && <Dashboard />}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------
// Sign in by emailed link
// ---------------------------------------------------------------------
function SignIn() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    setError('');
    setState('sending');
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/leadership/admin` },
    });
    if (err) {
      setState('error');
      setError(err.message);
    } else setState('sent');
  };

  return (
    <form className="lep-card narrow" onSubmit={submit} noValidate>
      <p className="lep-eyebrow">Leadership Edge Profile</p>
      <h1>Coach sign-in</h1>
      {state === 'sent' ? (
        <p className="lep-banner info" role="status">
          Check your inbox for a sign-in link. It opens this page already signed in.
        </p>
      ) : (
        <>
          <p className="lep-muted">We'll email you a one-time sign-in link. No password needed.</p>
          <div className="lep-field">
            <label htmlFor="lep-admin-email">Email</label>
            <input id="lep-admin-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && (
            <p className="lep-error" role="alert">
              {error}
            </p>
          )}
          <button className="lep-btn" type="submit" disabled={state === 'sending'}>
            {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------
type Group = 'all' | 'individual' | string; // string = cohort id

function Dashboard() {
  const [params, setParams] = useSearchParams();
  const group: Group = params.get('g') ?? 'all';
  const tab = params.get('tab') === 'team' ? 'team' : 'people';
  const openId = params.get('r');

  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [responses, setResponses] = useState<ResponseRow[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([fetchCohorts(), fetchResponses()]);
      setCohorts(c);
      setResponses(r);
      setLoadError('');
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const nav = (next: { g?: Group; tab?: string; r?: string | null }) => {
    const p = new URLSearchParams(params);
    if (next.g !== undefined) p.set('g', next.g);
    if (next.tab !== undefined) p.set('tab', next.tab);
    if (next.r === null) p.delete('r');
    else if (next.r !== undefined) p.set('r', next.r);
    setParams(p);
    window.scrollTo(0, 0);
  };

  const inGroup = useMemo(
    () => responses.filter((r) => (group === 'all' ? true : group === 'individual' ? r.cohort_id === null : r.cohort_id === group)),
    [responses, group],
  );
  const countFor = (g: Group) => responses.filter((r) => (g === 'individual' ? r.cohort_id === null : r.cohort_id === g)).length;
  const cohort = cohorts.find((c) => c.id === group) ?? null;
  const groupLabel = group === 'all' ? 'All responses' : group === 'individual' ? 'Individual clients' : cohort ? `${cohort.client_name}: ${cohort.cohort_name}` : 'Group';
  const programName = (id: string | null) => {
    const c = cohorts.find((x) => x.id === id);
    return c ? `${c.client_name}: ${c.cohort_name}` : 'Individual';
  };

  const opened = openId ? responses.find((r) => r.id === openId) : null;

  if (!loaded) return <p className="lep-muted">Loading responses…</p>;
  if (loadError)
    return (
      <p className="lep-banner warn" role="alert">
        Couldn't load data: {loadError}
      </p>
    );

  // ---------- one person's report ----------
  if (opened) {
    return (
      <>
        <div className="lep-row between">
          <button className="lep-btn secondary" onClick={() => nav({ r: null })}>
            ← Back to {groupLabel}
          </button>
          <DeleteButton
            label={`Delete ${opened.participant_name}'s response`}
            onConfirm={async () => {
              await deleteResponse(opened.id);
              await reload();
              nav({ r: null });
            }}
          />
        </div>
        <p className="lep-small">
          {programName(opened.cohort_id)}
          {opened.email && <> · {opened.email}</>} · version {opened.instrument_version}
        </p>
        <LeadershipReport name={opened.participant_name} role={opened.role_title ?? undefined} date={opened.created_at.slice(0, 10)} profile={profileOf(opened)} />
      </>
    );
  }

  return (
    <>
      <div className="lep-admin-grid">
        {/* ---------- groups sidebar ---------- */}
        <aside className="lep-card lep-groups">
          <h3>Groups</h3>
          <nav aria-label="Response groups">
            <GroupLink active={group === 'all'} onClick={() => nav({ g: 'all', r: null })} label="All responses" count={responses.length} />
            <GroupLink active={group === 'individual'} onClick={() => nav({ g: 'individual', r: null })} label="Individual clients" count={countFor('individual')} />
            {cohorts.length > 0 && <p className="lep-eyebrow" style={{ marginTop: 10 }}>Cohorts</p>}
            {cohorts.map((c) => (
              <GroupLink
                key={c.id}
                active={group === c.id}
                onClick={() => nav({ g: c.id, r: null })}
                label={`${c.client_name}: ${c.cohort_name}`}
                count={countFor(c.id)}
                closed={!c.is_open}
              />
            ))}
          </nav>
          <NewCohort
            existingSlugs={cohorts.map((c) => c.slug)}
            onCreated={async (slug) => {
              const fresh = await fetchCohorts();
              setCohorts(fresh);
              const c = fresh.find((x) => x.slug === slug);
              if (c) nav({ g: c.id, tab: 'people', r: null });
            }}
          />
        </aside>

        {/* ---------- selected group ---------- */}
        <div className="lep-group-main">
          <div className="lep-row between">
            <h1 className="lep-group-title">{groupLabel}</h1>
            <button
              className="lep-btn secondary small"
              disabled={!inGroup.length}
              onClick={() => downloadCsv(`leadership-edge-${slugify(groupLabel) || 'responses'}-${new Date().toISOString().slice(0, 10)}.csv`, responsesToCsv(inGroup, cohorts))}
            >
              Export CSV
            </button>
          </div>

          {cohort && <CohortDetails cohort={cohort} onChanged={reload} />}

          <div className="lep-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'people'} onClick={() => nav({ tab: 'people' })}>
              People ({inGroup.length})
            </button>
            <button role="tab" aria-selected={tab === 'team'} onClick={() => nav({ tab: 'team' })}>
              Team view
            </button>
          </div>

          {tab === 'people' &&
            (inGroup.length ? (
              <section className="lep-card flush">
                <div className="lep-scroll">
                  <table className="lep-table people">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Role</th>
                        {group === 'all' && <th>Program</th>}
                        <th>Style pattern</th>
                        <th>Submitted</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inGroup.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <button className="lep-linkbtn" onClick={() => nav({ r: r.id })}>
                              {r.participant_name}
                            </button>
                          </td>
                          <td>{r.role_title ?? '—'}</td>
                          {group === 'all' && <td>{programName(r.cohort_id)}</td>}
                          <td>{archetype(r.behavior_scores)}</td>
                          <td>{r.created_at.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <section className="lep-card">
                <p className="lep-muted">
                  No responses here yet.
                  {cohort ? ' Share the invite link above with participants.' : ' Individual clients take the assessment at /leadership.'}
                </p>
              </section>
            ))}

          {tab === 'team' && <TeamView team={toTeam(inGroup)} onOpen={(id) => nav({ r: id })} />}
        </div>
      </div>
    </>
  );
}

function GroupLink({ active, onClick, label, count, closed }: { active: boolean; onClick: () => void; label: string; count: number; closed?: boolean }) {
  return (
    <button className={`lep-group${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <span>
        {label}
        {closed && <span className="lep-chip grey" style={{ marginLeft: 6 }}>Closed</span>}
      </span>
      <span className="lep-small">{count}</span>
    </button>
  );
}

// ---------------------------------------------------------------------
// Cohort details: invite link, open/close
// ---------------------------------------------------------------------
function CohortDetails({ cohort, onChanged }: { cohort: Cohort; onChanged: () => Promise<void> }) {
  const link = inviteLink(cohort.slug);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setMsg('Link copied.');
    } catch {
      setMsg('Select the link and copy it with Ctrl+C or Cmd+C.');
    }
  };

  const toggle = async () => {
    setBusy(true);
    try {
      await setCohortOpen(cohort.id, !cohort.is_open);
      await onChanged();
      setMsg(cohort.is_open ? 'Closed. The link no longer accepts new responses.' : 'Reopened. The link accepts responses again.');
    } catch (e) {
      setMsg(`Couldn't update: ${e instanceof Error ? e.message : e}`);
    }
    setBusy(false);
  };

  return (
    <section className="lep-card compact">
      <div className="lep-row between">
        <span>
          <span className={`lep-chip ${cohort.is_open ? 'good' : 'grey'}`}>{cohort.is_open ? 'Open' : 'Closed'}</span>
          <span className="lep-small">Created {cohort.created_at.slice(0, 10)}</span>
        </span>
        <button className="lep-btn secondary small" onClick={toggle} disabled={busy}>
          {cohort.is_open ? 'Close cohort' : 'Reopen cohort'}
        </button>
      </div>
      <div className="lep-field">
        <span className="lep-label">Invite link</span>
        <div className="lep-row">
          <code className="lep-code">{link}</code>
          <button className="lep-btn small" onClick={copy}>
            Copy link
          </button>
        </div>
      </div>
      {msg && (
        <p className="lep-small" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
// New cohort form
// ---------------------------------------------------------------------
function NewCohort({ existingSlugs, onCreated }: { existingSlugs: string[]; onCreated: (slug: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [client, setClient] = useState('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const autoSlug = slugEdited ? slug : slugify(client, name);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const s = autoSlug;
    if (!client.trim() || !name.trim()) return setError('Enter both a client and a cohort name.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) || s.length < 3) return setError('The link name can use lowercase letters, numbers, and single dashes (3 to 60 characters).');
    if (existingSlugs.includes(s)) return setError('That link name is already used. Edit it to make it unique.');
    setError('');
    setBusy(true);
    try {
      await createCohort({ slug: s, client_name: client.trim(), cohort_name: name.trim() });
      setClient('');
      setName('');
      setSlug('');
      setSlugEdited(false);
      setOpen(false);
      await onCreated(s);
    } catch (err) {
      setError(`Couldn't create the cohort: ${err instanceof Error ? err.message : err}`);
    }
    setBusy(false);
  };

  if (!open)
    return (
      <button className="lep-btn small" onClick={() => setOpen(true)}>
        New cohort
      </button>
    );

  return (
    <form className="lep-newcohort" onSubmit={submit} noValidate>
      <h3>New cohort</h3>
      <div className="lep-field">
        <label htmlFor="lep-nc-client">Client</label>
        <input id="lep-nc-client" type="text" value={client} onChange={(e) => setClient(e.target.value)} maxLength={120} placeholder="Acme Health" />
      </div>
      <div className="lep-field">
        <label htmlFor="lep-nc-name">Cohort name</label>
        <input id="lep-nc-name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="2027 High Potentials" />
      </div>
      <div className="lep-field">
        <label htmlFor="lep-nc-slug">Link name</label>
        <input
          id="lep-nc-slug"
          type="text"
          value={autoSlug}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
          maxLength={60}
        />
        <span className="lep-small">Participants' link ends in ?c={autoSlug || '…'}</span>
      </div>
      {error && (
        <p className="lep-error" role="alert">
          {error}
        </p>
      )}
      <div className="lep-row">
        <button className="lep-btn small" type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create cohort'}
        </button>
        <button className="lep-btn secondary small" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------
// Two-step delete (no browser confirm dialog)
// ---------------------------------------------------------------------
function DeleteButton({ label, onConfirm }: { label: string; onConfirm: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!armed)
    return (
      <button className="lep-btn secondary small danger" onClick={() => setArmed(true)}>
        {label}
      </button>
    );
  return (
    <span className="lep-row lep-small">
      This permanently deletes the response. It can't be undone.
      <button
        className="lep-btn small danger-solid"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            setBusy(false);
          }
        }}
      >
        {busy ? 'Deleting…' : 'Delete permanently'}
      </button>
      <button className="lep-btn secondary small" onClick={() => setArmed(false)} disabled={busy}>
        Cancel
      </button>
      {error && <span className="lep-error">{error}</span>}
    </span>
  );
}
