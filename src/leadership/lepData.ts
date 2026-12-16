// Leadership Edge Profile: framework content.
// Three layers: behavioral style (4 bipolar scales), motivational drivers (7),
// and leadership capabilities (6). All statements are original to ATE.
//
// IMPORTANT: if you change, add, or reorder any statement, bump
// INSTRUMENT_VERSION so results from different versions aren't mixed
// when comparing scores or checking reliability.

export const INSTRUMENT_VERSION = 'lep-1.0';

export type Pole = 'low' | 'mid' | 'high';

// Report text for one end of a behavior scale. strengths, overused and stretch
// appear in the participant's own report, so they speak to the reader as "you".
// blindSpot is coach-facing wording used in the team view (high and low only).
export interface PoleText {
  strengths: string;
  overused: string;
  stretch: string;
  blindSpot?: string;
}

export interface BehaviorDimension {
  key: 'command' | 'connection' | 'pace' | 'structure';
  name: string;
  what: string;
  labels: Record<Pole, string>;
  /** [statement, reverseScored] */
  items: [string, boolean][];
  text: Record<Pole, PoleText>;
}

export interface Motivator {
  key: 'achievement' | 'autonomy' | 'influence' | 'mastery' | 'stability' | 'purpose' | 'connection';
  name: string;
  items: string[];
  /** Participant voice: what helps you do your best work. */
  fuels: string;
  /** Participant voice: what can drain you. */
  drain: string;
  /** Coach/manager voice: how to engage someone with this driver (team view). */
  coachTip: string;
}

export interface Capability {
  key: 'strategic' | 'decisive' | 'developing' | 'influence' | 'execution' | 'selfAwareness';
  name: string;
  items: string[];
  actions: string[];
  question: string;
}

export const BEHAVIORS: BehaviorDimension[] = [
  {
    key: 'command',
    name: 'Command',
    what: 'How you drive outcomes, make calls, and handle disagreement.',
    labels: { low: 'Collaborative', mid: 'Adaptive', high: 'Directive' },
    items: [
      ['I take charge when a group lacks direction.', false],
      ["I'm comfortable challenging a senior leader's idea in the moment.", false],
      ['I prefer to reach agreement before pushing a decision forward.', true],
      ["I'd rather make a call and adjust than wait for full buy-in.", false],
      ['I tend to soften my position to keep the peace.', true],
    ],
    text: {
      high: {
        strengths: 'You move groups to decisions, handle conflict comfortably, and are clear about what you expect.',
        overused: 'You can overrun quieter voices or decide before others are bought in.',
        blindSpot: 'Can overrun quieter voices or decide before others are bought in.',
        stretch: 'Ask two questions before offering your view in meetings this month.',
      },
      low: {
        strengths: 'You build buy-in, create psychological safety, and bring others into decisions.',
        overused: 'You may delay hard calls or soften feedback until it loses its point.',
        blindSpot: 'May delay hard calls or soften feedback until it loses its point.',
        stretch: 'Lead with your recommendation, then invite challenge.',
      },
      mid: {
        strengths: 'You shift between leading from the front and building consensus as the situation needs.',
        overused: "Others may not always know which mode you're in.",
        stretch: "Say whether you're deciding, consulting, or delegating before each discussion.",
      },
    },
  },
  {
    key: 'connection',
    name: 'Connection',
    what: 'How you communicate, build relationships, and persuade.',
    labels: { low: 'Reserved', mid: 'Balanced', high: 'Expressive' },
    items: [
      ['I get energy from meeting new people and building my network.', false],
      ['I think out loud and enjoy brainstorming with others.', false],
      ['I prefer to prepare my thoughts in writing before sharing them.', true],
      ['People warm up to me quickly.', false],
      ['Long stretches of independent, heads-down work suit me best.', true],
    ],
    text: {
      high: {
        strengths: 'You build rapport fast, energize teams, and persuade through relationships.',
        overused: 'You may talk through ideas others need to see in writing, and you can overcommit.',
        blindSpot: 'Can talk through ideas others need to see written down, and may overcommit.',
        stretch: 'Follow key conversations with a two-line written recap.',
      },
      low: {
        strengths: 'You communicate thoughtfully and precisely, listen well, and stay focused.',
        overused: 'Your visibility and influence can lag behind what you actually contribute.',
        blindSpot: 'Visibility and influence can lag behind actual contribution.',
        stretch: "Share one work-in-progress idea each week before it's polished.",
      },
      mid: {
        strengths: 'You read the room and move between social energy and focused work.',
        overused: 'You may default to whichever mode is easier instead of what the moment needs.',
        stretch: 'Before key meetings, decide whether to lead the energy or hold back and listen.',
      },
    },
  },
  {
    key: 'pace',
    name: 'Pace',
    what: 'Your preferred speed, appetite for change, and tolerance for routine.',
    labels: { low: 'Steady', mid: 'Measured', high: 'Urgent' },
    items: [
      ['I get restless when work becomes routine.', false],
      ["I'm comfortable juggling priorities that shift week to week.", false],
      ['I do my best work when I can finish one thing before starting the next.', true],
      ["I push for quick action, even when the path isn't fully clear.", false],
      ['Frequent changes in direction drain me.', true],
    ],
    text: {
      high: {
        strengths: 'You create momentum, thrive in change, and act quickly.',
        overused: 'You can start more than your team can finish and leave others with change fatigue.',
        blindSpot: 'Can start more than the team can finish and cause change fatigue in others.',
        stretch: 'Before launching a new priority, name what stops.',
      },
      low: {
        strengths: "You're consistent and dependable. You see work through and steady others during change.",
        overused: 'You may slow necessary change or stay too long in deliberation.',
        blindSpot: 'May slow necessary change or stay too long in deliberation.',
        stretch: 'Set a decision deadline when you start evaluating options.',
      },
      mid: {
        strengths: 'You balance momentum with follow-through.',
        overused: 'You may not push hard enough in a crisis or hold steady enough in chaos.',
        stretch: 'Notice which way pressure pulls you and decide on purpose.',
      },
    },
  },
  {
    key: 'structure',
    name: 'Structure',
    what: 'Your relationship with detail, process, rules, and quality standards.',
    labels: { low: 'Flexible', mid: 'Pragmatic', high: 'Precise' },
    items: [
      ['I notice errors and inconsistencies that others miss.', false],
      ['I like clear processes, standards, and defined expectations.', false],
      ["I'm comfortable acting on a rough plan and filling in details later.", true],
      ['I double-check my work before I hand it off.', false],
      ['Rules and procedures often slow good people down.', true],
    ],
    text: {
      high: {
        strengths: 'You hold high standards and build reliable systems that cut risk and rework.',
        overused: 'You can over-manage details or slow down waiting for certainty.',
        blindSpot: 'Can over-manage details or slow down waiting for certainty.',
        stretch: "Agree on what 'good enough' means with your team before work starts.",
      },
      low: {
        strengths: "You're comfortable with ambiguity, improvise well, and see the big picture.",
        overused: 'Details and handoffs can slip, and others may not get the clarity they need.',
        blindSpot: 'Details and handoffs can slip, and others may lack clarity.',
        stretch: 'Partner with a detail-minded colleague on handoffs and write decisions down.',
      },
      mid: {
        strengths: "You apply structure where it matters and flex where it doesn't.",
        overused: 'Your standards may shift with your mood or workload.',
        stretch: 'Name the two or three non-negotiable standards for your team.',
      },
    },
  },
];

export const MOTIVATORS: Motivator[] = [
  {
    key: 'achievement',
    name: 'Achievement',
    items: ['Hitting an ambitious goal I set for myself.', 'Seeing clear, measurable results from my work.', 'Outperforming a target or a competitor.'],
    fuels: 'You do your best work with stretch targets and visible progress. Ask for clear goals and a way to track your wins.',
    drain: 'Vague goals with no way to see your progress.',
    coachTip: 'Set stretch targets and keep progress visible. Celebrate wins with numbers.',
  },
  {
    key: 'autonomy',
    name: 'Autonomy',
    items: ['Deciding for myself how to get the work done.', 'Working with minimal check-ins or approvals.', 'Owning my own schedule and priorities.'],
    fuels: 'You thrive when you agree on the outcome and then own how you get there.',
    drain: 'Close oversight and needing approval on small things.',
    coachTip: 'Agree on outcomes, then step back from the how.',
  },
  {
    key: 'influence',
    name: 'Influence',
    items: ['Shaping decisions that affect the wider organization.', 'Being in the room where strategy is set.', 'Having my ideas recognized and adopted.'],
    fuels: "You're energized by a seat where decisions get made and a visible initiative to own.",
    drain: "Hearing about decisions after they're made.",
    coachTip: 'Include them in decision forums and give them a visible initiative to own.',
  },
  {
    key: 'mastery',
    name: 'Mastery',
    items: ['Learning a new skill or field from scratch.', 'Becoming the go-to expert in something.', 'Solving a complex problem nobody has cracked yet.'],
    fuels: 'You light up with complex problems, room to learn, and work that builds deep expertise.',
    drain: 'Repetitive work with nothing new to learn.',
    coachTip: 'Offer complex problems, learning budget, and expert-level projects.',
  },
  {
    key: 'stability',
    name: 'Stability',
    items: ["Knowing clearly what's expected of me.", 'Having a predictable path and steady role.', 'Working in an environment without sudden surprises.'],
    fuels: "You're at your best with clear expectations, realistic timelines, and early notice of what's changing and why.",
    drain: 'Sudden pivots and unclear roles.',
    coachTip: "Be clear about expectations, timelines, and what's changing and why.",
  },
  {
    key: 'purpose',
    name: 'Purpose',
    items: ['Knowing my work makes a real difference for people.', 'Working for a mission I believe in.', 'Making choices that match my personal values.'],
    fuels: "You're fueled by seeing how your work connects to the mission and the people it serves.",
    drain: 'Work that feels disconnected from its impact.',
    coachTip: 'Connect each assignment to the mission and the people it serves.',
  },
  {
    key: 'connection',
    name: 'Connection',
    items: ['Being part of a close, trusting team.', 'Collaborating with people I enjoy.', 'Feeling that I belong where I work.'],
    fuels: 'You do your best work on a close, trusting team with real time to collaborate.',
    drain: 'Working in isolation or amid constant conflict.',
    coachTip: 'Build in team time and collaborative projects. Protect trust.',
  },
];

export const CAPABILITIES: Capability[] = [
  {
    key: 'strategic',
    name: 'Strategic Thinking',
    items: [
      "I connect my team's work to where the organization is heading in the next 1–3 years.",
      'I set aside time to think about trends and risks beyond this quarter.',
      'I can explain the reasoning behind our priorities without pointing to my boss.',
    ],
    actions: [
      'Block 60 minutes every other week for thinking beyond this quarter.',
      "Ask your manager what concerns them most and connect it to your team's plan.",
      'Rewrite your team\'s priorities as three "because" statements.',
    ],
    question: "What will your team need to be great at 18 months from now that it isn't today?",
  },
  {
    key: 'decisive',
    name: 'Decisive Judgment',
    items: ['I make timely decisions with incomplete information.', 'I name the trade-offs openly when I make a call.', "I revisit and own decisions that didn't work out."],
    actions: [
      "Use a 70% rule: decide when you have about 70% of the information you'd like.",
      'Write down the trade-off before each significant decision.',
      'Run a 15-minute after-action review on one decision each month.',
    ],
    question: 'Which decision are you sitting on right now, and what is waiting costing?',
  },
  {
    key: 'developing',
    name: 'Developing Others',
    items: [
      'I hold development conversations that are separate from status updates.',
      'I delegate stretch work even when I could do it faster myself.',
      'I give specific, timely feedback, both positive and corrective.',
    ],
    actions: [
      'Hold a monthly career conversation with each direct report, separate from 1:1s.',
      "Delegate one task you're best at to someone who would grow from it.",
      'Use situation, behavior, impact (SBI) for every piece of feedback this week.',
    ],
    question: 'Who on your team is ready for more, and what are you holding onto?',
  },
  {
    key: 'influence',
    name: 'Influence & Communication',
    items: ['I tailor my message to what each audience cares about.', 'I build support for ideas before I need it.', 'I listen to understand before I respond.'],
    actions: [
      'Map stakeholders for your next proposal and note what each one cares about.',
      'Meet with two key stakeholders before any big ask.',
      'In your next three hard conversations, summarize the other view before responding.',
    ],
    question: "Whose support will you need in six months that you haven't invested in yet?",
  },
  {
    key: 'execution',
    name: 'Execution & Accountability',
    items: ['I turn goals into clear owners, milestones, and measures.', 'I follow up on commitments without needing a reminder.', 'I address missed expectations directly and early.'],
    actions: ['Give every action item a single owner and a date.', 'Run a 15-minute weekly commitments review with your team.', 'Address any missed expectation within 48 hours.'],
    question: 'Where is accountability unclear on your team today?',
  },
  {
    key: 'selfAwareness',
    name: 'Self-Awareness & Composure',
    items: ['I stay calm and clear-headed under pressure.', 'I actively ask for feedback on my own leadership.', 'I notice how my stress and mood affect my team.'],
    actions: [
      'Ask three people: "What\'s one thing I could do differently as a leader?"',
      'Learn your early stress signals and pause before responding when they show up.',
      "End each day with a two-minute reflection: what went well, what you'd change.",
    ],
    question: 'How does your team experience you on your hardest day?',
  },
];

export const SCALES = {
  behavior: ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'],
  motivator: ['Not at all', 'A little', 'Somewhat', 'Very', 'Extremely'],
  capability: ['Rarely', 'Sometimes', 'Often', 'Usually', 'Almost always'],
} as const;

export type ScaleKey = keyof typeof SCALES;

export interface Item {
  id: string;
  text: string;
}

// Item ids are stable keys saved in the database: b{dim}_{i}, m{mot}_{i}, c{cap}_{i}.
// Behavior statements are interleaved across dimensions so they don't cluster.
export const BEHAVIOR_ITEMS: Item[] = [0, 1, 2, 3, 4].flatMap((i) => BEHAVIORS.map((d, di) => ({ id: `b${di}_${i}`, text: d.items[i][0] })));
export const MOTIVATOR_ITEMS: Item[] = [0, 1, 2].flatMap((i) => MOTIVATORS.map((m, mi) => ({ id: `m${mi}_${i}`, text: m.items[i] })));
export const CAPABILITY_ITEMS: Item[] = CAPABILITIES.flatMap((c, ci) => c.items.map((text, i) => ({ id: `c${ci}_${i}`, text })));
export const ALL_ITEMS: Item[] = [...BEHAVIOR_ITEMS, ...MOTIVATOR_ITEMS, ...CAPABILITY_ITEMS];
