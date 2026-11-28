export type TubSkin = {
  id: string;
  name: string;
  cost: number;
  body: string;
  trim: string;
  water: string;
  feet: string;
  metalness: number;
  roughness: number;
  blurb: string;
  rarity: 'common' | 'rare' | 'epic' | 'legend';
};

export const TUBS: TubSkin[] = [
  {
    id: 'classic',
    name: 'Porcelain Pal',
    cost: 0,
    body: '#f6f4ee',
    trim: '#cfd8e6',
    water: '#7fe7ff',
    feet: '#d8b26a',
    metalness: 0.15,
    roughness: 0.35,
    blurb: 'The original butt-rocket.',
    rarity: 'common',
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum Blaster',
    cost: 250,
    body: '#ffb3d9',
    trim: '#ff74bd',
    water: '#9ef7ff',
    feet: '#ffdf6b',
    metalness: 0.1,
    roughness: 0.4,
    blurb: 'Sweet on the outside, lethal on the turns.',
    rarity: 'common',
  },
  {
    id: 'copper',
    name: 'Steampunk Soaker',
    cost: 400,
    body: '#c47a45',
    trim: '#f0c987',
    water: '#8ce0c8',
    feet: '#5c4630',
    metalness: 0.85,
    roughness: 0.3,
    blurb: 'Riveted in 1893. Still leaks.',
    rarity: 'rare',
  },
  {
    id: 'lava',
    name: 'Magma Tub',
    cost: 650,
    body: '#34262b',
    trim: '#ff5a26',
    water: '#ff9a3c',
    feet: '#1b1418',
    metalness: 0.5,
    roughness: 0.5,
    blurb: 'The water is technically lava.',
    rarity: 'rare',
  },
  {
    id: 'mint',
    name: 'Mint Condition',
    cost: 650,
    body: '#9df5d4',
    trim: '#2bbf9b',
    water: '#c7fff2',
    feet: '#f7f1cf',
    metalness: 0.2,
    roughness: 0.25,
    blurb: 'Fresh out of the box, still has the sticker.',
    rarity: 'rare',
  },
  {
    id: 'midnight',
    name: 'Midnight Chrome',
    cost: 900,
    body: '#27304a',
    trim: '#7ff5ff',
    water: '#5ad4ff',
    feet: '#b7c3dd',
    metalness: 0.95,
    roughness: 0.12,
    blurb: 'For bathers who race after dark.',
    rarity: 'epic',
  },
  {
    id: 'candy',
    name: 'Candy Striper',
    cost: 900,
    body: '#fff4f7',
    trim: '#ff4f7d',
    water: '#a5f7ff',
    feet: '#59d2ff',
    metalness: 0.25,
    roughness: 0.3,
    blurb: 'Stripes make it faster. Everyone knows that.',
    rarity: 'epic',
  },
  {
    id: 'royal',
    name: 'Royal Flush',
    cost: 1400,
    body: '#4d2f8a',
    trim: '#ffd45c',
    water: '#b7f0ff',
    feet: '#ffd45c',
    metalness: 0.7,
    roughness: 0.2,
    blurb: 'A throne. With bubbles.',
    rarity: 'legend',
  },
  {
    id: 'galaxy',
    name: 'Cosmic Soak',
    cost: 1900,
    body: '#1b1140',
    trim: '#c084ff',
    water: '#79b8ff',
    feet: '#8be9ff',
    metalness: 0.6,
    roughness: 0.25,
    blurb: 'Propelled by dark matter (and beans).',
    rarity: 'legend',
  },
  {
    id: 'goldfish',
    name: 'Goldfish Voyager',
    cost: 150,
    body: '#ffd166',
    trim: '#ff8a3d',
    water: '#7fd6ff',
    feet: '#ffb347',
    metalness: 0.3,
    roughness: 0.35,
    blurb: 'Comes with a very confused fish.',
    rarity: 'common',
  },
];

export type HatItem = {
  id: string;
  name: string;
  cost: number;
  kind: 'none' | 'duck' | 'crown' | 'shark' | 'cap' | 'antenna' | 'tophat';
  color: string;
  rarity: 'common' | 'rare' | 'epic' | 'legend';
};

export const HATS: HatItem[] = [
  { id: 'none', name: 'Au Naturel', cost: 0, kind: 'none', color: '#fff', rarity: 'common' },
  { id: 'duck', name: 'Rubber Buddy', cost: 120, kind: 'duck', color: '#ffd93d', rarity: 'common' },
  { id: 'cap', name: 'Backwards Cap', cost: 200, kind: 'cap', color: '#38e8c8', rarity: 'common' },
  { id: 'shark', name: 'Shark Fin', cost: 420, kind: 'shark', color: '#7d8fa8', rarity: 'rare' },
  { id: 'tophat', name: 'Fancy Flush', cost: 480, kind: 'tophat', color: '#221b33', rarity: 'rare' },
  { id: 'antenna', name: 'Bubble Antennae', cost: 700, kind: 'antenna', color: '#ff8ad9', rarity: 'epic' },
  { id: 'crown', name: 'Porcelain Crown', cost: 1100, kind: 'crown', color: '#ffd45c', rarity: 'legend' },
];

export type TrailItem = {
  id: string;
  name: string;
  cost: number;
  color: string;
  color2: string;
  kind: 'bubbles' | 'sparkle' | 'rainbow' | 'smoke' | 'confetti' | 'stars';
  rarity: 'common' | 'rare' | 'epic' | 'legend';
};

export const TRAILS: TrailItem[] = [
  { id: 'bubbles', name: 'Soap Suds', cost: 0, color: '#bff4ff', color2: '#7fe7ff', kind: 'bubbles', rarity: 'common' },
  { id: 'smoke', name: 'Foggy Bottom', cost: 180, color: '#e6e6f5', color2: '#b9b9d4', kind: 'smoke', rarity: 'common' },
  { id: 'sparkle', name: 'Glitter Fizz', cost: 350, color: '#fff2a8', color2: '#ffd45c', kind: 'sparkle', rarity: 'rare' },
  { id: 'stars', name: 'Star Wash', cost: 520, color: '#a0e8ff', color2: '#ffffff', kind: 'stars', rarity: 'rare' },
  { id: 'confetti', name: 'Party Drain', cost: 780, color: '#ff7ba6', color2: '#79ffd1', kind: 'confetti', rarity: 'epic' },
  { id: 'rainbow', name: 'Prism Slipstream', cost: 1300, color: '#ff8bd6', color2: '#8bffe0', kind: 'rainbow', rarity: 'legend' },
];

export type FartItem = {
  id: string;
  name: string;
  cost: number;
  color: string;
  color2: string;
  kind: 'classic' | 'bubbly' | 'neon' | 'royal' | 'cosmic';
  rarity: 'common' | 'rare' | 'epic' | 'legend';
};

export const FARTS: FartItem[] = [
  { id: 'classic', name: 'Honest Puff', cost: 0, color: '#e9f0d8', color2: '#c9d9b0', kind: 'classic', rarity: 'common' },
  { id: 'bubbly', name: 'Sudsy Cobblers', cost: 200, color: '#d8fbff', color2: '#8fe4ff', kind: 'bubbly', rarity: 'common' },
  { id: 'neon', name: 'Toxic Glow', cost: 420, color: '#c8ff5c', color2: '#65ff8f', kind: 'neon', rarity: 'rare' },
  { id: 'royal', name: 'Regal Wind', cost: 760, color: '#ffd76a', color2: '#ff9ce0', kind: 'royal', rarity: 'epic' },
  { id: 'cosmic', name: 'Star Blast', cost: 1250, color: '#b28bff', color2: '#6ce9ff', kind: 'cosmic', rarity: 'legend' },
];

export type PoseItem = {
  id: string;
  name: string;
  cost: number;
  kind: 'bounce' | 'flex' | 'wave' | 'spin' | 'flop';
  rarity: 'common' | 'rare' | 'epic' | 'legend';
};

export const POSES: PoseItem[] = [
  { id: 'bounce', name: 'Happy Wiggle', cost: 0, kind: 'bounce', rarity: 'common' },
  { id: 'wave', name: 'Royal Wave', cost: 220, kind: 'wave', rarity: 'common' },
  { id: 'flex', name: 'Sudsy Flex', cost: 380, kind: 'flex', rarity: 'rare' },
  { id: 'spin', name: 'Victory Spin', cost: 640, kind: 'spin', rarity: 'epic' },
  { id: 'flop', name: 'Dramatic Flop', cost: 900, kind: 'flop', rarity: 'legend' },
];

export const RARITY_COLORS: Record<string, string> = {
  common: '#9fb2cc',
  rare: '#57c8ff',
  epic: '#c084ff',
  legend: '#ffcf3f',
};

export function findTub(id: string) {
  return TUBS.find((t) => t.id === id) ?? TUBS[0];
}
export function findHat(id: string) {
  return HATS.find((t) => t.id === id) ?? HATS[0];
}
export function findTrail(id: string) {
  return TRAILS.find((t) => t.id === id) ?? TRAILS[0];
}
export function findFart(id: string) {
  return FARTS.find((t) => t.id === id) ?? FARTS[0];
}
export function findPose(id: string) {
  return POSES.find((t) => t.id === id) ?? POSES[0];
}
