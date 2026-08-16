/**
 * content.js — the protocol itself, in data form.
 *
 * Text is transcribed from The Odysseus Protocol v2 and left in the author's
 * own words wherever it appears in the UI. Where the app adds a prompt of its
 * own it is marked `appPrompt`, so the source is never silently rewritten.
 */

export const ONE_RULE =
  'Do not optimize for appearing clever. Optimize for achieving the objective.';

export const DOMAINS = [
  { id: 'work', label: 'Work' },
  { id: 'money', label: 'Money' },
  { id: 'body', label: 'Body' },
  { id: 'family', label: 'Marriage / family' },
  { id: 'intellectual', label: 'Intellectual achievement' },
];

/* ------------------------------------------------- Layer A: the constants */

/**
 * The Architecture section calls Layer A "six things that happen every single
 * day"; the table lists eight. The table is operative. Items 1–5 are the
 * in-the-world constants, 6–8 the daily record — grouped that way in the UI so
 * the "six" reading still stands.
 */
export const CONSTANTS = [
  {
    id: 'mast',
    n: 1,
    name: 'The mast',
    time: '3 min',
    group: 'field',
    text: 'Before the day starts, one binding rule, written. Not "be patient" — "I do not interrupt in the Frühbesprechung." Binary at day\'s end.',
    placeholder: 'I do not interrupt in the Frühbesprechung.',
  },
  {
    id: 'pause',
    n: 2,
    name: '10 seconds in the room, 90 seconds out of it',
    time: '0',
    group: 'field',
    text: 'Anything that irritates, challenges or flatters you: ten seconds before you speak. Urges you can walk away from: ninety. Log wins and losses.',
  },
  {
    id: 'noPreamble',
    n: 3,
    name: 'No preamble',
    time: '0',
    group: 'field',
    text: 'Once a day, in a real situation, the conclusion goes in the first sentence. No "ich wollte nur kurz."',
  },
  {
    id: 'beggar',
    n: 4,
    name: 'The beggar',
    time: '0',
    group: 'field',
    text: 'One conversation where you volunteer nothing about yourself unless asked. Only questions. Notice how long people go without asking.',
  },
  {
    id: 'dread',
    n: 5,
    name: 'The small dread',
    time: 'varies',
    group: 'field',
    text: 'The moment you notice avoidance, ten-minute clock. The call, the email, the correction you owe someone.',
  },
  {
    id: 'book',
    n: 6,
    name: 'One book of the Odyssey',
    time: '25–35 min',
    group: 'record',
    text: '24 books, 28 days, four rest days built in.',
  },
  {
    id: 'memo',
    n: 7,
    name: 'Voice memo',
    time: '5 min',
    group: 'record',
    text: 'One unscripted minute, listened to once, deleted. From Day 8, alternate with Armenian.',
  },
  {
    id: 'log',
    n: 8,
    name: 'The log',
    time: '5 min',
    group: 'record',
    text: "If it takes more than five minutes you're journaling, not training.",
  },
];

export const EXISTING_TRAINING = 'Existing training stays: strength 3×, Zone 2.';

/* ------------------------------------------------- Layer B: the 12 drills */

export const DRILLS = [
  {
    id: 1,
    name: 'Three paths',
    text: 'For one real problem: direct, indirect, and weird. Choose by least force required, not by most impressive. Odysseus never tries to out-muscle the Cyclops.',
    doneWhen: 'Three written options and one chosen.',
    fields: [
      { id: 'problem', label: 'The problem', type: 'line' },
      { id: 'direct', label: 'Direct', type: 'text' },
      { id: 'indirect', label: 'Indirect', type: 'text' },
      { id: 'weird', label: 'Weird', type: 'text' },
      { id: 'chosen', label: 'Chosen — and the force it requires', type: 'text' },
    ],
  },
  {
    id: 2,
    name: 'Polyphemus audit',
    text: 'Where in the last week did you already have the win and kept talking? The boast at the cave mouth costs him ten years and every man he commands.',
    doneWhen: 'One instance named and one live conversation ended early.',
    witnessed: true,
    fields: [
      { id: 'instance', label: 'Where you had won and kept talking', type: 'text' },
      { id: 'endedEarly', label: 'The conversation you ended early today', type: 'line' },
    ],
  },
  {
    id: 3,
    name: 'Incentive map',
    text: 'One person you deal with. What do they want, what are they afraid of, what earns their respect, what threatens their standing, what can you offer? Model, don\'t moralize.',
    warning: 'Never a patient.',
    doneWhen: 'Written, and one thing you do differently tomorrow.',
    fields: [
      { id: 'who', label: 'Who (initials are enough)', type: 'line' },
      { id: 'wants', label: 'What they want', type: 'text' },
      { id: 'fears', label: 'What they are afraid of', type: 'text' },
      { id: 'respect', label: 'What earns their respect', type: 'text' },
      { id: 'standing', label: 'What threatens their standing', type: 'text' },
      { id: 'offer', label: 'What you can offer', type: 'text' },
      { id: 'differently', label: 'One thing you do differently tomorrow', type: 'line' },
    ],
  },
  {
    id: 4,
    name: 'And then what — five deep',
    text: 'One meaningful decision. Ask "and then what?" five times. You\'re training chains instead of events.',
    fields: [
      { id: 'decision', label: 'The decision', type: 'line' },
      { id: 'step1', label: 'And then what? (1)', type: 'line' },
      { id: 'step2', label: 'And then what? (2)', type: 'line' },
      { id: 'step3', label: 'And then what? (3)', type: 'line' },
      { id: 'step4', label: 'And then what? (4)', type: 'line' },
      { id: 'step5', label: 'And then what? (5)', type: 'line' },
    ],
  },
  {
    id: 5,
    name: 'Status calibration',
    text: 'One interaction with someone above you, one with someone below you, deliberately matched: same voice, same posture, same directness. Excess deference and excess dominance are the same tell. In a Klinik hierarchy this is worth more than most of this document.',
    witnessed: true,
    fields: [
      { id: 'above', label: 'Above you — who, and how you spoke', type: 'text' },
      { id: 'below', label: 'Below you — who, and how you spoke', type: 'text' },
      { id: 'gap', label: 'Where the two differed', type: 'text' },
    ],
  },
  {
    id: 6,
    name: 'Controlled disagreement',
    text: "One real disagreement, delivered as: I agree with X; where the reasoning changes for me is Y. The goal isn't politeness, it's keeping the other person's thinking switched on.",
    witnessed: true,
    fields: [
      { id: 'with', label: 'With whom', type: 'line' },
      { id: 'agree', label: 'I agree with…', type: 'text' },
      { id: 'diverge', label: 'Where the reasoning changes for me…', type: 'text' },
      { id: 'stayedOn', label: 'Did their thinking stay switched on?', type: 'text' },
    ],
  },
  {
    id: 7,
    name: 'Red team',
    text: "Twenty minutes constructing the strongest case that a belief you hold firmly is wrong. Written. If you can't build it, you don't understand the issue.",
    fields: [
      { id: 'belief', label: 'The belief', type: 'line' },
      { id: 'case', label: 'The strongest case against it', type: 'long' },
      { id: 'moved', label: 'Did anything move?', type: 'line' },
    ],
  },
  {
    id: 8,
    name: 'Find the asymmetry',
    text: 'One stuck situation: which advantage am I not using — information, time, patience, optionality, a relationship? Then use it the same day.',
    fields: [
      { id: 'stuck', label: 'The stuck situation', type: 'line' },
      { id: 'advantage', label: 'The advantage you are not using', type: 'text' },
      { id: 'used', label: 'How you used it today', type: 'text' },
    ],
  },
  {
    id: 9,
    name: 'Discovery conversation',
    text: 'One conversation whose objective is to find something out rather than to impress. What makes you think that? What would change your mind? What do people usually get wrong about this?',
    witnessed: true,
    fields: [
      { id: 'with', label: 'With whom', type: 'line' },
      { id: 'found', label: 'What you found out', type: 'text' },
      { id: 'resisted', label: 'What you wanted to say and did not', type: 'text' },
    ],
  },
  {
    id: 10,
    name: 'Pre-mortem',
    text: "One live commitment — the dissertation first. It's six months later and it stalled. Three reasons. Remove one this week.",
    fields: [
      { id: 'commitment', label: 'The commitment', type: 'line' },
      { id: 'reason1', label: 'It stalled because… (1)', type: 'line' },
      { id: 'reason2', label: 'It stalled because… (2)', type: 'line' },
      { id: 'reason3', label: 'It stalled because… (3)', type: 'line' },
      { id: 'removing', label: 'The one you remove this week', type: 'line' },
    ],
  },
  {
    id: 11,
    name: 'Improvisation constraint',
    text: 'Do an ordinary task with fewer resources than normal: no GPS, half the usual time, no car, no tools. Constraint forces invention. In Yerevan this is trivially easy to arrange and much more interesting.',
    fields: [
      { id: 'task', label: 'The task', type: 'line' },
      { id: 'removed', label: 'What you removed', type: 'line' },
      { id: 'invented', label: 'What you had to invent', type: 'text' },
    ],
  },
  {
    id: 12,
    name: 'Crisis rehearsal — five minutes',
    text: 'Pick one: phone gone in Yerevan, wallet stolen, night shift with the system down, flight cancelled. Write the first three moves. Speed without panic is trainable; it is not innate.',
    fields: [
      { id: 'scenario', label: 'The scenario', type: 'line' },
      { id: 'move1', label: 'First move', type: 'line' },
      { id: 'move2', label: 'Second move', type: 'line' },
      { id: 'move3', label: 'Third move', type: 'line' },
    ],
  },
];

export const drill = (id) => DRILLS.find((d) => d.id === id);

/* -------------------------------------------------- Layer C: the 4 trials */

export const TRIALS = [
  {
    n: 1,
    day: 7,
    name: 'Failure in front of witnesses',
    text: 'Sparring or grappling is the honest choice; physical courage needs an opponent who resists. A long open-water swim is second best.',
    fields: [
      { id: 'what', label: 'What you did', type: 'line' },
      { id: 'wentBadly', label: 'How it went badly', type: 'text' },
    ],
    review: {
      title: 'Then the week-1 review',
      prompts: [
        { id: 'argument', label: 'One unnecessary argument', seed: 'force' },
        { id: 'disclosure', label: 'One premature disclosure', seed: 'polyphemus' },
        { id: 'reaction', label: 'One emotional reaction', seed: null },
        { id: 'waiting', label: 'One situation where waiting improved your position', seed: null },
      ],
    },
  },
  {
    n: 2,
    day: 11,
    name: 'The Horse',
    text: 'Actually implement one non-obvious solution to something stuck, before you fly. Not planned — done.',
    fallback: {
      title: 'If nothing qualifies, run a real negotiation instead',
      text: 'A real negotiation (appointment, workload, purchase) with your target, your walk-away point, their incentive and your alternative written down beforehand.',
      lockNote: 'These four lock when you mark the negotiation started. A walk-away point you can edit afterwards is not one.',
      fields: [
        { id: 'target', label: 'Your target', type: 'line' },
        { id: 'walkAway', label: 'Your walk-away point', type: 'line' },
        { id: 'theirIncentive', label: 'Their incentive', type: 'line' },
        { id: 'alternative', label: 'Your alternative', type: 'line' },
      ],
      outcome: [
        { id: 'result', label: 'What actually happened', type: 'text' },
        { id: 'heldWalkAway', label: 'Did you hold your walk-away point?', type: 'binary' },
      ],
    },
    fields: [
      { id: 'stuck', label: 'What was stuck', type: 'line' },
      { id: 'solution', label: 'The non-obvious solution you implemented', type: 'text' },
      { id: 'done', label: 'Done, not planned', type: 'binary' },
    ],
  },
  {
    n: 3,
    day: 20,
    name: 'Phaeacia — the toast',
    text: 'The toast. Armenian, no notes, and no apology for your Armenian in the opening line — the apology is the tell that you don\'t think you\'ve earned the room. Four books of the poem are one man talking his way out of a foreign court and into a ship home.',
    structure: [
      { id: 'situation', label: 'Situation' },
      { id: 'obstacle', label: 'Obstacle' },
      { id: 'decision', label: 'Decision' },
      { id: 'consequence', label: 'Consequence' },
    ],
    after: [
      { id: 'delivered', label: 'Delivered, in Armenian, without notes', type: 'binary' },
      { id: 'apologised', label: 'Did you apologise for your Armenian in the opening line?', type: 'binary', invert: true },
      { id: 'room', label: 'What the room did', type: 'text' },
    ],
  },
  {
    n: 4,
    day: 26,
    name: 'The mountain',
    text: 'Aragats from Kari Lake is a serious but non-technical day; weather turns fast above 3,500 m and the north summit is a real scramble, so check conditions and tell someone your route. Anything that leaves you alone, cold, and further from the car than is comfortable qualifies.',
    gate: {
      title: 'Before you leave',
      items: [
        { id: 'weather', label: 'Conditions checked — weather turns fast above 3,500 m' },
        { id: 'route', label: 'Route told to a named person', requiresName: true },
        { id: 'scramble', label: 'North summit is a real scramble — acknowledged' },
      ],
    },
    bonus: 'If a confused group situation arises anywhere on the trip, that\'s the bonus: be the person who says here\'s what we know, here\'s what we don\'t, here\'s what I suggest.',
    fields: [
      { id: 'where', label: 'Where you went', type: 'line' },
      { id: 'cold', label: 'Alone, cold, further from the car than was comfortable', type: 'binary' },
      { id: 'account', label: 'What happened', type: 'text' },
    ],
  },
];

export const trial = (n) => TRIALS.find((t) => t.n === n);

/* --------------------------------------------------------- Day 1 — setup */

export const SETUP = {
  ithaca: {
    title: 'Ithaca',
    text: 'Five domains — work, money, body, marriage/family, intellectual achievement. One sentence each, five years out. Then one honest line: which of my current weekly behaviours actually move these?',
    honestLine: 'Which of my current weekly behaviours actually move these?',
  },
  fears: {
    title: 'The fear inventory',
    text: 'Ten things you avoid. Rank by the cost of continuing to avoid them, not by how frightening they are. The top three are the real protocol.',
    count: 10,
  },
  sirens: {
    title: 'The sirens',
    text: 'Name three specific temptations that reliably beat you. For each, write the binding — not the intention. Screentime cap enforced by configuration. Phone out of the bedroom. Whatever it is, it must work without your cooperation on a bad day.',
    count: 3,
  },
  baseline: {
    title: 'Baseline',
    text: 'Record one unscripted minute of yourself explaining your dissertation to a non-scientist. Keep it. You will listen to it again on Day 30.',
  },
};

/* ---------------------------------------------------------- the log lines */

export const LOG_FIELDS = [
  { id: 'roomRead', label: 'Read the room', hint: 'what did they want, what were they protecting', type: 'text', lines: 2 },
  { id: 'polyphemus', label: 'Polyphemus line', hint: 'where had I already won and kept talking?', type: 'text' },
  { id: 'force', label: 'Force line', hint: 'where did I use force today where guile would have done?', type: 'text' },
];

/* ------------------------------------------------------ Day 29 — the loop */

export const ODYSSEUS_DAY = {
  title: 'Odysseus Day',
  text: 'For one full day, before anything consequential:',
  sequence: [
    { id: 'observe', label: 'Observe', hint: 'what is actually in front of you' },
    { id: 'objective', label: 'Objective', hint: 'what outcome are you producing' },
    { id: 'incentives', label: 'Incentives', hint: 'what does each party want and fear' },
    { id: 'options', label: 'Options', hint: 'direct, indirect, weird' },
    { id: 'secondOrder', label: 'Second-order', hint: 'and then what' },
    { id: 'act', label: 'Act', hint: 'what you did' },
  ],
  instead: 'Instead of: emotion → reaction → justification.',
  questions: [
    { id: 'athena', name: 'Athena', text: 'What outcome am I actually trying to produce here?' },
    { id: 'poseidon', name: 'Poseidon', text: 'What stupidity of mine could turn this into a disaster?' },
  ],
  note: 'The second question is a pre-mortem in one line, which is why it works.',
};

/* ------------------------------------------------------ Day 30 — the audit */

export const AUDIT = {
  questions: [
    {
      id: 'q1',
      text: 'Which domain generated the most avoidance? That one is the real project for the next year, regardless of which one you enjoy thinking about.',
      evidence: 'dreadByDomain',
    },
    {
      id: 'q2',
      text: 'What does the log show you doing by force that could have been done by design?',
      evidence: 'forceLines',
    },
    {
      id: 'q3',
      text: 'What is the single retest, and where does it happen between 8 and 18 October?',
      evidence: null,
    },
  ],
  rules: {
    title: 'Five permanent rules',
    text: "Write five permanent rules — from your own log. Not from a list handed to you. A rule you didn't derive from your own evidence is a slogan, and you'll drop it in November.",
    count: 5,
  },
  memo: 'Then re-record the Day 1 voice memo and compare.',
};

/* --------------------------------------------------- how this goes wrong */

export const FAILURE_MODES = [
  {
    id: 'layerB',
    title: 'You do Layer B and skip Layer A',
    text: 'The rotating drills are the interesting part; the constants are the training. If a day collapses, drop the drill and keep the constants.',
  },
  {
    id: 'witnesses',
    title: 'You do the private items and skip the ones with witnesses',
    text: 'Predicted failure mode, high confidence. Voice memos are comfortable. The toast without notes, the sparring, the disagreement you owe someone — those are the protocol.',
  },
  {
    id: 'sirens',
    title: 'You renegotiate the screentime cap in week two',
    text: 'Bind it now or leave it out honestly.',
  },
  {
    id: 'concealment',
    title: 'You turn concealment into a personality',
    text: '"Never reveal more than necessary" is not Odysseus. His concealment has a release condition — he drops it for Telemachus, for Eumaeus, for Penelope, exactly when it serves the return. Without an off-switch you get the man who lies to the swineherd for nothing, and eventually a marriage run on information discipline.',
  },
  {
    id: 'consent',
    title: "You practise on people who didn't consent",
    text: "No drills on patients, ever. The clinical frame is not a laboratory, and your gap almost certainly isn't at work anyway — it's off-duty, where you stop reading people because you're tired.",
  },
];

export const CLOSING =
  "It can't make you Odysseus. What it can do is produce four repetitions of each capacity under real conditions with a written record — enough to distinguish the domain that's genuinely weak from the one that's merely fun to think about. That distinction is the entire deliverable.";

/* ---------------------------------------------------------- the 24 books */

export const BOOKS = [
  'The gods take up his case; Athena goes to Ithaca.',
  'Telemachus speaks in a hostile assembly.',
  'Pylos: Nestor, and the manners of a guest.',
  'Sparta: Menelaus and Helen. He is alive, and held.',
  'Calypso lets him go. The raft, then Poseidon.',
  'Nausicaa on the shore — the supplication, judged perfectly.',
  'Into the hall of Alcinous: approaching a foreign court.',
  'Demodocus sings, Odysseus weeps, and is found out.',
  'The Cyclops. The boast at the cave mouth costs him everything.',
  'Aeolus, and the bag opened in sight of home. Then Circe.',
  'The dead. Teiresias gives him the route and the warning.',
  'Sirens, Scylla, the cattle of the Sun. The crew choose badly.',
  'Home at last, asleep, and disguised before he wakes.',
  'Eumaeus: hospitality offered to a stranger with nothing.',
  'Telemachus comes home, evading the ambush.',
  'Father and son. Concealment dropped, deliberately, once.',
  'Into his own hall as a beggar. Argos dies recognising him.',
  'Irus the beggar. He tests the suitors and the household.',
  'The interview with Penelope. The scar, and Eurycleia.',
  'The last night: omens, and holding still under provocation.',
  'The bow. Nobody else can string it.',
  'The killing of the suitors — a warning, not a model.',
  'The bed. She tests him, and recognises him on her terms.',
  'The dead again, and a peace imposed on Ithaca.',
];

export const READING_WHY = {
  1: 'Telemachus speaking in a hostile assembly (Bk 2).',
  2: 'The Phaeacian performance; Cyclops, Sirens, Scylla.',
  3: 'Home, disguised, silent, testing. Read these in Yerevan.',
  4: 'Recognition, the bow, and Book 22 as a warning rather than a model.',
};

export const TRANSLATIONS =
  'Kurt Steinmann (German verse, Manesse) or Emily Wilson (English). Voss is magnificent and will cost you the thirty days.';
