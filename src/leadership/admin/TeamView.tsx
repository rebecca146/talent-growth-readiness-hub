// Team / cohort view: where each person sits on the four style scales,
// plain-language insights, driver ranks, and capability ratings side by side.

import { BEHAVIORS, CAPABILITIES, MOTIVATORS } from '../lepData';
import { capabilityBand, rankMotivators, teamAverage, teamInsights, type TeamMember } from '../lepScoring';

const initials =(name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export default function TeamView({ team, onOpen }: { team: TeamMember[]; onOpen: (id: string) => void }) {
  if (team.length < 2) {
    return (
      <section className="lep-card">
        <p className="lep-muted">The team view needs at least two completed responses in this group.</p>
      </section>
    );
  }

  const insights = teamInsights(team);
  const ranks = team.map((t) => {
    const byKey: Record<string, number> = {};
    rankMotivators(t.profile.motivators).forEach((m) => (byKey[m.motivator.key] = m.rank));
    return byKey;
  });

  return (
    <>
      {/* ---------- Behavioral spread ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Behavioral spread</p>
          <h2>Where each person sits</h2>
        </div>
        <div className="lep-roster">
          {team.map((t) => (
            <button key={t.id} type="button" className="lep-person" onClick={() => onOpen(t.id)}>
              <i>{initials(t.name)}</i>
              {t.name}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 18 }}>
          {BEHAVIORS.map((d) => {
            const avg = Math.round(team.reduce((a, t) => a + t.profile.behavior[d.key], 0) / team.length);
            // Stagger people who sit close together into up to three lanes so initials don't overlap
            let lastV = -99;
            let lane = 0;
            const placed = [...team]
              .sort((a, b) => a.profile.behavior[d.key] - b.profile.behavior[d.key])
              .map((t) => {
                const v = t.profile.behavior[d.key];
                lane = v - lastV < 7 ? (lane + 1) % 3 : 0;
                lastV = v;
                return { t, v, lane };
              });
            return (
              <div key={d.key} style={{ display: 'grid', gap: 6 }}>
                <div className="lep-dimhead">
                  <h3>{d.name}</h3>
                  <span className="lep-small">Team average {avg}</span>
                </div>
                <div className="lep-track team">
                  <div className="bar" />
                  <div className="mid" />
                  {placed.map(({ t, v, lane: l }) => (
                    <span key={t.id} className="lep-pdot" style={{ left: `${v}%`, top: l * 12 }} title={`${t.name}: ${v}`}>
                      {initials(t.name)}
                    </span>
                  ))}
                </div>
                <div className="lep-poles">
                  <span>{d.labels.low}</span>
                  <span>{d.labels.high}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- Insights ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">What to act on</p>
          <h2>Team insights</h2>
        </div>
        <ul className="lep-insights">
          {insights.map((x) => (
            <li key={x.title}>
              <strong>{x.title}</strong>
              <span>{x.body}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- Drivers ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Motivational drivers</p>
          <h2>Driver rank by person</h2>
        </div>
        <p className="lep-small">1 is each person's strongest driver. Top three are highlighted.</p>
        <div className="lep-scroll">
          <table className="lep-table">
            <thead>
              <tr>
                <th>Person</th>
                {MOTIVATORS.map((m) => (
                  <th key={m.key}>{m.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {team.map((t, i) => (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  {MOTIVATORS.map((m) => (
                    <td key={m.key} className={ranks[i][m.key] <= 3 ? 'hi' : ''}>
                      {ranks[i][m.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------- Capabilities ---------- */}
      <section className="lep-card">
        <div>
          <p className="lep-eyebrow">Leadership capabilities</p>
          <h2>Capability ratings</h2>
        </div>
        <p className="lep-small">Self-rated, 1 to 5. Growth priorities (below 3.4) are highlighted.</p>
        <div className="lep-scroll">
          <table className="lep-table">
            <thead>
              <tr>
                <th>Capability</th>
                {team.map((t) => (
                  <th key={t.id} title={t.name}>
                    {initials(t.name)}
                  </th>
                ))}
                <th>Team</th>
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((c) => (
                <tr key={c.key}>
                  <td>{c.name}</td>
                  {team.map((t) => {
                    const v = t.profile.capabilities[c.key];
                    return (
                      <td key={t.id} className={`band-${capabilityBand(v).tone}`}>
                        {v.toFixed(1)}
                      </td>
                    );
                  })}
                  <td className="avg">{teamAverage(team, c.key).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
