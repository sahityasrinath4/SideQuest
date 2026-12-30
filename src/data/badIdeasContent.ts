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
  { id: 'pt_01', text: 'Your product now costs ₹50,000!' },
  { id: 'pt_02', text: 'Your customers are exclusively senior citizens!' },
  { id: 'pt_03', text: 'Your biggest competitor is giving it away for free!' },
  { id: 'pt_04', text: 'You cannot mention its primary feature anymore!' },
  { id: 'pt_05', text: 'Your product must now be sold to aliens!' },
  { id: 'pt_06', text: 'Pitch it as if it is a top-secret government project!' },
  { id: 'pt_07', text: 'Every sentence must end with the word "maybe".' },
  { id: 'pt_08', text: 'You just got sued — rebrand it on the spot!' },
  { id: 'pt_09', text: 'Your investor is a very impatient toddler!' },
  { id: 'pt_10', text: 'It only works on Tuesdays between 2 PM and 3 PM!' },
  { id: 'pt_11', text: 'Sell it like a tragic Bollywood love story!' },
  { id: 'pt_12', text: 'It comes with a mandatory emotional support manual!' },
  { id: 'pt_13', text: 'You can only sell it to people who own 3 or more cats!' },
  { id: 'pt_14', text: 'One teammate must dramatically whisper the rest of the pitch!' },
  { id: 'pt_15', text: 'It is actually made 100% out of recycled exam papers!' },
  { id: 'pt_16', text: 'Your product accidentally went viral as a wedding gift!' },
  { id: 'pt_17', text: 'It weighs 45 kilograms and has no handle!' },
  { id: 'pt_18', text: 'Convince us it will save the planet in 20 seconds!' },
  { id: 'pt_19', text: 'It plays a kazoo jingle every time you touch it!' },
  { id: 'pt_20', text: 'Sell it as a luxury subscription box!' },
  { id: 'pt_21', text: 'Your CEO just ran off to join the circus — address it!' },
  { id: 'pt_22', text: 'You must now target strictly gym bros!' },
  { id: 'pt_23', text: 'It requires Wi-Fi, 4 AA batteries, and a blood oath!' },
  { id: 'pt_24', text: 'Pitch the rest like a sports commentator calling the final minute!' },
  { id: 'pt_25', text: 'It is banned in 14 countries for being too cool!' },
  { id: 'pt_26', text: 'Your target audience is medieval knights!' },
  { id: 'pt_27', text: 'It shrinks slightly every time someone compliments it!' },
  { id: 'pt_28', text: 'You just realized you accidentally pitched the box, not the product!' },
  { id: 'pt_29', text: 'Finish the pitch by naming a celebrity who secretly uses it!' },
  { id: 'pt_30', text: 'Double the price and claim it is "limited edition"!' },
];
