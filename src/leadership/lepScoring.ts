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

  add(pace >= 65 && structure <= 40, 'Ideas may outrun follow-through', 'High urgency with a flexible style can leave loose ends. Pair new initiatives with a named owner and a check-in date.');
  add(command >= 65 && connection <= 40, 'Directness may land as abrupt', 'A direct, reserved style can read as cold. Add context and the reason behind a request before the ask.');
  add(command <= 35, 'Hard calls may wait too long', 'A collaborative style is a strength until a decision stalls. Set a deadline for consensus, then decide.');
  add(structure >= 65 && pace <= 40, 'Certainty can slow decisions', "High standards with a steady pace may hold decisions for more data. Agree on what's enough to act.");
  add(connection >= 65 && structure <= 40, 'Relationships strong, details at risk', 'Energy and rapport may outpace documentation. Close loops in writing.');
  add(command >= 65 && developing < 3.4, 'Doing instead of developing', 'A directive style and low delegation together often mean the leader becomes the bottleneck.');
  add(top3.includes('autonomy') && developing < 3.4, 'Independence may crowd out coaching', "A strong pull toward autonomy can mean less time invested in others' growth.");
  add(top3.includes('stability') && pace <= 40, 'Change may feel costly', 'Stability as a top driver with a steady pace means change initiatives need clear plans and timelines to stay energizing.');

  return { priorities, watchOuts };
}
