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
      prompt: 'Split up freely and solve all four independent stations to reveal the 4-digit corridor code in order (1 → 2 → 3 → 4).',
      code: '7392',
      hint: 'Assign at least one player to the Visual and Numerical stations first, and enter the four purple reward digits in order 1–2–3–4.',
      challenges: [
        {
          id: 'p1-logic',
          type: 'logic',
          title: 'Seating Logic',
          prompt: 'Maya sits immediately left of Dev. Kabir sits immediately right of Dev. Aarav sits at the far left. Who sits 3rd from the left? (Reply A, B, C, or D) — A: Aarav, B: Maya, C: Dev, D: Kabir.',
          answer: 'C',
          acceptedAnswers: ['DEV', 'C: DEV'],
          rewardDigit: '7',
        },
        {
          id: 'p1-visual',
          type: 'visual',
          title: 'Tile Pattern',
          prompt: 'Look at the growing square tile grids (1×1, 2×2, 3×3). How many tiles are in the 4th grid?',
          visual: { kind: 'squares-sequence', caption: '1 → 4 → 9 → ?' },
          answer: '16',
          rewardDigit: '3',
        },
        {
          id: 'p1-word',
          type: 'word',
          title: 'Unscramble the Signal',
          prompt: 'Unscramble the letters L · E · B · L to name the object that rings at the end of the college day.',
          answer: 'BELL',
          rewardDigit: '9',
        },
        {
          id: 'p1-num',
          type: 'numerical',
          title: 'Sequence Surge',
          prompt: 'What number comes next in the sequence: 3, 6, 12, ?',
          answer: '24',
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
      prompt: 'Solve all four trophy-room stations in parallel and enter the revealed 4-digit code in order.',
      code: '5816',
      hint: 'Unscramble the trophy word and count sides on the next polygon (hexagon = 6).',
      challenges: [
        {
          id: 'p2-logic',
          type: 'logic',
          title: 'Calendar Deduction',
          prompt: 'If yesterday was Sunday, what day is tomorrow?',
          answer: 'TUESDAY',
          rewardDigit: '5',
        },
        {
          id: 'p2-visual',
          type: 'visual',
          title: 'Polygon Sides',
          prompt: 'Each shape adds one more side: triangle (3), square (4), pentagon (5). How many sides does the next shape have?',
          visual: { kind: 'polygon-sides', caption: '3 → 4 → 5 → ?' },
          answer: '6',
          rewardDigit: '8',
        },
        {
          id: 'p2-word',
          type: 'word',
          title: 'Award Unscramble',
          prompt: 'Unscramble the letters P · Y · H · O · R · T to name the prize missing from the glass case.',
          answer: 'TROPHY',
          rewardDigit: '1',
        },
        {
          id: 'p2-num',
          type: 'numerical',
          title: 'Scoreboard Step',
          prompt: 'What number continues the sequence: 5, 10, 15, ?',
          answer: '20',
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
      prompt: 'Clear all four fest-control desks simultaneously and submit the 4-digit reward code.',
      code: '4173',
      hint: 'Each station multiplies or rearranges a simple backstage clue. Submit the four reward digits left-to-right.',
      challenges: [
        {
          id: 'p3-logic',
          type: 'logic',
          title: 'Badge Queue',
          prompt: 'Red badge is behind Green. Blue badge is first in line. Which color badge is at the front?',
          answer: 'BLUE',
          rewardDigit: '4',
        },
        {
          id: 'p3-visual',
          type: 'visual',
          title: 'Stage Light Array',
          prompt: 'Count the total number of spotlights shown in the 3 × 4 stage array.',
          visual: { kind: 'dot-grid', caption: '3 rows × 4 spotlights' },
          answer: '12',
          rewardDigit: '1',
        },
        {
          id: 'p3-word',
          type: 'word',
          title: 'Backstage Word',
          prompt: 'Unscramble G · A · T · E · S to name where the headline band performs.',
          answer: 'STAGE',
          rewardDigit: '7',
        },
        {
          id: 'p3-num',
          type: 'numerical',
          title: 'Tempo Multiplier',
          prompt: 'Find the missing value in the sequence: 3, 9, ?, 81',
          answer: '27',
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
      prompt: 'Bring all four optics diagnostic modules online to assemble the 4-digit airlock code.',
      code: '9048',
      hint: 'Complete the square-number sequence and unscramble the light-splitting crystal.',
      challenges: [
        {
          id: 'p4-logic',
          type: 'logic',
          title: 'Power Check',
          prompt: 'All lasers require power. Room 4 has zero power. Is the laser in Room 4 active? (YES or NO)',
          answer: 'NO',
          rewardDigit: '9',
        },
        {
          id: 'p4-visual',
          type: 'visual',
          title: 'Calibration Wedges',
          prompt: 'Each calibration dial adds 2 more shaded wedges: 2, 4, 6. How many wedges are shaded on the 4th dial?',
          visual: { kind: 'wedge-sequence', caption: '2 → 4 → 6 → ?' },
          answer: '8',
          rewardDigit: '0',
        },
        {
          id: 'p4-word',
          type: 'word',
          title: 'Optics Unscramble',
          prompt: 'Unscramble S · I · R · P · M to name the glass block that splits white light into a rainbow.',
          answer: 'PRISM',
          rewardDigit: '4',
        },
        {
          id: 'p4-num',
          type: 'numerical',
          title: 'Square Growth',
          prompt: 'What comes next: 1, 4, 9, 16, ?',
          answer: '25',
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
      prompt: 'Solve all four archive stations together to unlock the final gallery code.',
      code: '2654',
      hint: 'Two 180° turns cancel out! Count the dots across all four rows of the triangle.',
      challenges: [
        {
          id: 'p5-logic',
          type: 'logic',
          title: 'Compass Bearing',
          prompt: 'Facing North, you turn 90° right, then 180°, then 180° again. Which direction are you facing?',
          answer: 'EAST',
          rewardDigit: '2',
        },
        {
          id: 'p5-visual',
          type: 'visual',
          title: 'Bookmark Triangle',
          prompt: 'How many total dots form this 4-row triangular seal (1 + 2 + 3 + 4)?',
          visual: { kind: 'dot-triangle', caption: '4-row triangular seal' },
          answer: '10',
          rewardDigit: '6',
        },
        {
          id: 'p5-word',
          type: 'word',
          title: 'Archive Unscramble',
          prompt: 'Unscramble T · A · U · L · V to name the secure room that guards rare manuscripts.',
          answer: 'VAULT',
          rewardDigit: '5',
        },
        {
          id: 'p5-num',
          type: 'numerical',
          title: 'Doubling Ledger',
          prompt: 'What number comes next: 6, 12, 24, ?',
          answer: '48',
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
