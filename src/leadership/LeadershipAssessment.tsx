// /leadership: the Leadership Edge Profile participant flow.
//
//   intro -> about you (name, email, role, consent) -> 3 question sections -> report
//
// Cohort invite links look like /leadership?c=acme-hipo-27. Without ?c= the
// response is saved as an individual client. Results are saved through the
// lep_submit_response database function (see supabase/migrations), and an email
// alert goes out through the notify-leadership Edge Function.

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { ALL_ITEMS, BEHAVIOR_ITEMS, CAPABILITY_ITEMS, INSTRUMENT_VERSION, MOTIVATOR_ITEMS, SCALES, type Item, type ScaleKey } from './lepData';
import { archetype, focusAreas, rankMotivators, scoreAnswers, type Answers, type Profile } from './lepScoring';
import LeadershipReport from './LeadershipReport';
import './leadership.css';

type Phase = 'intro' | 'about' | 'questions' | 'results';
type CohortState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'open'; clientName: string; cohortName: string }
  | { status: 'invalid' };
type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'closed';

const SECTIONS: { title: string; help: string; items: Item[]; scale: ScaleKey }[] = [
  { title: 'Behavioral style', help: 'How much do you agree with each statement? Go with your first instinct.', items: BEHAVIOR_ITEMS, scale: 'behavior' },
  { title: 'Motivational drivers', help: 'How much does each of these energize you at work?', items: MOTIVATOR_ITEMS, scale: 'motivator' },
  { title: 'Leadership capabilities', help: 'How often do you actually do each of these today?', items: CAPABILITY_ITEMS, scale: 'capability' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- in-progress draft, kept only in this browser ----------
interface Draft {
  answers: Answers;
  name: string;
  email: string;
  role: string;
}
const draftKey = (slug: string | null) => `lep-draft:${slug ?? 'individual'}`;
function loadDraft(slug: string | null): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(slug)) ?? 'null');
  } catch {
    return null;
  }
}
function saveDraft(slug: string | null, d: Draft) {
  try {
    localStorage.setItem(draftKey(slug), JSON.stringify(d));
  } catch {
    /* storage unavailable (private mode): the assessment still works */
  }
}
function clearDraft(slug: string | null) {
  try {
    localStorage.removeItem(draftKey(slug));
  } catch {
    /* ignore */
  }
}

export default function LeadershipAssessment() {
  const [params] = useSearchParams();
  const slug = params.get('c')?.trim().toLowerCase() || null;
  const draft = loadDraft(slug);

  const [cohort, setCohort] = useState<CohortState>(slug ? { status: 'loading' } : { status: 'none' });
  const [phase, setPhase] = useState<Phase>('intro');
  const [section, setSection] = useState(0);
  const [answers, setAnswers] = useState<Answers>(draft?.answers ?? {});
  const [name, setName] = useState(draft?.name ?? '');
  const [email, setEmail] = useState(draft?.email ?? '');
  const [role, setRole] = useState(draft?.role ?? '');
  const [consent, setConsent] = useState(false);
  const [formError, setFormError] = useState('');
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');

  // Look up the cohort named in the invite link
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    supabase.rpc('lep_cohort_info', { p_slug: slug }).then(({ data, error }) => {
      if (cancelled) return;
      const row = Array.isArray(data) ? data[0] : null;
      setCohort(!error && row ? { status: 'open', clientName: row.client_name, cohortName: row.cohort_name } : { status: 'invalid' });
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Keep the draft up to date while they work
  useEffect(() => {
    if (phase !== 'results') saveDraft(slug, { answers, name, email, role });
  }, [slug, answers, name, email, role, phase]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase, section]);

  const answeredCount = ALL_ITEMS.filter((it) => answers[it.id]).length;
  const progressPct = Math.round((answeredCount / ALL_ITEMS.length) * 100);
  const today = new Date().toISOString().slice(0, 10);

  // ---------- saving ----------
  const submit = async (p: Profile) => {
    setSaveState('saving');
    const { error } = await supabase.rpc('lep_submit_response', {
      p_cohort_slug: slug,
      p_participant_name: name.trim(),
      p_email: email.trim() || null,
      p_role_title: role.trim() || null,
      p_instrument_version: INSTRUMENT_VERSION,
      p_answers: answers,
      p_behavior_scores: p.behavior,
      p_motivator_scores: p.motivators,
      p_capability_scores: p.capabilities,
      p_consent: consent,
    });
    if (error) {
      setSaveState(error.message.includes('cohort_closed') ? 'closed' : 'error');
      return;
    }
    setSaveState('saved');
    clearDraft(slug);

    // Email alert to the coach. Fire and forget: a failed email never blocks the participant.
    const { priorities } = focusAreas(p);
    supabase.functions.invoke('notify-leadership', {
      body: {
        name: name.trim(),
        email: email.trim() || null,
        role: role.trim() || null,
        cohort: cohort.status === 'open' ? `${cohort.clientName}: ${cohort.cohortName}` : null,
        archetype: archetype(p.behavior),
        topDrivers: rankMotivators(p.motivators)
          .slice(0, 3)
          .map((m) => m.motivator.name),
        priorities: priorities.map((x) => `${x.capability.name} (${x.score.toFixed(1)})`),
      },
    });
  };

  // ---------- navigation ----------
  const submitAbout = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setFormError('Enter your name.');
    if (email.trim() && !EMAIL_RE.test(email.trim())) return setFormError('Enter a valid email address, or leave it blank.');
    if (!consent) return setFormError('Check the consent box to continue.');
    setFormError('');
    setPhase('questions');
  };

  const nextSection = () => {
    const miss = SECTIONS[section].items.filter((it) => !answers[it.id]).map((it) => it.id);
    if (miss.length) {
      setMissing(new Set(miss));
      setFormError(`${miss.length} statement${miss.length > 1 ? 's' : ''} still need${miss.length > 1 ? '' : 's'} an answer.`);
      document.getElementById(`q-${miss[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setFormError('');
    setMissing(new Set());
    if (section < SECTIONS.length - 1) {
      setSection(section + 1);
    } else {
      const p = scoreAnswers(answers);
      setProfile(p);
      setPhase('results');
      submit(p);
    }
  };

  const prevSection = () => {
    setFormError('');
    if (section > 0) setSection(section - 1);
    else setPhase('about');
  };

  const answer = (id: string, value: number) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    setMissing((m) => {
      if (!m.has(id)) return m;
      const next = new Set(m);
      next.delete(id);
      return next;
    });
  };

  const blocked = cohort.status === 'invalid' || cohort.status === 'loading';
  const current = SECTIONS[section];

  return (
    <div className="lep">
      <header className="lep-header">
        <Link to="/" className="lep-brand">
          <img src="/logo-icon.png" alt="" />
          <span>
            Authentic Talent <span>Edge</span>
          </span>
        </Link>
      </header>

      <main className="lep-main">
        {/* ---------- Intro ---------- */}
        {phase === 'intro' && (
          <>
            {cohort.status === 'open' && (
              <p className="lep-banner info">
                You're taking this as part of <strong>{cohort.clientName}: {cohort.cohortName}</strong>.
              </p>
            )}
            {cohort.status === 'invalid' && (
              <p className="lep-banner warn">
                This invite link is closed or isn't recognized. Check the link with your coach or program lead.
              </p>
            )}
            <section className="lep-card">
              <p className="lep-eyebrow">Leadership Edge Profile</p>
              <h1>How you lead, what drives you, and where to grow next</h1>
              {/* Purpose and what to expect, shown before anyone starts */}
              <p className="lep-lede">
                The Leadership Edge Profile is a development tool from Authentic Talent Edge. It gives you a clear picture of your natural leadership style, what
                energizes you at work, and which leadership habits are strongest today, so you and your coach can decide where to focus your growth next.
              </p>
              <h3>What to expect</h3>
              <ul className="lep-list">
                <li>
                  <strong>About 15 minutes.</strong> You'll rate 59 short statements in three parts. Your progress saves in this browser, so you can pause and come
                  back.
                </li>
                <li>
                  <strong>Your report right away.</strong> When you finish, you'll see your full results, including your style, your top drivers, and two development
                  priorities with practical next steps.
                </li>
                <li>
                  <strong>A debrief conversation.</strong> Your coach will walk through the results with you and help turn them into a plan.
                </li>
                <li>
                  <strong>For development only.</strong> Results go to you and your Authentic Talent Edge coach. They are never used for hiring or promotion
                  decisions.
                  {cohort.status === 'open' && ' Because you are part of a group program, your sponsor may see a combined team summary, not your individual report.'}
                </li>
              </ul>
              <div className="lep-layers">
                <div className="lep-layer">
                  <span className="lep-small">Part 1 · 20 statements</span>
                  <h3>Behavioral style</h3>
                  <p className="lep-small">How you naturally work, on four scales where neither end is better.</p>
                </div>
                <div className="lep-layer m">
                  <span className="lep-small">Part 2 · 21 statements</span>
                  <h3>Motivational drivers</h3>
                  <p className="lep-small">What energizes you, ranked by priority.</p>
                </div>
                <div className="lep-layer c">
                  <span className="lep-small">Part 3 · 18 statements</span>
                  <h3>Leadership capabilities</h3>
                  <p className="lep-small">How often you practice six core leadership behaviors.</p>
                </div>
              </div>
              <p className="lep-small">There are no right answers. Describe how you are at work today, not how you think you should be.</p>
              <div className="lep-row">
                <button className="lep-btn" onClick={() => setPhase('about')} disabled={blocked}>
                  {cohort.status === 'loading' ? 'Checking your invite…' : answeredCount > 0 ? 'Continue where you left off' : 'Start'}
                </button>
              </div>
            </section>
          </>
        )}

        {/* ---------- About you + consent ---------- */}
        {phase === 'about' && (
          <form className="lep-card" onSubmit={submitAbout} noValidate>
            <p className="lep-eyebrow">Before you begin</p>
            <h2>About you</h2>
            <div className="lep-field">
              <label htmlFor="lep-name">Your name</label>
              <input id="lep-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div className="lep-field">
              <label htmlFor="lep-email">
                Email <span className="lep-small">(optional, so your coach can follow up)</span>
              </label>
              <input id="lep-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
            </div>
            <div className="lep-field">
              <label htmlFor="lep-role">
                Role and organization <span className="lep-small">(optional)</span>
              </label>
              <input id="lep-role" type="text" autoComplete="organization-title" value={role} onChange={(e) => setRole(e.target.value)} maxLength={120} />
            </div>
            <label className="lep-consent" htmlFor="lep-consent">
              <input id="lep-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                I agree that my name, answers, and results will be saved and seen by my Authentic Talent Edge coach.
                {cohort.status === 'open' && ' A combined team summary may be shared with my program sponsor.'} I understand these results are used for
                development only, not for hiring or promotion decisions.
              </span>
            </label>
            {formError && <p className="lep-error" role="alert">{formError}</p>}
            <div className="lep-row between">
              <button type="button" className="lep-btn secondary" onClick={() => setPhase('intro')}>
                Back
              </button>
              <button type="submit" className="lep-btn">
                Continue
              </button>
            </div>
          </form>
        )}

        {/* ---------- Question sections ---------- */}
        {phase === 'questions' && (
          <>
            <div className="lep-progress">
              <div className="lep-row between lep-small">
                <span>
                  Part {section + 1} of {SECTIONS.length}: {current.title}
                </span>
                <span>{progressPct}% complete</span>
              </div>
              <div className="lep-progress-bar">
                <div style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <section className="lep-card">
              <h2>{current.title}</h2>
              <p className="lep-muted">{current.help}</p>
              <div>
                {current.items.map((it, k) => (
                  <div className={`lep-q${missing.has(it.id) ? ' missing' : ''}`} id={`q-${it.id}`} key={it.id}>
                    <fieldset>
                      <legend>
                        {k + 1}. {it.text}
                      </legend>
                      <div className="lep-scale">
                        {SCALES[current.scale].map((label, i) => (
                          <label key={label} htmlFor={`${it.id}-${i + 1}`}>
                            <input
                              type="radio"
                              id={`${it.id}-${i + 1}`}
                              name={it.id}
                              value={i + 1}
                              checked={answers[it.id] === i + 1}
                              onChange={() => answer(it.id, i + 1)}
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                ))}
              </div>
            </section>
            {formError && <p className="lep-error" role="alert">{formError}</p>}
            <div className="lep-row between">
              <button className="lep-btn secondary" onClick={prevSection}>
                Back
              </button>
              <button className="lep-btn" onClick={nextSection}>
                {section === SECTIONS.length - 1 ? 'See my report' : 'Continue'}
              </button>
            </div>
          </>
        )}

        {/* ---------- Results ---------- */}
        {phase === 'results' && profile && (
          <>
            {saveState === 'saving' && <p className="lep-banner info" role="status">Saving your results…</p>}
            {saveState === 'saved' && (
              <p className="lep-banner info" role="status">
                Your results are saved{cohort.status === 'open' ? ' and your coach will see them' : ''}.
              </p>
            )}
            {saveState === 'error' && (
              <div className="lep-banner warn" role="alert">
                <div className="lep-row between">
                  <span>Your report is below, but we couldn't save it. Check your connection and try again.</span>
                  <button className="lep-btn secondary" onClick={() => submit(profile)}>
                    Try saving again
                  </button>
                </div>
              </div>
            )}
            {saveState === 'closed' && (
              <p className="lep-banner warn" role="alert">
                Your report is below, but this program has closed, so your results weren't saved. Let your coach know.
              </p>
            )}

            <LeadershipReport name={name.trim()} role={role.trim()} date={today} profile={profile} />

            <section className="lep-cta">
              <h3>Want to talk through your results?</h3>
              <p>Book a debrief with Authentic Talent Edge to turn this profile into a 90-day development plan.</p>
              <a href="https://calendly.com/rebecca-authentictalentedge/30min" target="_blank" rel="noopener noreferrer">
                Book a debrief
              </a>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
