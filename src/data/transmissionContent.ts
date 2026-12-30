export interface TransmissionPrompt {
  id: string;
  text: string;
  elements: string[];
}

export const DEFAULT_TRANSMISSION_PROMPTS: TransmissionPrompt[] = [
  {
    id: 'tr_01',
    text: 'A professor wearing sunglasses is riding a pink elephant through the college library while eating noodles.',
    elements: ['Professor', 'Sunglasses', 'Pink elephant', 'Library', 'Eating noodles'],
  },
  {
    id: 'tr_02',
    text: 'A sleepy astronaut juggling three flaming pizzas on top of a yellow school bus.',
    elements: ['Astronaut', 'Juggling', 'Flaming pizzas', 'Yellow bus', 'Sleepy'],
  },
  {
    id: 'tr_03',
    text: 'Two penguins arguing over a smartphone inside a giant coffee mug during a thunderstorm.',
    elements: ['Two penguins', 'Smartphone', 'Coffee mug', 'Thunderstorm', 'Arguing'],
  },
  {
    id: 'tr_04',
    text: 'A dinosaur wearing a lab coat skateboarding past the Eiffel Tower holding balloons.',
    elements: ['Dinosaur', 'Lab coat', 'Skateboard', 'Eiffel Tower', 'Balloons'],
  },
  {
    id: 'tr_05',
    text: 'A pirate parrot teaching calculus to confused frogs on a floating sofa.',
    elements: ['Pirate parrot', 'Calculus/math', 'Frogs', 'Floating sofa', 'Teaching'],
  },
  {
    id: 'tr_06',
    text: 'A robot chef crying while chopping onions in a tiny treehouse lit by lanterns.',
    elements: ['Robot chef', 'Crying', 'Onions', 'Treehouse', 'Lanterns'],
  },
  {
    id: 'tr_07',
    text: 'A grandma lifting a massive barbell while her cat records a TikTok dance.',
    elements: ['Grandma', 'Barbell', 'Cat', 'Phone/recording', 'Gym/lifting'],
  },
  {
    id: 'tr_08',
    text: 'A ninja hiding inside a shopping cart full of watermelons at midnight.',
    elements: ['Ninja', 'Shopping cart', 'Watermelons', 'Night/moon', 'Hiding'],
  },
  {
    id: 'tr_09',
    text: 'A mermaid riding a bicycle underwater while drinking bubble tea through a bendy straw.',
    elements: ['Mermaid', 'Bicycle', 'Underwater', 'Bubble tea', 'Bendy straw'],
  },
  {
    id: 'tr_10',
    text: 'A sleepy dragon using its tail as a scarf while roasting marshmallows over a toaster.',
    elements: ['Dragon', 'Scarf/tail', 'Marshmallows', 'Toaster', 'Sleepy'],
  },
  {
    id: 'tr_11',
    text: 'An alien detective magnifying a tiny rubber duck on a checkered picnic blanket.',
    elements: ['Alien', 'Magnifying glass', 'Rubber duck', 'Picnic blanket', 'Detective hat'],
  },
  {
    id: 'tr_12',
    text: 'A DJ octopus spinning vinyl records inside a crowded subway train.',
    elements: ['Octopus', 'DJ/headphones', 'Vinyl records', 'Subway train', 'Crowd'],
  },
  {
    id: 'tr_13',
    text: 'A tiny knight riding a giant hamster into battle armed with a broomstick.',
    elements: ['Knight', 'Giant hamster', 'Broomstick', 'Armor/helmet', 'Charging'],
  },
  {
    id: 'tr_14',
    text: 'A ghost trying to take a selfie with a broken mirror in a sunny park.',
    elements: ['Ghost', 'Selfie/phone', 'Broken mirror', 'Sunny park', 'Trying to pose'],
  },
  {
    id: 'tr_15',
    text: 'A raccoon wearing a tuxedo stealing a trophy from a sleeping security guard.',
    elements: ['Raccoon', 'Tuxedo', 'Trophy', 'Sleeping guard', 'Sneaking'],
  },
  {
    id: 'tr_16',
    text: 'A flamingo balancing on one roller skate while painting a rainbow on a brick wall.',
    elements: ['Flamingo', 'Roller skate', 'Paintbrush', 'Rainbow', 'Brick wall'],
  },
  {
    id: 'tr_17',
    text: 'A wizard stuck in traffic on a flying carpet honking a bicycle horn.',
    elements: ['Wizard', 'Flying carpet', 'Traffic jam', 'Bicycle horn', 'Frustrated'],
  },
  {
    id: 'tr_18',
    text: 'A banana wearing sunglasses lifting weights beside a jealous apple.',
    elements: ['Banana', 'Sunglasses', 'Weights', 'Apple', 'Jealous face'],
  },
  {
    id: 'tr_19',
    text: 'A snowman sunbathing on a tropical beach under a polka-dot umbrella.',
    elements: ['Snowman', 'Beach', 'Polka-dot umbrella', 'Melting/sun', 'Palm tree'],
  },
  {
    id: 'tr_20',
    text: 'A koala playing electric guitar on top of a stack of oversized exam textbooks.',
    elements: ['Koala', 'Electric guitar', 'Exam books', 'Music notes', 'Balanced on top'],
  },
  {
    id: 'tr_21',
    text: 'A superhero stuck trying to open a stubborn pickle jar during a villain monologue.',
    elements: ['Superhero', 'Pickle jar', 'Struggling', 'Villain', 'Cape'],
  },
  {
    id: 'tr_22',
    text: 'A snail winning a formula one race while sipping espresso with a tiny umbrella.',
    elements: ['Snail', 'Race car', 'Checkered flag', 'Espresso cup', 'Tiny umbrella'],
  },
  {
    id: 'tr_23',
    text: 'A polar bear knitting a sweater inside a cozy igloo with a fireplace.',
    elements: ['Polar bear', 'Knitting', 'Sweater', 'Igloo', 'Fireplace'],
  },
  {
    id: 'tr_24',
    text: 'A vampire scared of garlic bread running out of an Italian bakery at sunset.',
    elements: ['Vampire', 'Garlic bread', 'Scared', 'Bakery sign', 'Sunset'],
  },
  {
    id: 'tr_25',
    text: 'A crab holding two tiny suitcases waiting impatiently for an airport taxi.',
    elements: ['Crab', 'Two suitcases', 'Taxi', 'Airport sign', 'Impatient'],
  },
  {
    id: 'tr_26',
    text: 'A cactus hugging a balloon carefully inside a wind tunnel.',
    elements: ['Cactus', 'Balloon', 'Hugging', 'Wind lines', 'Nervous face'],
  },
  {
    id: 'tr_27',
    text: 'A giraffe wearing a bowtie peeking through the top window of a red double-decker bus.',
    elements: ['Giraffe', 'Bowtie', 'Red bus', 'Top window', 'Peeking'],
  },
  {
    id: 'tr_28',
    text: 'A squirrel giving a PowerPoint presentation to five bored pigeons on a park bench.',
    elements: ['Squirrel', 'Presentation chart', 'Pigeons', 'Park bench', 'Bored faces'],
  },
  {
    id: 'tr_29',
    text: 'A chef flying in a hot air balloon shaped like a giant cupcake over snowy mountains.',
    elements: ['Chef', 'Hot air balloon', 'Cupcake shape', 'Snowy mountains', 'Whisk/spoon'],
  },
  {
    id: 'tr_30',
    text: 'A confused mummy unwrapping itself to check a wristwatch outside a movie theater.',
    elements: ['Mummy', 'Unwrapping', 'Wristwatch', 'Movie theater', 'Confused'],
  },
];
