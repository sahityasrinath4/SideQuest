export interface BadIdeaProduct {
  id: string;
  name: string;
  tagline: string;
}

export interface PitchPlotTwist {
  id: string;
  text: string;
}

export const DEFAULT_BAD_IDEAS: BadIdeaProduct[] = [
  { id: 'bi_01', name: 'An umbrella with holes', tagline: 'For maximum aerodynamic drizzle enjoyment.' },
  { id: 'bi_02', name: 'An alarm clock that runs away', tagline: 'Because waking up should be cardio.' },
  { id: 'bi_03', name: 'A subscription for one sip of coffee', tagline: 'Delivered warm, once a month.' },
  { id: 'bi_04', name: 'Waterproof water', tagline: 'Stay hydrated without getting wet.' },
  { id: 'bi_05', name: 'A pillow that wakes you up every 5 minutes', tagline: 'Never oversleep a nap again.' },
  { id: 'bi_06', name: 'A shoe that only walks backwards', tagline: 'Moonwalk straight to your morning class.' },
  { id: 'bi_07', name: 'A gym membership for plants', tagline: 'Help your succulents get shredded.' },
  { id: 'bi_08', name: 'A restaurant that serves invisible food', tagline: 'Zero calories, infinite imagination.' },
  { id: 'bi_09', name: 'Noise-amplifying headphones', tagline: 'Hear your roommate chewing in 8K Dolby.' },
  { id: 'bi_10', name: 'Scented Wi-Fi router', tagline: 'Smells like buffering.' },
  { id: 'bi_11', name: 'Solar-powered flashlight', tagline: 'Works best in broad daylight.' },
  { id: 'bi_12', name: 'Inflatable dartboard', tagline: 'Play once, remember forever.' },
  { id: 'bi_13', name: 'A chair with only two legs', tagline: 'Turns sitting into a core workout.' },
  { id: 'bi_14', name: 'Left-hand-only chopsticks', tagline: 'Inclusive for one exact side of humanity.' },
  { id: 'bi_15', name: 'A toaster that takes 4 hours', tagline: 'Slow-cooked toast for artisan mornings.' },
  { id: 'bi_16', name: 'Bluetooth rocks', tagline: 'They pair. They do nothing. They look loyal.' },
  { id: 'bi_17', name: 'Edible textbooks', tagline: 'Digest the syllabus literally.' },
  { id: 'bi_18', name: 'A phone charger with a 4-inch cable', tagline: 'Stay grounded near the wall outlet.' },
  { id: 'bi_19', name: 'Socks with built-in puddles', tagline: 'That fresh monsoon feeling indoors.' },
  { id: 'bi_20', name: 'A mirror that compliments you aggressively', tagline: 'Self-esteem at 140 decibels.' },
  { id: 'bi_21', name: 'Square bicycle wheels', tagline: 'Great for flat surfaces… eventually.' },
  { id: 'bi_22', name: 'Air-conditioned sweaters', tagline: 'Winter fashion for heatwaves.' },
  { id: 'bi_23', name: 'A silent alarm siren for libraries', tagline: 'Judges you with aggressive blinking.' },
  { id: 'bi_24', name: 'Pre-tangled earphones', tagline: 'Skip the wait and dive straight into frustration.' },
  { id: 'bi_25', name: 'A calendar with only Mondays', tagline: 'Consistency is the key to success.' },
  { id: 'bi_26', name: 'Dehydrated ice cubes', tagline: 'Just add water and wait 6 hours.' },
  { id: 'bi_27', name: 'An eraser that leaves glitter behind', tagline: 'Turn every mistake into a festival.' },
  { id: 'bi_28', name: 'Rent-a-pigeon messaging service', tagline: 'Slow, unreliable, wonderfully vintage.' },
  { id: 'bi_29', name: 'Sunglasses for indoor exams', tagline: 'Hide the panic in style.' },
  { id: 'bi_30', name: 'A tiny umbrella for your phone only', tagline: 'You get soaked; your reels stay dry.' },
];

export const DEFAULT_PITCH_TWISTS: PitchPlotTwist[] = [
  { id: 'pt_01', text: 'It was just banned in 14 countries for catching fire during unboxing.' },
  { id: 'pt_02', text: 'Independent lab tests show it stops working permanently after 11 minutes.' },
  { id: 'pt_03', text: 'A whistle-blower revealed it smells strongly like wet gym socks once warmed up.' },
  { id: 'pt_04', text: 'It accidentally deletes one random photo from every phone within 3 metres.' },
  { id: 'pt_05', text: 'The product emits a loud foghorn sound every single time it is used.' },
  { id: 'pt_06', text: 'Its outer coating stains everything it touches bright neon orange forever.' },
  { id: 'pt_07', text: 'Every batch ships missing the single most important component.' },
  { id: 'pt_08', text: 'Consumer safety testers discovered it actually makes the original problem twice as bad.' },
  { id: 'pt_09', text: 'It leaks sticky grey foam whenever humidity goes above 40%.' },
  { id: 'pt_10', text: 'The entire first production run was accidentally built upside down.' },
  { id: 'pt_11', text: 'It weighs 38 kilograms and breaks immediately if dragged across a floor.' },
  { id: 'pt_12', text: 'It secretly logs a user’s worst typos and emails them to their landlord.' },
  { id: 'pt_13', text: 'The product refuses to turn on unless it is actively raining indoors.' },
  { id: 'pt_14', text: 'A recalled rival version is practically identical, except safer and cheaper.' },
  { id: 'pt_15', text: 'It leaves behind a stubborn layer of fine glitter that never washes off.' },
  { id: 'pt_16', text: 'It attracts swarms of pigeons from up to 2 kilometres away.' },
  { id: 'pt_17', text: 'It runs exclusively on an obsolete battery discontinued in 1998.' },
  { id: 'pt_18', text: 'Overheating causes it to scream out random failed passwords in public.' },
  { id: 'pt_19', text: 'Three health boards just listed it as a mild hazard to common houseplants.' },
  { id: 'pt_20', text: 'The glue dissolves completely if anyone even breathes near it.' },
  { id: 'pt_21', text: 'It vibrates violently enough to knock everything off a wooden table.' },
  { id: 'pt_22', text: 'A factory error filled every unit with twice the legal amount of static electricity.' },
  { id: 'pt_23', text: 'It voids every warranty of every other object sitting inside the same room.' },
  { id: 'pt_24', text: 'It shrinks by half every single time it gets wiped with a dry cloth.' },
  { id: 'pt_25', text: 'Users discovered it broadcasts its own embarrassing error noises over nearby Bluetooth speakers.' },
  { id: 'pt_26', text: 'The packaging contains a huge warning label that says "Do not rely on this in any situation."' },
  { id: 'pt_27', text: 'It gets irreversibly stuck to the first surface it rests on for more than 10 seconds.' },
  { id: 'pt_28', text: 'Its built-in timer randomly jumps forward by 4 hours every Tuesday.' },
  { id: 'pt_29', text: 'Reviews universally agree it tastes, smells, and feels like expired cardboard.' },
  { id: 'pt_30', text: 'It produces a small, harmless cloud of black smoke every time it succeeds.' },
];
