import { scrambleWord } from './wordFolders';

export type LastBellDifficulty = 'easy' | 'medium' | 'hard';
export type LastBellChallengeType = 'logic' | 'visual' | 'word' | 'numerical';
export type LastBellDoorId = 'A' | 'B' | 'C';
export type LastBellEvidenceReliability =
  | 'verified'
  | 'outdated'
  | 'unverified'
  | 'opinion'
  | 'irrelevant';

export interface LastBellClue {
  id: string;
  text: string;
}

export interface LastBellVisualSpec {
  kind: 'squares-sequence' | 'polygon-sides' | 'dot-grid' | 'wedge-sequence' | 'dot-triangle';
  caption: string;
}

export interface LastBellMiniChallenge {
  id: string;
  type: LastBellChallengeType;
  title: string;
  prompt: string;
  visual?: LastBellVisualSpec;
  answer: string;
  acceptedAnswers?: string[];
  rewardDigit: string; // single digit '0'..'9', independent of puzzle answer
}

export interface LastBellDoorOption {
  id: LastBellDoorId;
  label: string;
  subtitle: string;
}

export interface LastBellEvidenceCard {
  id: string;
  sourceType: LastBellEvidenceReliability;
  timestamp: string;
  source: string;
  text: string;
}

export interface LastBellPuzzlePack {
  id: string;
  title: string;
  theme: string;
  difficulty: LastBellDifficulty;
  storyline: string;
  learningOutcomes: string[];
  isCustom?: boolean;
  lock1: {
    title: string;
    prompt: string;
    clues: LastBellClue[];
    code: string; // 4-digit numeric string
    hint: string;
  };
  lock2: {
    title: string;
    prompt: string;
    challenges: [
      LastBellMiniChallenge,
      LastBellMiniChallenge,
      LastBellMiniChallenge,
      LastBellMiniChallenge,
    ];
    code: string; // concatenated rewardDigits of challenges 0..3
    hint: string;
  };
  lock3: {
    title: string;
    prompt: string;
    doors: [LastBellDoorOption, LastBellDoorOption, LastBellDoorOption];
    evidence: LastBellEvidenceCard[];
    correctDoor: LastBellDoorId;
    explanation: string;
    hint: string;
  };
}

export function normalizeAnswer(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function isChallengeAnswerCorrect(challenge: LastBellMiniChallenge, rawInput: string): boolean {
  const norm = normalizeAnswer(rawInput);
  if (!norm) return false;
  if (norm === normalizeAnswer(challenge.answer)) return true;
  return (challenge.acceptedAnswers ?? []).some((a) => normalizeAnswer(a) === norm);
}

/**
 * Dynamically distributes every essential clue or evidence card across the actual
 * team members (minimum 3, works seamlessly for 3, 4, 5, 8, or 10+ players).
 *
 * - When memberCount <= items.length: round-robin deals ALL items (e.g., 8 clues on
 *   a team of 3 -> [3, 3, 2]; on a team of 5 -> [2, 2, 2, 1, 1]; on 8 -> [1 each]).
 * - When memberCount > items.length: assigns 1 essential item to each of the first
 *   items.length members, then assigns equivalent supporting/verification copies
 *   so every member participates without changing puzzle difficulty or answer.
 */
export function distributeItemsDynamically<T extends { id: string }>(
  items: T[],
  memberIds: string[],
  seedOffset = 0
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (memberIds.length === 0 || items.length === 0) return result;
  for (const id of memberIds) result[id] = [];

  if (memberIds.length <= items.length) {
    items.forEach((item, idx) => {
      const targetMember = memberIds[(idx + seedOffset) % memberIds.length];
      result[targetMember].push(item.id);
    });
  } else {
    memberIds.forEach((memberId, idx) => {
      const item = items[(idx + seedOffset) % items.length];
      result[memberId].push(item.id);
    });
  }
  return result;
}

export function validateEscapeRoomPack(pack: LastBellPuzzlePack): string[] {
  const errs: string[] = [];
  if (!pack.title.trim()) errs.push('Pack title is required.');
  if (!pack.storyline.trim()) errs.push('Storyline is required.');

  // Lock 1 checks
  if (!/^\d{4}$/.test(pack.lock1.code)) {
    errs.push('Lock 1 code must be exactly 4 numeric digits.');
  }
  if (pack.lock1.clues.length < 3) {
    errs.push('Lock 1 requires at least 3 private clues.');
  }
  if (pack.lock1.clues.some((c) => !c.text.trim())) {
    errs.push('Every Lock 1 clue must contain text.');
  }
  if (!pack.lock1.hint.trim()) errs.push('Lock 1 hint is required.');

  // Lock 2 checks
  if (pack.lock2.challenges.length !== 4) {
    errs.push('Lock 2 requires exactly 4 mini-challenges.');
  }
  const rewardCode = pack.lock2.challenges.map((c) => c.rewardDigit).join('');
  if (!/^\d{4}$/.test(rewardCode)) {
    errs.push('Every Lock 2 challenge must have a single numeric reward digit (0–9).');
  } else if (pack.lock2.code !== rewardCode) {
    errs.push(`Lock 2 code (${pack.lock2.code}) must match concatenated reward digits (${rewardCode}).`);
  }
  pack.lock2.challenges.forEach((ch, idx) => {
    if (!ch.prompt.trim()) errs.push(`Lock 2 challenge #${idx + 1} needs a prompt.`);
    if (!ch.answer.trim()) errs.push(`Lock 2 challenge #${idx + 1} needs a correct answer.`);
  });
  if (!pack.lock2.hint.trim()) errs.push('Lock 2 hint is required.');

  // Lock 3 checks
  const doorIds = new Set(pack.lock3.doors.map((d) => d.id));
  if (doorIds.size !== 3 || !doorIds.has('A') || !doorIds.has('B') || !doorIds.has('C')) {
    errs.push('Lock 3 must define exactly Doors A, B, and C.');
  }
  if (!doorIds.has(pack.lock3.correctDoor)) {
    errs.push('Lock 3 correct door must be A, B, or C.');
  }
  if (pack.lock3.evidence.length < 3) {
    errs.push('Lock 3 requires at least 3 evidence cards.');
  }
  if (!pack.lock3.evidence.some((e) => e.sourceType === 'verified')) {
    errs.push('Lock 3 must include at least one verified evidence card.');
  }
  if (pack.lock3.evidence.some((e) => !e.text.trim())) {
    errs.push('Every Lock 3 evidence card must contain text.');
  }
  if (!pack.lock3.hint.trim()) errs.push('Lock 3 hint is required.');
  if (!pack.lock3.explanation.trim()) errs.push('Lock 3 explanation is required.');

  return errs;
}

export const DEFAULT_LAST_BELL_PACKS: LastBellPuzzlePack[] = [
  {
    id: 'pack-campus-after-hours',
    title: 'Campus After Hours',
    theme: 'Campus After Hours',
    difficulty: 'medium',
    storyline:
      'The final college bell has rung, but your team still has one unfinished mission. Three digital locks stand between you and victory. Work together, solve the challenges and escape before time runs out.',
    learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
    lock1: {
      title: 'The Missing Pieces',
      prompt: 'Combine everyone’s private clues verbally to crack the 4-digit main hall access code.',
      code: '4251',
      hint: 'Start with Clue 4 to pin down the second digit, then use Clue 3 and Clue 6 to lock the first and third digits.',
      clues: [
        { id: 'c1-1', text: 'The code contains four different digits.' },
        { id: 'c1-2', text: 'The digits are selected from 1 to 5.' },
        { id: 'c1-3', text: 'The first digit is twice the second digit.' },
        { id: 'c1-4', text: 'The second digit is 2.' },
        { id: 'c1-5', text: 'The third digit is odd.' },
        { id: 'c1-6', text: 'The third digit is greater than the first digit.' },
        { id: 'c1-7', text: 'The final digit is smaller than the second digit.' },
        { id: 'c1-8', text: 'The sum of all four digits is 12.' },
      ],
    },
    lock2: {
      title: 'Divide and Conquer',
      prompt: 'Split up freely and solve every independent station to reveal your team’s corridor code in order.',
      code: '7392',
      hint: 'Check the total squares of ALL sizes (1×1, 2×2, 3×3) and shift the cipher letters BACK by 2.',
      challenges: [
        {
          id: 'p1-logic',
          type: 'logic',
          title: 'Race Order Deduction',
          prompt: 'Five students (Maya, Dev, Kabir, Riya, Aarav) finish a race in places 1st to 5th. Maya finishes immediately before Dev. Riya finishes immediately before Aarav. Kabir finishes ahead of both Maya and Riya. Maya finishes before Riya. Who finishes 3rd?',
          answer: 'DEV',
          acceptedAnswers: ['DEV'],
          rewardDigit: '7',
        },
        {
          id: 'p1-visual',
          type: 'visual',
          title: 'Hidden Squares Count',
          prompt: 'Look closely at the 3×3 tile grid on the right. How many TOTAL squares of ANY size (1×1, 2×2, and 3×3 combined) exist inside it?',
          visual: { kind: 'squares-sequence', caption: 'Count 1×1 + 2×2 + 3×3 inside the 3×3 grid' },
          answer: '14',
          rewardDigit: '3',
        },
        {
          id: 'p1-word',
          type: 'word',
          title: 'Shift-2 Cipher',
          prompt: 'Each letter of a 5-letter hallway fixture was shifted FORWARD by +2 (A→C, B→D, …, Z→B). Decode: E · N · Q · E · M',
          answer: 'CLOCK',
          rewardDigit: '9',
        },
        {
          id: 'p1-num',
          type: 'numerical',
          title: 'Doubling Surge',
          prompt: 'Find the next number in the sequence: 2, 5, 11, 23, 47, ?',
          answer: '95',
          rewardDigit: '2',
        },
      ],
    },
    lock3: {
      title: 'The Final Decision',
      prompt: 'Three exit doors stand ahead. Share your private evidence, weigh reliability and timestamps, and reach a team majority vote.',
      doors: [
        { id: 'A', label: 'Door A', subtitle: 'North Courtyard Gate' },
        { id: 'B', label: 'Door B', subtitle: 'Atrium Glass Exit' },
        { id: 'C', label: 'Door C', subtitle: 'East Library Corridor' },
      ],
      evidence: [
        {
          id: 'e1-1',
          sourceType: 'verified',
          timestamp: '16:40',
          source: 'Maintenance Report (Verified)',
          text: 'A verified maintenance report confirms Door A has been disconnected.',
        },
        {
          id: 'e1-2',
          sourceType: 'unverified',
          timestamp: '17:55',
          source: 'Student Message (Unverified)',
          text: 'A student claims Door B is safe but has not personally checked it.',
        },
        {
          id: 'e1-3',
          sourceType: 'verified',
          timestamp: '14:15',
          source: 'Security Record (Verified)',
          text: 'A verified security record confirms Doors B and C were operational earlier today.',
        },
        {
          id: 'e1-4',
          sourceType: 'verified',
          timestamp: '18:10',
          source: 'Inspection Report (Verified)',
          text: 'A later verified inspection report confirms Door B was subsequently disabled.',
        },
        {
          id: 'e1-5',
          sourceType: 'outdated',
          timestamp: 'Last Week',
          source: 'Student Memory (Outdated)',
          text: 'A student remembers using Door A last week.',
        },
        {
          id: 'e1-6',
          sourceType: 'irrelevant',
          timestamp: '15:30',
          source: 'Noticeboard Flyer (Irrelevant)',
          text: 'The campus bakery moved its cookie tasting table to Friday afternoon.',
        },
      ],
      correctDoor: 'C',
      explanation: 'Verified reports confirm Door A was disconnected (16:40) and Door B was disabled later (18:10), leaving Door C as the only operational exit.',
      hint: 'Compare timestamps on the verified reports only—ignore last week’s memory and unverified rumors.',
    },
  },
  {
    id: 'pack-missing-trophy',
    title: 'The Missing College Trophy',
    theme: 'The Missing College Trophy',
    difficulty: 'easy',
    storyline:
      'Minutes before the awards gala, the championship trophy vault auto-locked inside the Sports Annex. Clear all three security locks together before the announcer calls your team on stage.',
    learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
    lock1: {
      title: 'The Missing Pieces',
      prompt: 'Piece together the locker keypad clues to unlock the Sports Annex door.',
      code: '3142',
      hint: 'Clues 3 and 4 directly reveal the middle two digits; Clue 2 locks the first digit.',
      clues: [
        { id: 'c2-1', text: 'All four digits are different, drawn from 1 to 4.' },
        { id: 'c2-2', text: 'The first digit is odd and greater than 1.' },
        { id: 'c2-3', text: 'The second digit is 1.' },
        { id: 'c2-4', text: 'The third digit is the largest digit available.' },
        { id: 'c2-5', text: 'The fourth digit is even and smaller than the third.' },
        { id: 'c2-6', text: 'The first and fourth digits sum to 5.' },
        { id: 'c2-7', text: 'The middle two digits sum to 5.' },
        { id: 'c2-8', text: 'All four digits sum to 10.' },
      ],
    },
    lock2: {
      title: 'Divide and Conquer',
      prompt: 'Solve every trophy-room station in parallel and enter the revealed code digits in order.',
      code: '5816',
      hint: 'For diagonals use n(n−3)÷2. Test what happens if Captain A were lying!',
      challenges: [
        {
          id: 'p2-logic',
          type: 'logic',
          title: 'Truth & Liar Gate',
          prompt: 'Two captains guard the trophy key: one ALWAYS tells the truth and one ALWAYS lies. Captain A says: “At least one of us is a liar.” Is Captain A the TRUTH-teller or the LIAR? (Reply TRUTH or LIAR)',
          answer: 'TRUTH',
          acceptedAnswers: ['TRUTH TELLER', 'TRUTH-TELLER', 'TRUTHTELLER'],
          rewardDigit: '5',
        },
        {
          id: 'p2-visual',
          type: 'visual',
          title: 'Polygon Diagonals',
          prompt: 'A triangle (3 sides) has 0 diagonals, a square (4) has 2, and a pentagon (5) has 5. How many diagonals does a hexagon (6 sides) have?',
          visual: { kind: 'polygon-sides', caption: 'Diagonals: 0 → 2 → 5 → ?' },
          answer: '9',
          rewardDigit: '8',
        },
        {
          id: 'p2-word',
          type: 'word',
          title: 'Leader Anagram',
          prompt: 'Unscramble all 7 letters to name the player who leads a team onto the stage: P · I · N · A · T · A · C',
          answer: 'CAPTAIN',
          rewardDigit: '1',
        },
        {
          id: 'p2-num',
          type: 'numerical',
          title: 'Scoreboard Gaps',
          prompt: 'Find the next number in the scoreboard log: 4, 7, 13, 22, 34, ?',
          answer: '49',
          rewardDigit: '6',
        },
      ],
    },
    lock3: {
      title: 'The Final Decision',
      prompt: 'Choose the single unlocked exit back to the awards stage using verified reports.',
      doors: [
        { id: 'A', label: 'Door A', subtitle: 'Gym Equipment Tunnel' },
        { id: 'B', label: 'Door B', subtitle: 'Main Concourse Double Door' },
        { id: 'C', label: 'Door C', subtitle: 'Rooftop Service Hatch' },
      ],
      evidence: [
        {
          id: 'e2-1',
          sourceType: 'verified',
          timestamp: '17:00',
          source: 'Alarm Telemetry (Verified)',
          text: 'Verified sensor log shows Door A’s alarm bolt is jammed in the locked position.',
        },
        {
          id: 'e2-2',
          sourceType: 'verified',
          timestamp: '17:15',
          source: 'Facilities Desk (Verified)',
          text: 'Facilities confirmed Door C’s electronic keycard battery died at 16:30.',
        },
        {
          id: 'e2-3',
          sourceType: 'verified',
          timestamp: '17:20',
          source: 'Campus Security Log (Verified)',
          text: 'Security confirmed Door B’s latch was reset and opened cleanly during inspection.',
        },
        {
          id: 'e2-4',
          sourceType: 'unverified',
          timestamp: '17:18',
          source: 'Hallway Rumor (Unverified)',
          text: 'Someone heard Door C unlocks automatically when it rains outside.',
        },
        {
          id: 'e2-5',
          sourceType: 'opinion',
          timestamp: '16:50',
          source: 'Captain Opinion (Opinion)',
          text: 'A teammate thinks Door A looks nicer so it is probably the right exit.',
        },
        {
          id: 'e2-6',
          sourceType: 'irrelevant',
          timestamp: '15:00',
          source: 'Canteen Note (Irrelevant)',
          text: 'The cafeteria ran out of iced tea before the trophy rehearsal.',
        },
      ],
      correctDoor: 'B',
      explanation: 'Door A’s bolt is jammed and Door C has a dead keycard battery. Only Door B is verified reset and functional.',
      hint: 'Trust the Facilities Desk and Campus Security logs over rumors or appearances.',
    },
  },
  {
    id: 'pack-festival-pass',
    title: 'The Lost Festival Access Pass',
    theme: 'The Lost Festival Access Pass',
    difficulty: 'medium',
    storyline:
      'Headliner soundcheck starts in 10 minutes, and your crew’s backstage festival pass is sealed behind three digital security checkpoints. Crack every lock together!',
    learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
    lock1: {
      title: 'The Missing Pieces',
      prompt: 'Pool your team’s even-digit clues to override the backstage turnstile.',
      code: '6284',
      hint: 'Only even digits 2, 4, 6, 8 are used. Start with Clue 2 and Clue 3, then double and triple digit 2.',
      clues: [
        { id: 'c3-1', text: 'All four digits are different even numbers chosen from 2, 4, 6, and 8.' },
        { id: 'c3-2', text: 'The second digit is the smallest possible digit.' },
        { id: 'c3-3', text: 'The third digit is the largest possible digit.' },
        { id: 'c3-4', text: 'The first digit is three times the second digit.' },
        { id: 'c3-5', text: 'The fourth digit is twice the second digit.' },
        { id: 'c3-6', text: 'The first digit is smaller than the third digit.' },
        { id: 'c3-7', text: 'The sum of the first two digits equals the third digit.' },
        { id: 'c3-8', text: 'The sum of all four digits is 20.' },
      ],
    },
    lock2: {
      title: 'Divide and Conquer',
      prompt: 'Clear every fest-control desk simultaneously and submit the reward code in order.',
      code: '4173',
      hint: '6 managers each shake hands with 5 others, divided by 2. Shift cipher letters BACK by 3.',
      challenges: [
        {
          id: 'p3-logic',
          type: 'logic',
          title: 'Backstage Handshakes',
          prompt: 'At soundcheck, 6 band managers each shake hands with every other manager exactly once. How many total handshakes occur?',
          answer: '15',
          rewardDigit: '4',
        },
        {
          id: 'p3-visual',
          type: 'visual',
          title: 'Spotlight Pairs',
          prompt: 'In the 3×4 stage spotlight grid, how many adjacent pairs (horizontal left-right OR vertical up-down, no diagonals) touch each other?',
          visual: { kind: 'dot-grid', caption: 'Count horizontal pairs + vertical pairs' },
          answer: '17',
          rewardDigit: '1',
        },
        {
          id: 'p3-word',
          type: 'word',
          title: 'Shift-3 Fest Code',
          prompt: 'Every letter of a 6-letter concert word was shifted FORWARD by +3 (A→D, B→E, …, Z→C). Decode: H · Q · F · R · U · H',
          answer: 'ENCORE',
          rewardDigit: '7',
        },
        {
          id: 'p3-num',
          type: 'numerical',
          title: 'Tempo Multiplier',
          prompt: 'Find the missing value in the BPM sequence: 2, 3, 5, 9, 17, ?, 65',
          answer: '33',
          rewardDigit: '3',
        },
      ],
    },
    lock3: {
      title: 'The Final Decision',
      prompt: 'Pick the single VIP exit door whose wristband scanner is live right now.',
      doors: [
        { id: 'A', label: 'Door A', subtitle: 'VIP Wristband Gate' },
        { id: 'B', label: 'Door B', subtitle: 'West Sound Booth Door' },
        { id: 'C', label: 'Door C', subtitle: 'Truck Loading Bay' },
      ],
      evidence: [
        {
          id: 'e3-1',
          sourceType: 'verified',
          timestamp: '18:05',
          source: 'Stage Manager Log (Verified)',
          text: 'Stage Manager verified Door A’s wristband scanner is synced and actively admitting crew.',
        },
        {
          id: 'e3-2',
          sourceType: 'verified',
          timestamp: '17:45',
          source: 'Electrical Team (Verified)',
          text: 'Electrical team verified Door B’s breaker tripped and remains locked until midnight.',
        },
        {
          id: 'e3-3',
          sourceType: 'outdated',
          timestamp: '11:00',
          source: 'Morning Checklist (Outdated)',
          text: 'The morning setup sheet listed Door C as open for delivery trucks.',
        },
        {
          id: 'e3-4',
          sourceType: 'verified',
          timestamp: '18:10',
          source: 'Security Update (Verified)',
          text: 'Security verified Door C was sealed permanently once soundcheck began.',
        },
        {
          id: 'e3-5',
          sourceType: 'unverified',
          timestamp: '18:00',
          source: 'Volunteer Guess (Unverified)',
          text: 'A volunteer guessed Door B might open if someone knocks loudly.',
        },
        {
          id: 'e3-6',
          sourceType: 'irrelevant',
          timestamp: '16:30',
          source: 'Merch Booth (Irrelevant)',
          text: 'The merch stall ran out of lavender canvas tote bags before dusk.',
        },
      ],
      correctDoor: 'A',
      explanation: 'Door B’s breaker is down and Door C was sealed after morning deliveries (18:10). Door A is verified live.',
      hint: 'Check the timestamp between the morning checklist and the 18:10 security update.',
    },
  },
  {
    id: 'pack-research-lab',
    title: 'The Locked Research Laboratory',
    theme: 'The Locked Research Laboratory',
    difficulty: 'hard',
    storyline:
      'An overnight containment test accidentally sealed the Optics Lab. Combine your team’s lab notes, clear all four diagnostic consoles, and pick the safe airlock door.',
    learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
    lock1: {
      title: 'The Missing Pieces',
      prompt: 'Deduce the 4-digit odd-number override code from everyone’s private lab slips.',
      code: '5371',
      hint: 'Clues 2 and 3 fix digits 4 and 3 immediately. Then apply Clue 4 to place 5 and 3 in order.',
      clues: [
        { id: 'c4-1', text: 'All four digits are distinct odd numbers chosen from 1, 3, 5, and 7.' },
        { id: 'c4-2', text: 'The fourth digit is the smallest possible digit.' },
        { id: 'c4-3', text: 'The third digit is the largest possible digit.' },
        { id: 'c4-4', text: 'The first digit is 2 more than the second digit.' },
        { id: 'c4-5', text: 'Neither the first nor second digit is 1 or 7.' },
        { id: 'c4-6', text: 'The sum of the first and fourth digits is 6.' },
        { id: 'c4-7', text: 'The sum of the second and third digits is 10.' },
        { id: 'c4-8', text: 'All four digits sum to 16.' },
      ],
    },
    lock2: {
      title: 'Divide and Conquer',
      prompt: 'Bring every optics diagnostic module online to assemble the airlock code in order.',
      code: '9048',
      hint: 'Write the emitter price as lens + 100! Each dial wedge equals 45°.',
      challenges: [
        {
          id: 'p4-logic',
          type: 'logic',
          title: 'Optics Budget Trap',
          prompt: 'A laser emitter and its lens together cost $110. The emitter costs $100 more than the lens. How many dollars does the lens alone cost? (Number only)',
          answer: '5',
          acceptedAnswers: ['$5'],
          rewardDigit: '9',
        },
        {
          id: 'p4-visual',
          type: 'visual',
          title: 'Unshaded Calibration Angle',
          prompt: 'Each dial is divided into 8 equal wedges (full circle = 360°). On the 3rd dial (6 shaded wedges), how many degrees are NOT shaded?',
          visual: { kind: 'wedge-sequence', caption: '360° ÷ 8 wedges = 45° per wedge' },
          answer: '90',
          acceptedAnswers: ['90°', '90 DEGREES'],
          rewardDigit: '0',
        },
        {
          id: 'p4-word',
          type: 'word',
          title: 'Quantum Anagram',
          prompt: 'Unscramble all 6 letters to name a single particle of light: N · O · H · T · O · P',
          answer: 'PHOTON',
          rewardDigit: '4',
        },
        {
          id: 'p4-num',
          type: 'numerical',
          title: 'Oblong Growth',
          prompt: 'Find the next number in the calibration series: 2, 6, 12, 20, 30, ?',
          answer: '42',
          rewardDigit: '8',
        },
      ],
    },
    lock3: {
      title: 'The Final Decision',
      prompt: 'Identify the single safe exit corridor from the lab telemetry and bulletins.',
      doors: [
        { id: 'A', label: 'Door A', subtitle: 'Cryo Chamber Airlock' },
        { id: 'B', label: 'Door B', subtitle: 'Chem Wing Hallway' },
        { id: 'C', label: 'Door C', subtitle: 'Emergency Override Stair' },
      ],
      evidence: [
        {
          id: 'e4-1',
          sourceType: 'verified',
          timestamp: '19:00',
          source: 'Airlock Telemetry (Verified)',
          text: 'Verified pressure sensors confirm Door A is in negative-pressure lockdown.',
        },
        {
          id: 'e4-2',
          sourceType: 'outdated',
          timestamp: '15:20',
          source: 'Afternoon Notes (Outdated)',
          text: 'Afternoon lab notes marked Door B as open for general foot traffic.',
        },
        {
          id: 'e4-3',
          sourceType: 'verified',
          timestamp: '19:05',
          source: 'Fire Marshal Bulletin (Verified)',
          text: 'Verified bulletin confirms Door B was sealed at 19:05 for a containment drill.',
        },
        {
          id: 'e4-4',
          sourceType: 'verified',
          timestamp: '19:08',
          source: 'Badge Access Server (Verified)',
          text: 'Live badge server confirms Door C is the active emergency override corridor.',
        },
        {
          id: 'e4-5',
          sourceType: 'opinion',
          timestamp: '18:55',
          source: 'Grad Student (Opinion)',
          text: 'A student feels Door B seems faster because it is closer to the elevator.',
        },
        {
          id: 'e4-6',
          sourceType: 'unverified',
          timestamp: '19:02',
          source: 'Chat Rumor (Unverified)',
          text: 'An unverified message claims Door C requires a voiceprint scanner.',
        },
      ],
      correctDoor: 'C',
      explanation: 'Door A is under negative-pressure lockdown and Door B was sealed at 19:05. The live badge server confirms Door C is open.',
      hint: 'Eliminate outdated afternoon notes and weigh the 19:05 and 19:08 verified alerts.',
    },
  },
  {
    id: 'pack-college-archive',
    title: 'The Secret College Archive',
    theme: 'The Secret College Archive',
    difficulty: 'hard',
    storyline:
      'While restoring a century-old campus ledger, your team tripped the rare-book archive seal. Solve the cipher, clear four reading-room desks, and exit straight to the Main Quad.',
    learningOutcomes: ['Collaboration', 'Delegation', 'Critical Thinking'],
    lock1: {
      title: 'The Missing Pieces',
      prompt: 'Cross-reference every index card to decode the brass vault combination.',
      code: '8416',
      hint: 'Clues 2, 4, and 6 nail three digits directly; Clue 5 forces the fourth digit between 4 and 8.',
      clues: [
        { id: 'c5-1', text: 'The code uses four distinct digits from 1 to 8.' },
        { id: 'c5-2', text: 'The third digit is 1.' },
        { id: 'c5-3', text: 'The first digit is double the second digit.' },
        { id: 'c5-4', text: 'The second digit is 4.' },
        { id: 'c5-5', text: 'The fourth digit is even and strictly between the second and first digits.' },
        { id: 'c5-6', text: 'The first digit is 8.' },
        { id: 'c5-7', text: 'The difference between the fourth and second digits is 2.' },
        { id: 'c5-8', text: 'The sum of all four digits is 19.' },
      ],
    },
    lock2: {
      title: 'Divide and Conquer',
      prompt: 'Solve every archive station together to unlock the final gallery code in order.',
      code: '2654',
      hint: 'At 3:30 the hour hand sits halfway between 3 and 4! Mirror cipher swaps A↔Z, B↔Y, C↔X.',
      challenges: [
        {
          id: 'p5-logic',
          type: 'logic',
          title: 'Clock Hand Angle',
          prompt: 'At 3:00 on an analog clock, the angle between the hour and minute hands is 90°. What is the smaller angle (in degrees) between the two hands at 3:30?',
          answer: '75',
          acceptedAnswers: ['75°', '75 DEGREES'],
          rewardDigit: '2',
        },
        {
          id: 'p5-visual',
          type: 'visual',
          title: 'Triangular Extrapolation',
          prompt: 'This 4-row triangular seal holds 10 dots (1+2+3+4). If you extend the exact same pattern to 8 rows, how many total dots will it have?',
          visual: { kind: 'dot-triangle', caption: 'Extend 1+2+3+4 to 8 rows' },
          answer: '36',
          rewardDigit: '6',
        },
        {
          id: 'p5-word',
          type: 'word',
          title: 'Mirror Cipher (A↔Z)',
          prompt: 'In an Atbash mirror cipher, A↔Z, B↔Y, C↔X, D↔W, E↔V, etc. Decode this 5-letter archive word: R · M · W · V · C',
          answer: 'INDEX',
          rewardDigit: '5',
        },
        {
          id: 'p5-num',
          type: 'numerical',
          title: 'Cubic Ledger',
          prompt: 'Find the next number in the vault ledger: 0, 7, 26, 63, 124, ?',
          answer: '215',
          rewardDigit: '4',
        },
      ],
    },
    lock3: {
      title: 'The Final Decision',
      prompt: 'Determine which exit opens straight out to the Main Quad before the bell strikes.',
      doors: [
        { id: 'A', label: 'Door A', subtitle: 'Basement Annex Door' },
        { id: 'B', label: 'Door B', subtitle: 'Main Quad Stone Arch' },
        { id: 'C', label: 'Door C', subtitle: 'Brass Side Door' },
      ],
      evidence: [
        {
          id: 'e5-1',
          sourceType: 'verified',
          timestamp: '20:00',
          source: 'Archivist Inventory (Verified)',
          text: 'Verified map shows Door A opens only into an unventilated dead-end closet.',
        },
        {
          id: 'e5-2',
          sourceType: 'outdated',
          timestamp: '12:30',
          source: 'Noon Log (Outdated)',
          text: 'Noon log recorded Door C as propped open during a sunny reading session.',
        },
        {
          id: 'e5-3',
          sourceType: 'verified',
          timestamp: '20:04',
          source: 'Night Guard Scan (Verified)',
          text: 'Night guard verified Door C’s magnetic bolt re-engaged automatically at 19:50.',
        },
        {
          id: 'e5-4',
          sourceType: 'verified',
          timestamp: '20:06',
          source: 'Building Schematic + Sensor (Verified)',
          text: 'Live sensor confirms Door B is unlocked and leads directly to the Main Quad.',
        },
        {
          id: 'e5-5',
          sourceType: 'opinion',
          timestamp: '19:55',
          source: 'Senior Opinion (Opinion)',
          text: 'A senior prefers Door C because the brass handles match the foyer.',
        },
        {
          id: 'e5-6',
          sourceType: 'irrelevant',
          timestamp: '17:10',
          source: 'Return Desk (Irrelevant)',
          text: 'The 1998 campus yearbook was checked back in with a dusty cover.',
        },
      ],
      correctDoor: 'B',
      explanation: 'Door A is a dead-end closet and Door C bolted shut at 19:50. Only Door B leads unlocked to the Main Quad.',
      hint: 'Check what happened to Door C at 19:50 compared to the noon log.',
    },
  },
];

/**
 * Pool of additional college-level Lock 2 puzzles used so every team always
 * receives EXACTLY as many tasks as players on the team (1 task per player).
 */
export const EXTRA_LOCK2_CHALLENGES: LastBellMiniChallenge[] = [
  {
    id: 'ex-snail',
    type: 'logic',
    title: 'Night-Slip Climb',
    prompt: 'A snail climbs 3 m up a 10 m wall every day and slips back 2 m every night. On which day number does it FIRST reach the top? (Number only)',
    answer: '8',
    acceptedAnswers: ['DAY 8'],
    rewardDigit: '4',
  },
  {
    id: 'ex-moss',
    type: 'logic',
    title: 'Doubling Pond',
    prompt: 'A patch of moss doubles in size every day. On Day 24 it completely covers the pond. On which day number was the pond half covered?',
    answer: '23',
    acceptedAnswers: ['DAY 23'],
    rewardDigit: '6',
  },
  {
    id: 'ex-socks',
    type: 'logic',
    title: 'Dark Drawer Guarantee',
    prompt: 'A pitch-black drawer holds 8 blue socks, 6 red socks, and 4 black socks. What is the MINIMUM number of socks to pull out to guarantee one matching pair?',
    answer: '4',
    rewardDigit: '1',
  },
  {
    id: 'ex-series',
    type: 'numerical',
    title: 'Rising Offset Series',
    prompt: 'Find the next number in the pattern: 3, 7, 16, 35, 74, ?',
    answer: '153',
    rewardDigit: '9',
  },
  {
    id: 'ex-calendar',
    type: 'logic',
    title: '100-Day Shift',
    prompt: 'If today is Wednesday, what day of the week will it be exactly 100 days from today?',
    answer: 'FRIDAY',
    rewardDigit: '3',
  },
  {
    id: 'ex-odd-sum',
    type: 'numerical',
    title: 'Consecutive Odds',
    prompt: 'Three consecutive odd integers add up to 75. What is the LARGEST of the three?',
    answer: '27',
    rewardDigit: '5',
  },
  {
    id: 'ex-map',
    type: 'word',
    title: 'Campus Riddle',
    prompt: 'I have cities but no houses, mountains but no trees, and water but no fish. What am I? (One word)',
    answer: 'MAP',
    acceptedAnswers: ['A MAP'],
    rewardDigit: '0',
  },
  {
    id: 'ex-cipher',
    type: 'word',
    title: 'Shift-1 Signal',
    prompt: 'Every letter was shifted FORWARD by +1 (A→B, B→C, …, Z→A). Decode: D · J · Q · I · F · S',
    answer: 'CIPHER',
    rewardDigit: '7',
  },
  {
    id: 'ex-age',
    type: 'logic',
    title: 'Age Snapshot',
    prompt: 'Three years ago, Aarav was twice as old as Riya. Today, Aarav is 19. How old is Riya today? (Number only)',
    answer: '11',
    rewardDigit: '2',
  },
  {
    id: 'ex-speed',
    type: 'numerical',
    title: 'Round-Trip Speed',
    prompt: 'A cyclist rides 60 km uphill at 20 km/h and returns the same 60 km downhill at 30 km/h. What is the average speed (in km/h) for the entire round trip?',
    answer: '24',
    acceptedAnswers: ['24 KM/H'],
    rewardDigit: '8',
  },
  {
    id: 'ex-labyrinth',
    type: 'word',
    title: '9-Letter Maze',
    prompt: 'Unscramble all 9 letters to name a confusing maze of twisting passages: H · T · N · I · R · Y · B · A · L',
    answer: 'LABYRINTH',
    rewardDigit: '3',
  },
  {
    id: 'ex-triangle',
    type: 'numerical',
    title: 'Ratio Angles',
    prompt: 'In a triangle, one angle is twice the smallest and the third is three times the smallest. What is the LARGEST angle in degrees?',
    answer: '90',
    acceptedAnswers: ['90°', '90 DEGREES'],
    rewardDigit: '6',
  },
  {
    id: 'ex-cube-none',
    type: 'logic',
    title: 'Hidden Cube',
    prompt: 'A 3×3×3 wooden cube is painted purple on all 6 faces, then sliced into 27 small cubes. How many small cubes have ZERO painted faces?',
    answer: '1',
    rewardDigit: '5',
  },
  {
    id: 'ex-cube-two',
    type: 'logic',
    title: 'Edge Cubes',
    prompt: 'A 3×3×3 wooden cube is painted purple on all 6 faces, then sliced into 27 small cubes. How many small cubes have EXACTLY TWO painted faces?',
    answer: '12',
    rewardDigit: '4',
  },
  {
    id: 'ex-compass',
    type: 'word',
    title: 'Reverse Shift (-1)',
    prompt: 'Every letter was shifted BACK by −1 (B→A, …, A→Z). Decode by shifting forward +1: B · N · L · O · Z · R · R',
    answer: 'COMPASS',
    rewardDigit: '1',
  },
  {
    id: 'ex-mersenne',
    type: 'numerical',
    title: 'Binary Jumps',
    prompt: 'Find the next number in the sequence: 1, 3, 7, 15, 31, ?',
    answer: '63',
    rewardDigit: '9',
  },
];

/**
 * Builds EXACTLY `memberCount` Lock 2 challenges for a team.
 * - Starts with the active pack's 4 core challenges (if memberCount >= 4, uses all 4 then adds extras).
 * - If `customWords` are selected in the event's Custom Word Folders, weaves scrambled
 *   custom-word puzzles in so the event's custom vocabulary shows up directly in Lock 2.
 * - Always returns a list of length `Math.max(1, memberCount)` with a matching reward code.
 */
export function buildTeamLock2Challenges(
  pack: LastBellPuzzlePack,
  memberCount: number,
  customWords: string[] = [],
  seedOffset = 0
): { challenges: LastBellMiniChallenge[]; code: string } {
  const targetCount = Math.max(1, memberCount);
  const eligibleWords = customWords
    .map((w) => w.trim())
    .filter((w) => w.replace(/[^A-Za-z0-9]/g, '').length >= 3 && w.replace(/[^A-Za-z0-9]/g, '').length <= 16);

  // Rotate other packs' challenges too so larger teams get maximum variety without repeats
  const otherPackChallenges = DEFAULT_LAST_BELL_PACKS
    .filter((p) => p.id !== pack.id)
    .flatMap((p) => p.lock2.challenges);

  const core = [...pack.lock2.challenges];
  const extrasPool = [...EXTRA_LOCK2_CHALLENGES, ...otherPackChallenges];
  const rotatedExtras = extrasPool.length > 0
    ? extrasPool.map((_, i) => extrasPool[(i + seedOffset * 3) % extrasPool.length])
    : [];

  const chosen: LastBellMiniChallenge[] = [];
  const usedIds = new Set<string>();

  // Reserve slots for custom word puzzles when folders are active
  const customSlotCount = Math.min(eligibleWords.length, targetCount >= 2 ? Math.max(1, Math.floor(targetCount / 3)) : 0);

  // Fill non-custom slots from core first, then rotated extras
  const nonCustomTarget = targetCount - customSlotCount;
  for (let i = 0; i < core.length && chosen.length < nonCustomTarget; i++) {
    const ch = core[i];
    if (!usedIds.has(ch.id)) {
      chosen.push({ ...ch });
      usedIds.add(ch.id);
    }
  }
  for (let i = 0; i < rotatedExtras.length && chosen.length < nonCustomTarget; i++) {
    const ch = rotatedExtras[i];
    if (!usedIds.has(ch.id)) {
      chosen.push({ ...ch });
      usedIds.add(ch.id);
    }
  }
  // Absolute fallback if a team is somehow larger than the entire pool (~40+ people!)
  let dupIdx = 1;
  while (chosen.length < nonCustomTarget) {
    const base = rotatedExtras[(dupIdx - 1) % rotatedExtras.length] ?? core[0];
    chosen.push({
      ...base,
      id: `${base.id}_extra_${dupIdx}`,
      title: `${base.title} #${dupIdx + 1}`,
      rewardDigit: String((dupIdx * 3 + seedOffset) % 10),
    });
    dupIdx++;
  }

  // Add custom word folder scramble challenges
  for (let i = 0; i < customSlotCount; i++) {
    const word = eligibleWords[(i + seedOffset * 2) % eligibleWords.length];
    const cleanAlpha = word.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const scrambled = scrambleWord(cleanAlpha, seedOffset + i + 1);
    const digit = String((cleanAlpha.length * 3 + i + seedOffset + 7) % 10);
    chosen.push({
      id: `cw_${seedOffset}_${i}_${cleanAlpha.slice(0, 6)}`,
      type: 'word',
      title: `Event Word #${i + 1}`,
      prompt: `Unscramble this event word (${cleanAlpha.length} letters): ${scrambled}`,
      answer: cleanAlpha,
      acceptedAnswers: [word.toUpperCase()],
      rewardDigit: digit,
    });
  }

  // Ensure every single reward digit is valid '0'..'9'
  const finalChallenges = chosen.slice(0, targetCount).map((ch, idx) => ({
    ...ch,
    rewardDigit: /^\d$/.test(ch.rewardDigit) ? ch.rewardDigit : String((idx + 3 + seedOffset) % 10),
  }));
  const code = finalChallenges.map((c) => c.rewardDigit).join('');
  return { challenges: finalChallenges, code };
}

