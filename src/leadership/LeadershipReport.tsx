// Individual Leadership Edge Profile report.
// Used on the participant's results screen, and later in the admin view.

import { BEHAVIORS, CAPABILITIES } from './lepData';
import { archetype, capabilityBand, focusAreas, pole, rankMotivators, type Profile } from './lepScoring';

interface Props {
  name: string;
  role?: string;
  date: string;
  profile: Profile;
}

const DEBRIEF_QUESTIONS = [
  'Which part of this profile feels most accurate? Which feels off, and why?',
  'Where does your natural style help you most in your current role? Where does the role ask you to flex?',
  'How well does your current role feed your top three drivers?',
  'Which development priority would make the biggest difference in the next 90 days?',
  'Who would see these patterns most clearly, and could you ask them?',
];

export default function LeadershipReport({ name, role, date, profile }: Props) {
  const motivators = rankMotivators(profile.motivators);
  const top3 = motivators.slice(0, 3);
  const bottom2 = motivators.slice(-2);
  const { priorities, watchOuts } = focusAreas(profile);

  return (
    <>
      {/* ---------- Summary ---------- */}
      <section className="lep-card">
        <p className="lep-eyebrow">Leadership Edge Profile · {date}</p>
        <h1>{name}</h1>
        {role && <p className="lep-lede">{role}</p>}
        <p className="lep-arch">{archetype(profile.behavior)}</p>
        <p className="lep-muted">
          Your primary style pattern, named for the two scales where you lean furthest from the middle. Your top drivers:{' '}
          <strong>{top3.map((m) => m.motivator.name).join(', ')}</strong>.
        </p>
      </section>

      {/* ---------- Layer 1: behavioral style ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Layer 1</p>
          <h2>Behavioral style</h2>
        </div>
        <div>
          {BEHAVIORS.map((d) => {
            const v = profile.behavior[d.key];
            const p = pole(v);
            const t = d.text[p];
            return (
              <div className="lep-dim" key={d.key}>
                <div className="lep-dimhead">
                  <h3>
                    {d.name}: {d.labels[p]}
                  </h3>
                  <span className="lep-small">{v} / 100</span>
                </div>
                <p className="lep-small">{d.what}</p>
                <div className="lep-track" role="img" aria-label={`${d.name} score ${v} of 100, from ${d.labels.low} to ${d.labels.high}`}>
                  <div className="bar" />
                  <div className="mid" />
                  <div className="dot" style={{ left: `${v}%` }} />
                </div>
                <div className="lep-poles">
                  <span>{d.labels.low}</span>
                  <span>{d.labels.high}</span>
                </div>
                <div className="lep-trio">
                  <div>
                    <b>Your strengths</b>
                    {t.strengths}
                  </div>
                  <div>
                    <b>When you overuse it</b>
                    {t.overused}
                  </div>
                  <div>
                    <b>Your stretch</b>
                    {t.stretch}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- Layer 2: motivational drivers ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Layer 2</p>
          <h2>Motivational drivers</h2>
        </div>
        <p className="lep-small">
          Ranked against your own average. The top three are what fuels you. The bottom two are worth watching if a role leans heavily on them.
        </p>
        <div style={{ display: 'grid', gap: 8 }}>
          {motivators.map((m) => (
            <div className={`lep-mot${m.rank > 3 ? ' low' : ''}`} key={m.motivator.key}>
              <span>{m.motivator.name}</span>
              <div className="track">
                <div style={{ width: `${m.relative}%` }} />
              </div>
              <span className="rank">{m.rank}</span>
            </div>
          ))}
        </div>
        <div className="lep-two">
          <div>
            <h3>What fuels you</h3>
            {top3.map((m) => (
              <p className="lep-small" key={m.motivator.key}>
                <span className="lep-chip teal">{m.motivator.name}</span>
                {m.motivator.fuels}
              </p>
            ))}
          </div>
          <div>
            <h3>What can drain you</h3>
            {top3.map((m) => (
              <p className="lep-small" key={m.motivator.key}>
                <span className="lep-chip grey">{m.motivator.name}</span>
                {m.motivator.drain}
              </p>
            ))}
            <p className="lep-small">
              Your lower draws are {bottom2.map((m) => m.motivator.name).join(' and ')}. A role built mainly around these may feel flat to you.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Layer 3: leadership capabilities ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Layer 3</p>
          <h2>Leadership capabilities</h2>
        </div>
        <p className="lep-small">How often you said you practice each one, from 1 (rarely) to 5 (almost always).</p>
        <div>
          {CAPABILITIES.map((c) => {
            const v = profile.capabilities[c.key];
            const band = capabilityBand(v);
            return (
              <div className="lep-cap" key={c.key}>
                <h3>{c.name}</h3>
                <span>
                  <span className={`lep-chip ${band.tone}`}>{band.label}</span>
                  <span className="lep-small" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {v.toFixed(1)}
                  </span>
                </span>
                <div className="lep-pips" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <i key={n} className={v >= n - 0.25 ? 'on' : ''} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- Focus areas ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Where to focus</p>
          <h2>Development priorities</h2>
        </div>
        {priorities.map(({ capability, score }) => (
          <div className="lep-focus" key={capability.key}>
            <h3>
              {capability.name} <span className="lep-small">· {score.toFixed(1)}</span>
            </h3>
            <ol>
              {capability.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ol>
            <p className="q">Coaching question: {capability.question}</p>
          </div>
        ))}
        {watchOuts.length > 0 && (
          <>
            <h3 style={{ marginTop: 8 }}>Watch-outs for your style</h3>
            {watchOuts.map((w) => (
              <div className="lep-watch" key={w.title}>
                <strong>{w.title}.</strong> {w.body}
              </div>
            ))}
          </>
        )}
      </section>

      <section className="lep-card">
        <h3>Questions to reflect on before your debrief</h3>
        <ol className="lep-list lep-muted">
          {DEBRIEF_QUESTIONS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
        <p className="lep-small">
          These results reflect how you see yourself today. They're a starting point for a development conversation, not a verdict, and they aren't used for hiring
          or promotion decisions.
        </p>
      </section>
    </>
  );
}
