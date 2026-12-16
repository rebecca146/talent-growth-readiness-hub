// Leadership Edge Profile: scoring and interpretation.
// Pure functions only (no React, no Supabase) so the same logic can drive the
// participant report now and the admin/team views in Phase 3.

import { BEHAVIORS, MOTIVATORS, CAPABILITIES, ALL_ITEMS, type Pole, type BehaviorDimension, type Motivator, type Capability } from './lepData';

export type BehaviorKey = BehaviorDimension['key'];
export type MotivatorKey = Motivator['key'];
export type CapabilityKey = Capability['key'];

export interface Profile {
  /** 0–100 per scale; 50 is the midpoint, neither end is better */
  behavior: Record<BehaviorKey, number>;
  /** raw average 1–5 per driver */
  motivators: Record<MotivatorKey, number>;
  /** raw average 1–5 per capability (self-rated frequency) */
  capabilities: Record<CapabilityKey, number>;
}

export type Answers = Record<string, number>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

export function isComplete(answers: Answers) {
  return ALL_ITEMS.every((it) => answers[it.id] >= 1 && answers[it.id] <= 5);
}

/** Turn 59 raw answers (1–5) into a profile. Reverse-scored items are flipped (6 - x). */
export function scoreAnswers(answers: Answers): Profile {
  const behavior = Object.fromEntries(
    BEHAVIORS.map((d, di) => {
      const vals = d.items.map(([, reverse], i) => {
        const x = answers[`b${di}_${i}`];
        return reverse ? 6 - x : x;
      });
      return [d.key, Math.round(((mean(vals) - 1) / 4) * 100)];
    }),
  ) as Profile['behavior'];

  const motivators = Object.fromEntries(
    MOTIVATORS.map((m, mi) => [m.key, round2(mean(m.items.map((_, i) => answers[`m${mi}_${i}`])))]),
  ) as Profile['motivators'];

  const capabilities = Object.fromEntries(
    CAPABILITIES.map((c, ci) => [c.key, round2(mean(c.items.map((_, i) => answers[`c${ci}_${i}`])))]),
  ) as Profile['capabilities'];

  return { behavior, motivators, capabilities };
}

export function pole(v: number): Pole {
  return v >= 60 ? 'high' : v <= 40 ? 'low' : 'mid';
}

/** Style name from the two scales furthest from the midpoint (at least 10 points away). */
export function archetype(behavior: Profile['behavior']) {
  const ranked = BEHAVIORS.map((d) => ({ d, v: behavior[d.key], dist: Math.abs(behavior[d.key] - 50) }))
    .filter((x) => x.dist >= 10)
    .sort((a, b) => b.dist - a.dist);
  if (!ranked.length) return 'Adaptive Generalist';
  return ranked
    .slice(0, 2)
    .map((x) => x.d.labels[pole(x.v)])
    .join(' · ');
}

export interface RankedMotivator {
  motivator: Motivator;
  raw: number;
  /** 4–100, relative to this person's own average (50 = their average) */
  relative: number;
  rank: number;
}

/**
 * Motivators are ranked against the person's own average so that someone who
 * rates everything "Extremely" still gets a meaningful order of priorities.
 */
export function rankMotivators(motivators: Profile['motivators']): RankedMotivator[] {
  const avg = mean(Object.values(motivators));
  return MOTIVATORS.map((m) => ({
    motivator: m,
    raw: motivators[m.key],
    relative: Math.max(4, Math.min(100, Math.round(50 + (motivators[m.key] - avg) * 25))),
    rank: 0,
  }))
    .sort((a, b) => b.raw - a.raw)
    .map((x, i) => ({ ...x, rank: i + 1 }));
}

export type Tone = 'good' | 'mid' | 'warn';

export function capabilityBand(v: number): { label: string; tone: Tone } {
  if (v >= 4.2) return { label: 'Strength', tone: 'good' };
  if (v >= 3.4) return { label: 'Solid', tone: 'mid' };
  return { label: 'Growth priority', tone: 'warn' };
}

export interface WatchOut {
  title: string;
  body: string;
}

/** The two lowest capabilities, plus watch-outs where style and capability interact. */
export function focusAreas(p: Profile) {
  const priorities = CAPABILITIES.map((c) => ({ capability: c, score: p.capabilities[c.key] }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 2);

  const { command, connection, pace, structure } = p.behavior;
  const top3 = rankMotivators(p.motivators)
    .slice(0, 3)
    .map((x) => x.motivator.key);
  const developing = p.capabilities.developing;

  const watchOuts: WatchOut[] = [];
  const add = (cond: boolean, title: string, body: string) => cond && watchOuts.push({ title, body });

  add(pace >= 65 && structure <= 40, 'Your ideas may outrun follow-through', 'With high urgency and a flexible style, you can leave loose ends. Pair each new initiative with a named owner and a check-in date.');
  add(command >= 65 && connection <= 40, 'Your directness may land as abrupt', 'Your direct, reserved style can read as cold to others. Share context and the reason behind a request before you make the ask.');
  add(command <= 35, 'Hard calls may wait too long', 'Your collaborative style is a strength until a decision stalls. Set a deadline for consensus, then make the call.');
  add(structure >= 65 && pace <= 40, 'Waiting for certainty can slow you down', "With high standards and a steady pace, you may hold decisions for more data. Agree up front on what's enough to act.");
  add(connection >= 65 && structure <= 40, 'Strong relationships, details at risk', 'Your energy and rapport may outpace your documentation. Close loops in writing.');
  add(command >= 65 && developing < 3.4, 'Doing instead of developing', 'With a directive style and less time spent developing others, you can become the bottleneck. Hand off one decision you usually keep.');
  add(top3.includes('autonomy') && developing < 3.4, 'Independence may crowd out coaching', "Your strong pull toward autonomy can leave less time for investing in others' growth.");
  add(top3.includes('stability') && pace <= 40, 'Change may feel costly to you', 'With stability as a top driver and a steady pace, change is easier for you when it comes with a clear plan and timeline. Ask for both.');

  return { priorities, watchOuts };
}

// ---------------------------------------------------------------------
// Team / cohort analysis
// ---------------------------------------------------------------------

export interface TeamMember {
  id: string;
  name: string;
  profile: Profile;
}

export interface TeamInsight {
  title: string;
  body: string;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
// "a" or "an" before a word, e.g. "an expressive perspective"
const withArticle = (w: string) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;

/** Plain-language observations about a group of two or more people. */
export function teamInsights(team: TeamMember[]): TeamInsight[] {
  if (team.length < 2) return [];
  const out: TeamInsight[] = [];

  // 1. Behavioral scales where everyone leans the same way, or where the spread is wide
  for (const d of BEHAVIORS) {
    const vals = team.map((t) => t.profile.behavior[d.key]);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min >= 55) {
      out.push({
        title: `Everyone leans ${d.labels.high.toLowerCase()} on ${d.name}`,
        body: `Shared blind spot: ${lowerFirst(d.text.high.blindSpot ?? d.text.high.overused)} Bring in ${withArticle(d.labels.low.toLowerCase())} perspective on purpose.`,
      });
    } else if (max <= 45) {
      out.push({
        title: `Everyone leans ${d.labels.low.toLowerCase()} on ${d.name}`,
        body: `Shared blind spot: ${lowerFirst(d.text.low.blindSpot ?? d.text.low.overused)} Bring in ${withArticle(d.labels.high.toLowerCase())} perspective on purpose.`,
      });
    } else if (max - min >= 45) {
      out.push({
        title: `Wide range on ${d.name} (${min} to ${max})`,
        body: `A source of both friction and balance. Agree on team norms for ${lowerFirst(d.what).replace(/\.$/, '')}.`,
      });
    }
  }

  // 2. Lowest team-average capabilities
  const capAvg = CAPABILITIES.map((c) => ({ c, avg: mean(team.map((t) => t.profile.capabilities[c.key])) })).sort((a, b) => a.avg - b.avg);
  out.push({
    title: `Team development priority: ${capAvg[0].c.name}`,
    body: `Lowest team average (${capAvg[0].avg.toFixed(1)}), followed by ${capAvg[1].c.name} (${capAvg[1].avg.toFixed(1)}). Good candidates for a group workshop.`,
  });

  // 3. Most common top-three driver
  const topCounts = MOTIVATORS.map((m) => ({
    m,
    n: team.filter((t) =>
      rankMotivators(t.profile.motivators)
        .slice(0, 3)
        .some((x) => x.motivator.key === m.key),
    ).length,
  })).sort((a, b) => b.n - a.n);
  out.push({
    title: `Most shared driver: ${topCounts[0].m.name}`,
    body: `In the top three for ${topCounts[0].n} of ${team.length}. ${topCounts[0].m.coachTip}`,
  });

  // 4. Big gaps in a capability: pair the strongest with the person who rated lowest
  for (const c of CAPABILITIES) {
    const sorted = [...team].sort((a, b) => a.profile.capabilities[c.key] - b.profile.capabilities[c.key]);
    const lo = sorted[0];
    const hi = sorted[sorted.length - 1];
    if (hi.profile.capabilities[c.key] - lo.profile.capabilities[c.key] >= 1.4) {
      out.push({
        title: `Peer coaching opportunity in ${c.name}`,
        body: `${hi.name} rates ${hi.profile.capabilities[c.key].toFixed(1)} and ${lo.name} rates ${lo.profile.capabilities[c.key].toFixed(1)}. Consider pairing them.`,
      });
    }
  }

  return out;
}

export function teamAverage(team: TeamMember[], key: CapabilityKey) {
  return mean(team.map((t) => t.profile.capabilities[key]));
}
