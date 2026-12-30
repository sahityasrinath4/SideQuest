export interface ScenarioMetrics {
  budget: number; // raw score 0-100
  satisfaction: number;
  participation: number;
  readiness: number;
}

export interface ScenarioChoice {
  id: string;
  name: string;
  cost: number;
  description: string;
  requires?: string[]; // choice IDs this depends on
  effects: Partial<ScenarioMetrics>;
  tag: string;
}

export interface EventConsequence {
  conditionHasChoice?: string;
  conditionMissingChoice?: string;
  budgetDelta?: number;
  metricsDelta: Partial<ScenarioMetrics>;
  explanation: string;
}

export interface ScenarioEventResponse {
  id: string;
  label: string;
  cost: number;
  refundChoiceId?: string; // if cancelling/refunding an existing choice
  description: string;
  consequences: EventConsequence[];
}

export interface ScenarioEvent {
  id: string;
  title: string;
  headline: string;
  description: string;
  responses: ScenarioEventResponse[];
}

export interface PlotTwistScenario {
  id: string;
  title: string;
  subtitle: string;
  initialBudget: number;
  currencySymbol: string;
  defaultWeights: {
    budget: number;
    satisfaction: number;
    participation: number;
    readiness: number;
  };
  choices: ScenarioChoice[];
  events: ScenarioEvent[];
}

export function validateScenario(scn: PlotTwistScenario): string[] {
  const errors: string[] = [];
  if (scn.initialBudget <= 0) errors.push('Initial budget must be greater than zero.');
  const ids = new Set(scn.choices.map((c) => c.id));
  if (ids.size !== scn.choices.length) errors.push('Duplicate choice IDs found.');
  for (const c of scn.choices) {
    if (c.cost < 0) errors.push(`Choice "${c.name}" has negative cost.`);
    if (c.cost > scn.initialBudget) errors.push(`Choice "${c.name}" exceeds total initial budget.`);
    for (const req of c.requires ?? []) {
      if (!ids.has(req)) errors.push(`Choice "${c.name}" depends on unknown choice "${req}".`);
    }
  }
  for (const ev of scn.events) {
    if (ev.responses.length < 2) errors.push(`Event "${ev.title}" must have at least 2 valid responses.`);
    for (const r of ev.responses) {
      if (r.refundChoiceId && !ids.has(r.refundChoiceId)) {
        errors.push(`Response "${r.label}" references unknown refund choice "${r.refundChoiceId}".`);
      }
    }
  }
  return errors;
}

export const DEFAULT_SCENARIOS: PlotTwistScenario[] = [
  {
    id: 'scn-college-fest',
    title: 'College Cultural Festival',
    subtitle: 'You have been appointed to organise your college\'s biggest cultural festival. You have ₹1,00,000. Make it unforgettable.',
    initialBudget: 100000,
    currencySymbol: '₹',
    defaultWeights: { budget: 20, satisfaction: 30, participation: 25, readiness: 25 },
    choices: [
      { id: 'cf-celeb', name: 'Celebrity Performance', cost: 50000, tag: 'Headliner', description: 'Massive crowd pull and Instagram hype — but eats half your budget.', effects: { satisfaction: 34, participation: 32, readiness: -5 } },
      { id: 'cf-food', name: 'Food Stalls & Street Market', cost: 20000, tag: 'Experience', description: 'Keeps students happy and hanging around all evening.', effects: { satisfaction: 22, participation: 14, readiness: 4 } },
      { id: 'cf-marketing', name: 'Marketing Campaign', cost: 15000, tag: 'Reach', description: 'Posters, reels, and campus ambassadors to boost turnout.', effects: { participation: 28, satisfaction: 8, readiness: 5 } },
      { id: 'cf-stage', name: 'Pro Stage & Lighting', cost: 30000, tag: 'Production', description: 'Concert-grade audio, LED backdrop, and lighting rig.', effects: { satisfaction: 26, readiness: 22, participation: 10 } },
      { id: 'cf-backup', name: 'Indoor Backup Venue', cost: 20000, tag: 'Safety', description: 'Pre-booked auditorium in case weather ruins the open ground.', effects: { readiness: 34, satisfaction: 4 } },
      { id: 'cf-comps', name: 'Student Competitions', cost: 10000, tag: 'Community', description: 'Battle of bands, dance-off, and art jams with cash prizes.', effects: { participation: 26, satisfaction: 16, readiness: 8 } },
    ],
    events: [
      {
        id: 'cf-ev-rain',
        title: 'Heavy Rain Predicted!',
        headline: 'Storm clouds roll in 3 hours before opening.',
        description: 'Meteorologists warn of heavy showers all evening. How does your committee react?',
        responses: [
          {
            id: 'cf-rain-indoor',
            label: 'Shift indoors / emergency marquee',
            cost: 0,
            description: 'Move performances under shelter. Huge edge if you pre-booked the indoor backup venue!',
            consequences: [
              { conditionHasChoice: 'cf-backup', metricsDelta: { readiness: 18, satisfaction: 10 }, explanation: 'Your pre-booked indoor backup venue saved the night smoothly!' },
              { conditionMissingChoice: 'cf-backup', budgetDelta: -25000, metricsDelta: { readiness: -12, satisfaction: -10 }, explanation: 'Without a backup venue, scrambling for tents cost ₹25,000 extra and delayed sets.' },
            ],
          },
          {
            id: 'cf-rain-poncho',
            label: 'Open-air rain dance + ponchos',
            cost: 12000,
            description: 'Turn chaos into college legend with raincoats and plastic stage tarps.',
            consequences: [
              { conditionHasChoice: 'cf-stage', metricsDelta: { satisfaction: 14, participation: 12, readiness: -8 }, explanation: 'Your pro stage rig handled the weather cover and students loved the rain vibe!' },
              { conditionMissingChoice: 'cf-stage', metricsDelta: { satisfaction: -14, readiness: -18, participation: -8 }, explanation: 'Basic speakers struggled in the rain causing sound cuts.' },
            ],
          },
          {
            id: 'cf-rain-delay',
            label: 'Delay festival by 2 hours',
            cost: 5000,
            description: 'Hold doors and hope the sky clears before sunset.',
            consequences: [
              { metricsDelta: { participation: -10, readiness: 4, satisfaction: -6 }, explanation: 'Some commuters left early, though the core crowd stayed.' },
            ],
          },
        ],
      },
      {
        id: 'cf-ev-celeb',
        title: 'Celebrity Just Cancelled!',
        headline: 'Your headliner\'s flight was grounded.',
        description: 'Whether you booked them or not, social media rumors are flying. Decide your next move.',
        responses: [
          {
            id: 'cf-cel-indie',
            label: 'Book viral local indie band',
            cost: 15000,
            refundChoiceId: 'cf-celeb',
            description: 'Recover celebrity deposit (if booked) and hire campus-favorite indie artists.',
            consequences: [
              { conditionHasChoice: 'cf-celeb', budgetDelta: 40000, metricsDelta: { satisfaction: 10, participation: 8, readiness: 8 }, explanation: 'Recovered ₹40,000 celebrity fee and the indie band crushed it!' },
              { conditionMissingChoice: 'cf-celeb', metricsDelta: { satisfaction: 14, participation: 12, readiness: 6 }, explanation: 'Bonus indie band surprised everyone without ever risking a celebrity!' },
            ],
          },
          {
            id: 'cf-cel-students',
            label: 'Expand student open-mic finale',
            cost: 5000,
            refundChoiceId: 'cf-celeb',
            description: 'Put campus talent centre stage and double prize pools.',
            consequences: [
              { conditionHasChoice: 'cf-comps', budgetDelta: 35000, metricsDelta: { participation: 20, satisfaction: 12, readiness: 10 }, explanation: 'Your competition setup turned the open-mic finale into a massive hit!' },
              { conditionMissingChoice: 'cf-comps', metricsDelta: { participation: 8, satisfaction: -4, readiness: 2 }, explanation: 'Crowd enjoyed the energy, though running it without prior comps setup was bumpy.' },
            ],
          },
          {
            id: 'cf-cel-video',
            label: 'Live Q&A stream + DJ night',
            cost: 10000,
            description: 'Bring in a campus DJ while streaming the artist remotely.',
            consequences: [
              { metricsDelta: { satisfaction: 6, participation: 4, readiness: 4 }, explanation: 'Steady save that kept the dance floor moving.' },
            ],
          },
        ],
      },
      {
        id: 'cf-ev-sponsor',
        title: 'Surprise Sponsor Appears!',
        headline: 'A buzzing beverage brand offers ₹30,000 cash.',
        description: 'Choose which condition you accept to lock in the sponsorship.',
        responses: [
          {
            id: 'cf-sp-stage',
            label: 'Full stage branding (+₹30,000)',
            cost: 0,
            description: 'Huge banners everywhere in exchange for immediate cash funding.',
            consequences: [
              { budgetDelta: 30000, metricsDelta: { readiness: 8, satisfaction: -4 }, explanation: 'Secured ₹30,000 boost with slight banner clutter.' },
            ],
          },
          {
            id: 'cf-sp-samples',
            label: 'Free drink zone (+₹20,000)',
            cost: 0,
            description: 'Smaller cheque, but every attendee gets chilled mocktails!',
            consequences: [
              { budgetDelta: 20000, metricsDelta: { satisfaction: 16, participation: 12 }, explanation: 'Students loved the free drinks and budget got a healthy boost!' },
            ],
          },
          {
            id: 'cf-sp-decline',
            label: 'Decline & keep indie vibe',
            cost: 0,
            description: 'Stay sponsor-free and boost pure student authenticity.',
            consequences: [
              { metricsDelta: { satisfaction: 10, readiness: 4, participation: 6 }, explanation: 'Pure student-run credibility won applause, no extra cash needed.' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'scn-startup-launch',
    title: 'Startup Product Launch',
    subtitle: 'Your student startup just raised a ₹1,20,000 campus pilot grant. Ship version 1.0 and win early adopters!',
    initialBudget: 120000,
    currencySymbol: '₹',
    defaultWeights: { budget: 25, satisfaction: 30, participation: 25, readiness: 20 },
    choices: [
      { id: 'sl-dev', name: 'Polish Core Mobile App', cost: 45000, tag: 'Product', description: 'Rock-solid UX, fast load times, and bug squashing.', effects: { satisfaction: 30, readiness: 26, participation: 6 } },
      { id: 'sl-creators', name: 'Campus Creator Reels', cost: 25000, tag: 'Growth', description: 'Hire 10 relatable campus micro-creators to demo the app.', effects: { participation: 32, satisfaction: 12 } },
      { id: 'sl-cloud', name: 'Auto-Scaling Cloud Servers', cost: 20000, tag: 'Infra', description: 'Prevents downtime during sudden viral spikes.', effects: { readiness: 34, satisfaction: 6 } },
      { id: 'sl-merch', name: 'Stickers & Pop-up Booth', cost: 15000, tag: 'Brand', description: 'Eye-catching campus booth with freebie stickers and demos.', effects: { participation: 22, satisfaction: 16, readiness: 4 } },
      { id: 'sl-support', name: 'Live Beta Support Squad', cost: 15000, tag: 'Care', description: 'Fast WhatsApp helpdesk for onboarding first 500 users.', effects: { satisfaction: 22, readiness: 18 } },
      { id: 'sl-legal', name: 'Privacy & Terms Audit', cost: 10000, tag: 'Trust', description: 'Keep user data clean and investor-ready from day one.', effects: { readiness: 24, satisfaction: 8 } },
    ],
    events: [
      {
        id: 'sl-ev-viral',
        title: 'Viral Traffic Spike!',
        headline: 'Your reel just hit 250K views overnight!',
        description: '4,000 students are trying to sign up at once. How do you handle it?',
        responses: [
          {
            id: 'sl-vir-scale',
            label: 'Let infrastructure absorb spike',
            cost: 0,
            description: 'Keep signups wide open.',
            consequences: [
              { conditionHasChoice: 'sl-cloud', metricsDelta: { participation: 22, satisfaction: 16, readiness: 14 }, explanation: 'Auto-scaling handled 4,000 users without a single blip!' },
              { conditionMissingChoice: 'sl-cloud', budgetDelta: -20000, metricsDelta: { satisfaction: -18, readiness: -16, participation: -6 }, explanation: 'Servers crashed for 3 hours and emergency cloud credits cost ₹20,000.' },
            ],
          },
          {
            id: 'sl-vir-waitlist',
            label: 'Roll out invite-only waitlist',
            cost: 5000,
            description: 'Throttle traffic safely while creating exclusivity hype.',
            consequences: [
              { metricsDelta: { readiness: 16, participation: 10, satisfaction: 8 }, explanation: 'Smart move — scarcity drove FOMO and kept the app snappy.' },
            ],
          },
          {
            id: 'sl-vir-lite',
            label: 'Turn off heavy features temporarily',
            cost: 0,
            description: 'Switch to lightweight mode so core flow stays alive.',
            consequences: [
              { metricsDelta: { readiness: 12, satisfaction: -6, participation: 8 }, explanation: 'Core app survived, though users missed the shiny extras.' },
            ],
          },
        ],
      },
      {
        id: 'sl-ev-copycat',
        title: 'Copycat Competitor Launches!',
        headline: 'A rival club releases a clone for free.',
        description: 'They copied your landing page almost word for word.',
        responses: [
          {
            id: 'sl-cop-quality',
            label: 'Double down on UX & user care',
            cost: 10000,
            description: 'Ship a rapid update and personally thank early adopters.',
            consequences: [
              { conditionHasChoice: 'sl-support', metricsDelta: { satisfaction: 22, readiness: 12, participation: 10 }, explanation: 'Your support squad turned early users into fiercely loyal fans!' },
              { conditionMissingChoice: 'sl-support', metricsDelta: { satisfaction: 8, participation: 6 }, explanation: 'Product polish helped, though support inbox overflowed.' },
            ],
          },
          {
            id: 'sl-cop-collab',
            label: 'Challenge them to a live pitch-off',
            cost: 0,
            description: 'Turn drama into massive free publicity on campus.',
            consequences: [
              { metricsDelta: { participation: 20, satisfaction: 10, readiness: -4 }, explanation: 'Campus loved the boldness and signups jumped!' },
            ],
          },
          {
            id: 'sl-cop-ignore',
            label: 'Stay heads-down on roadmap',
            cost: 0,
            description: 'Ignore distractions and protect your runway.',
            consequences: [
              { metricsDelta: { readiness: 10, satisfaction: 4, participation: -4 }, explanation: 'Calm leadership kept engineering focused.' },
            ],
          },
        ],
      },
      {
        id: 'sl-ev-angel',
        title: 'Alumni Angel Steps In!',
        headline: 'An alumnus offers ₹25,000 bridge funding.',
        description: 'Pick the deal terms that match your goals.',
        responses: [
          {
            id: 'sl-ang-equity',
            label: 'Take ₹25,000 for 5% advisory equity',
            cost: 0,
            description: 'Gain cash plus mentorship.',
            consequences: [
              { budgetDelta: 25000, metricsDelta: { readiness: 12, satisfaction: 6 }, explanation: 'Extra cash and experienced advice boosted launch readiness.' },
            ],
          },
          {
            id: 'sl-ang-grant',
            label: 'Trade free demo access (+₹15,000)',
            cost: 0,
            description: 'No equity given; showcase at alumni summit.',
            consequences: [
              { budgetDelta: 15000, metricsDelta: { participation: 16, satisfaction: 12 }, explanation: 'Cleanest cap table plus instant alumni buzz!' },
            ],
          },
          {
            id: 'sl-ang-pass',
            label: 'Bootstrap independently',
            cost: 0,
            description: 'Keep 100% ownership and full agility.',
            consequences: [
              { metricsDelta: { satisfaction: 8, readiness: 6 }, explanation: 'Complete creative freedom kept the team proud and lean.' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'scn-college-trip',
    title: 'College Trip Planning',
    subtitle: 'Plan a 3-day weekend adventure for 40 classmates with ₹80,000 total budget. Keep everyone safe, hyped, and on time!',
    initialBudget: 80000,
    currencySymbol: '₹',
    defaultWeights: { budget: 25, satisfaction: 30, participation: 20, readiness: 25 },
    choices: [
      { id: 'ct-bus', name: 'AC Sleeper Coach', cost: 28000, tag: 'Transit', description: 'Reliable private bus with reclining seats and charging ports.', effects: { satisfaction: 24, readiness: 26 } },
      { id: 'ct-resort', name: 'Hillview Homestay', cost: 30000, tag: 'Stay', description: 'Cozy group cottages with campfire lawn.', effects: { satisfaction: 30, readiness: 18, participation: 10 } },
      { id: 'ct-food', name: 'All-Meals Buffet Deal', cost: 16000, tag: 'Food', description: 'Breakfast, lunch, and bonfire snacks sorted.', effects: { satisfaction: 22, participation: 14, readiness: 8 } },
      { id: 'ct-med', name: 'First-Aid & Emergency Fund', cost: 10000, tag: 'Safety', description: 'Dedicated meds kit, backup cab contact, and buffer.', effects: { readiness: 34, satisfaction: 6 } },
      { id: 'ct-trek', name: 'Guided Sunrise Trek', cost: 12000, tag: 'Activity', description: 'Local mountain guide and sunrise viewpoints.', effects: { participation: 28, satisfaction: 22 } },
      { id: 'ct-media', name: 'Drone & Trip Film Crew', cost: 8000, tag: 'Memories', description: 'Aftermovie reel every classmate shares forever.', effects: { satisfaction: 18, participation: 12 } },
    ],
    events: [
      {
        id: 'ct-ev-bus',
        title: 'Flat Tyre on the Highway!',
        headline: 'The bus pulls over 40 km from the homestay.',
        description: 'Sun is setting and snacks are running low.',
        responses: [
          {
            id: 'ct-bus-backup',
            label: 'Dispatch local shuttle cabs',
            cost: 8000,
            description: 'Move everyone smoothly while the coach repairs.',
            consequences: [
              { conditionHasChoice: 'ct-med', budgetDelta: 4000, metricsDelta: { readiness: 18, satisfaction: 14 }, explanation: 'Your emergency fund covered half the shuttle hassle — zero panic!' },
              { conditionMissingChoice: 'ct-med', budgetDelta: -6000, metricsDelta: { readiness: -10, satisfaction: -6 }, explanation: 'Last-minute cabs cost extra, eating into your savings.' },
            ],
          },
          {
            id: 'ct-bus-jam',
            label: 'Roadside acoustic jam session',
            cost: 0,
            description: 'Wait 45 minutes with guitars and group games.',
            consequences: [
              { metricsDelta: { satisfaction: 14, participation: 16, readiness: -6 }, explanation: 'Turned a breakdown into the funniest memory of the trip!' },
            ],
          },
          {
            id: 'ct-bus-walk',
            label: 'Drop bags & hike to nearby café',
            cost: 4000,
            description: 'Get chai and regroup safely indoors.',
            consequences: [
              { metricsDelta: { satisfaction: 10, readiness: 6, participation: 6 }, explanation: 'Warm chai cured the highway fatigue instantly.' },
            ],
          },
        ],
      },
      {
        id: 'ct-ev-fog',
        title: 'Dense Fog Cancels Sunrise!',
        headline: 'Visibility at the peak is 15 metres.',
        description: 'Local rangers advise against the dawn climb.',
        responses: [
          {
            id: 'ct-fog-swap',
            label: 'Swap to waterfall picnic',
            cost: 4000,
            description: 'Lower altitude trail with stunning scenery.',
            consequences: [
              { conditionHasChoice: 'ct-trek', metricsDelta: { satisfaction: 18, participation: 18, readiness: 10 }, explanation: 'Your local guide knew a secret waterfall trail that blew minds!' },
              { conditionMissingChoice: 'ct-trek', metricsDelta: { satisfaction: 4, readiness: 4 }, explanation: 'Nice walk, though a bit unorganised without a local guide.' },
            ],
          },
          {
            id: 'ct-fog-sleep',
            label: 'Sleep in + late brunch tournament',
            cost: 0,
            description: 'Unanimous applause from exhausted students.',
            consequences: [
              { metricsDelta: { satisfaction: 14, readiness: 12, participation: 8 }, explanation: 'Honestly everyone was secretly thrilled to skip a 4 AM alarm!' },
            ],
          },
          {
            id: 'ct-fog-photo',
            label: 'Moody misty photo walk',
            cost: 0,
            description: 'Lean into the aesthetic fog around camp.',
            consequences: [
              { conditionHasChoice: 'ct-media', metricsDelta: { satisfaction: 16, participation: 10 }, explanation: 'The drone crew captured cinema-grade misty reels!' },
              { conditionMissingChoice: 'ct-media', metricsDelta: { satisfaction: 8, participation: 6 }, explanation: 'Fun phone photos kept spirits high.' },
            ],
          },
        ],
      },
      {
        id: 'ct-ev-discount',
        title: 'Group Cashback Offer!',
        headline: 'Your booking partner offers a surprise perk.',
        description: 'Choose the best bonus for your squad.',
        responses: [
          {
            id: 'ct-dis-cash',
            label: 'Take ₹12,000 refund',
            cost: 0,
            description: 'Return money directly to the trip budget.',
            consequences: [
              { budgetDelta: 12000, metricsDelta: { readiness: 8 }, explanation: 'Classmates got a tidy refund back in their wallets!' },
            ],
          },
          {
            id: 'ct-dis-bonfire',
            label: 'Free live bonfire + BBQ upgrade',
            cost: 0,
            description: 'Unforgettable final night under the stars.',
            consequences: [
              { metricsDelta: { satisfaction: 22, participation: 16 }, explanation: 'Best closing night in college history!' },
            ],
          },
          {
            id: 'ct-dis-tree',
            label: 'Donate perk to eco-trail cleanup',
            cost: 0,
            description: 'Leave the mountains cleaner than you found them.',
            consequences: [
              { metricsDelta: { satisfaction: 14, readiness: 12, participation: 12 }, explanation: 'Everyone left proud with great campus karma.' },
            ],
          },
        ],
      },
    ],
  },
];
