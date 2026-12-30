export type PicturePerfectDifficulty = 'easy' | 'medium' | 'hard';

export interface PicturePerfectOption {
  id: string; // stable image ID used for validation & aggregation (never option letter!)
  imageUrl: string;
  label: string; // internal description for host preview & alt text (hidden from Guessers during play)
}

export interface PicturePerfectSet {
  id: string;
  title: string;
  theme: string;
  difficulty: PicturePerfectDifficulty;
  options: [
    PicturePerfectOption,
    PicturePerfectOption,
    PicturePerfectOption,
    PicturePerfectOption,
  ];
  isCustom?: boolean;
}

export function resolveAssetUrl(relativePath: string): string {
  if (/^(https?:|data:|blob:)/i.test(relativePath)) {
    return relativePath;
  }
  const base =
    typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL
      ? (import.meta as { env: { BASE_URL: string } }).env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

function rasterSet(
  id: string,
  title: string,
  theme: string,
  difficulty: PicturePerfectDifficulty,
  labels: [string, string, string, string]
): PicturePerfectSet {
  return {
    id,
    title,
    theme,
    difficulty,
    options: [
      { id: `${id}-opt-1`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/a.jpg`), label: labels[0] },
      { id: `${id}-opt-2`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/b.jpg`), label: labels[1] },
      { id: `${id}-opt-3`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/c.jpg`), label: labels[2] },
      { id: `${id}-opt-4`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/d.jpg`), label: labels[3] },
    ],
  };
}

function vectorSet(
  id: string,
  title: string,
  theme: string,
  difficulty: PicturePerfectDifficulty,
  labels: [string, string, string, string]
): PicturePerfectSet {
  return {
    id,
    title,
    theme,
    difficulty,
    options: [
      { id: `${id}-opt-1`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/a.svg`), label: labels[0] },
      { id: `${id}-opt-2`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/b.svg`), label: labels[1] },
      { id: `${id}-opt-3`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/c.svg`), label: labels[2] },
      { id: `${id}-opt-4`, imageUrl: resolveAssetUrl(`assets/picture-perfect/${id}/d.svg`), label: labels[3] },
    ],
  };
}

export const DEFAULT_PICTURE_PERFECT_SETS: PicturePerfectSet[] = [
  rasterSet('set-01', 'Elephant on Wheels', 'Animals Doing Human Activities', 'easy', [
    'Blue elephant riding a bicycle with a yellow umbrella',
    'Pink elephant riding a bicycle with a yellow umbrella',
    'Blue elephant riding a scooter with a red umbrella',
    'Blue elephant riding a bicycle with a red umbrella',
  ]),
  rasterSet('set-02', 'Cat Barista Cafe', 'Strange Restaurant Situations', 'medium', [
    'Orange cat, green apron, round glasses, croissant',
    'Gray tuxedo cat, green apron, round glasses, croissant',
    'Orange cat, red apron, round glasses, pink donut',
    'Orange cat, red apron, red bow tie (no glasses), croissant',
  ]),
  rasterSet('set-03', 'Penguin Professor', 'Ridiculous Classroom Situations', 'medium', [
    'Graduation cap, wooden pointer stick, red apple',
    'Party hat, wooden pointer stick, red apple',
    'Graduation cap, white chalk stick, blue mug',
    'Party hat, white chalk stick, blue mug',
  ]),
  rasterSet('set-04', 'Frog DJ Festival', 'Unusual College Festival Scenes', 'medium', [
    'Purple headphones, yellow microphone, pink balloons',
    'Gold star sunglasses, yellow microphone, pink balloons',
    'Purple headphones, blue soda cup, orange balloons',
    'Gold star sunglasses, blue soda cup, orange balloons',
  ]),
  rasterSet('set-05', 'Dog Chef Kitchen', 'Strange Restaurant Situations', 'hard', [
    'Golden retriever, white chef hat, pizza, red tomatoes',
    'Gray husky, white chef hat, pizza, red tomatoes',
    'Golden retriever, striped hat, pancakes, green peppers',
    'Golden retriever, striped hat, pizza, green peppers',
  ]),
  rasterSet('set-06', 'Astronaut Noodles', 'Unexpected Combinations', 'hard', [
    'Red stripes, ramen, chopsticks, floating orange cat',
    'Blue stripes, ramen, fork, floating orange cat',
    'Red stripes, spaghetti, chopsticks, floating robot',
    'Blue stripes, spaghetti, fork, floating robot',
  ]),
  vectorSet('set-07', 'Duck Lifeguard Pool', 'Absurd Sporting Events', 'easy', [
    'Yellow duck, red visor, pink float ring, sunglasses, green drink',
    'Yellow duck, teal visor, pink float ring, sunglasses, green drink',
    'Yellow duck, red visor, purple float ring, no glasses, orange drink',
    'Pink duck, teal visor, purple float ring, no glasses, orange drink',
  ]),
  vectorSet('set-08', 'Robot Ice-Cream Cart', 'Unexpected Combinations', 'easy', [
    'Teal robot, antenna, red awning, pink scoop, cherry',
    'Teal robot, antenna, red awning, chocolate scoop, cherry',
    'Lavender robot, party hat, blue awning, pink scoop, no cherry',
    'Lavender robot, party hat, blue awning, chocolate scoop, cherry',
  ]),
  vectorSet('set-09', 'Owl Librarian Desk', 'Ridiculous Classroom Situations', 'easy', [
    'Brown owl, round glasses, red bottom book, teal lamp, pink mug',
    'Brown owl, square glasses, purple bottom book, teal lamp, pink mug',
    'Green owl, round glasses, red bottom book, orange lamp, blue mug',
    'Green owl, square glasses, purple bottom book, orange lamp, blue mug',
  ]),
  vectorSet('set-10', 'Llama Camping Night', 'Animals Doing Human Activities', 'easy', [
    'Night sky with moon, orange tent, red hat, glowing lantern',
    'Night sky with moon, teal tent, red hat, glowing lantern',
    'Day sky with sun, orange tent, purple hat, campfire',
    'Day sky with sun, teal tent, purple hat, campfire',
  ]),
  vectorSet('set-11', 'Panda Skate Ramp', 'Absurd Sporting Events', 'medium', [
    'Red helmet, teal skateboard, headphones, orange can',
    'Red helmet, purple skateboard, no headphones, orange can',
    'Blue helmet, teal skateboard, headphones, red can',
    'Blue helmet, purple skateboard, no headphones, red can',
  ]),
  vectorSet('set-12', 'Octopus Soup Pot', 'Strange Restaurant Situations', 'medium', [
    'Coral octopus, blue pot, green veggies, no eyepatch',
    'Coral octopus, teal pot, orange veggies, pirate eyepatch',
    'Purple octopus, blue pot, orange veggies, no eyepatch',
    'Purple octopus, teal pot, green veggies, pirate eyepatch',
  ]),
  vectorSet('set-13', 'Giraffe Hoops Court', 'Absurd Sporting Events', 'medium', [
    'Purple jersey, red headband, orange striped basketball',
    'Purple jersey, red headband, teal star ball',
    'Teal jersey, yellow headband, orange striped basketball',
    'Teal jersey, yellow headband, teal star ball',
  ]),
  vectorSet('set-14', 'Fox Rainy Bus Stop', 'Unexpected Combinations', 'medium', [
    'Yellow raincoat, red bus, purple bag, teal umbrella',
    'Yellow raincoat, blue bus, purple bag, teal umbrella',
    'Red raincoat, red bus, yellow bag, purple umbrella',
    'Red raincoat, blue bus, yellow bag, purple umbrella',
  ]),
  vectorSet('set-15', 'Bear Picnic Blanket', 'Animals Doing Human Activities', 'medium', [
    'Red-striped blanket, yellow sunhat, watermelon, blue cooler',
    'Purple-striped blanket, yellow sunhat, watermelon, blue cooler',
    'Red-striped blanket, teal sunhat, cake, orange cooler',
    'Purple-striped blanket, teal sunhat, cake, orange cooler',
  ]),
  vectorSet('set-16', 'Sloth Yoga Studio', 'Funny Characters & Accessories', 'hard', [
    'Purple mat, red headband, blue bottle, teal banner',
    'Teal mat, red headband, blue bottle, teal banner',
    'Purple mat, orange headband, cactus pot, pink banner',
    'Teal mat, orange headband, cactus pot, pink banner',
  ]),
  vectorSet('set-17', 'Raccoon Arcade Night', 'Unusual College Festival Scenes', 'hard', [
    'Purple cabinet, green screen, red cap, pizza slice',
    'Red cabinet, blue screen, yellow cap, pizza slice',
    'Purple cabinet, blue screen, red cap, burger',
    'Red cabinet, green screen, yellow cap, burger',
  ]),
  vectorSet('set-18', 'Flamingo Tennis Match', 'Absurd Sporting Events', 'hard', [
    'Bright pink flamingo, teal court, yellow racket, blue visor',
    'Bright pink flamingo, blue court, red racket, blue visor',
    'Soft pink flamingo, teal court, red racket, purple visor',
    'Soft pink flamingo, blue court, yellow racket, purple visor',
  ]),
  vectorSet('set-19', 'Koala Chemistry Lab', 'Ridiculous Classroom Situations', 'hard', [
    'Green flask, purple beaker, blue goggles, red bow tie',
    'Red flask, purple beaker, blue goggles, no bow tie',
    'Green flask, yellow beaker, pink goggles, red bow tie',
    'Red flask, yellow beaker, pink goggles, no bow tie',
  ]),
  vectorSet('set-20', 'Whale Carnival Booth', 'Unusual College Festival Scenes', 'hard', [
    'Red tent, blue whale, yellow balloons, pink cotton candy',
    'Purple tent, blue whale, yellow balloons, green cotton candy',
    'Red tent, pink whale, teal balloons, green cotton candy',
    'Purple tent, pink whale, teal balloons, pink cotton candy',
  ]),
];
