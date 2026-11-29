import type { MapDef, Theme } from './types';
import type { ModeId } from './constants';

const harbor: Theme = {
  sky: '#8fdcff',
  fog: '#a9e9ff',
  ground: '#2f8fa8',
  ground2: '#3fb3c4',
  accent: '#ffcf5c',
  accent2: '#ff7ba6',
  track: '#f7e6c4',
  trackEdge: '#ff7ba6',
  sun: '#fff4d6',
  ambient: '#b8ecff',
  decor: 'harbor',
};

const palace: Theme = {
  sky: '#ffc9e9',
  fog: '#ffd7f0',
  ground: '#b78bd6',
  ground2: '#d3a8ef',
  accent: '#fff2a8',
  accent2: '#7fe7ff',
  track: '#fff4fb',
  trackEdge: '#ff5fa2',
  sun: '#fff0f7',
  ambient: '#ffd9f2',
  decor: 'palace',
};

const stadium: Theme = {
  sky: '#7fd2ff',
  fog: '#a7e2ff',
  ground: '#4fae63',
  ground2: '#62c274',
  accent: '#ffe066',
  accent2: '#ff6b6b',
  track: '#67c97a',
  trackEdge: '#ffffff',
  sun: '#fff6d8',
  ambient: '#c7ecff',
  decor: 'stadium',
};

const garden: Theme = {
  sky: '#ffd9a3',
  fog: '#ffe6bd',
  ground: '#79b45a',
  ground2: '#8fca6b',
  accent: '#ffb347',
  accent2: '#ff7ba6',
  track: '#d9c9a8',
  trackEdge: '#a9744a',
  sun: '#ffe9b8',
  ambient: '#ffe2b5',
  decor: 'stadium',
};

const sunset: Theme = {
  sky: '#ff9fb2',
  fog: '#ffb9c4',
  ground: '#5b3f8f',
  ground2: '#7a53b5',
  accent: '#ffd166',
  accent2: '#7ff0ff',
  track: '#a58bd6',
  trackEdge: '#ffd166',
  sun: '#ffd9a3',
  ambient: '#ffc6d9',
  decor: 'void',
};

const volcano: Theme = {
  sky: '#2b1730',
  fog: '#5b2434',
  ground: '#3a1f30',
  ground2: '#4d2a3c',
  accent: '#ff6b35',
  accent2: '#ffd166',
  track: '#6b3546',
  trackEdge: '#ff6b35',
  sun: '#ffb078',
  ambient: '#ff8a5c',
  decor: 'void',
};

const slideTheme: Theme = {
  sky: '#7fe3ff',
  fog: '#b6f0ff',
  ground: '#1d6f9c',
  ground2: '#2a8fbd',
  accent: '#ffd166',
  accent2: '#ff7ab6',
  track: '#57d7f5',
  trackEdge: '#f2fbff',
  sun: '#fff6e0',
  ambient: '#c8f4ff',
  decor: 'slide',
};

const spa: Theme = {
  sky: '#b6f4ef',
  fog: '#cdf9f5',
  ground: '#2f9f9a',
  ground2: '#42b8b1',
  accent: '#ffd98a',
  accent2: '#ff9ecb',
  track: '#e8fbf8',
  trackEdge: '#5ec7c0',
  sun: '#fff6e8',
  ambient: '#c8fff9',
  decor: 'spa',
};

function closedLength(pts: [number, number][]) {
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

function pointAt(pts: [number, number][], t: number): [number, number] {
  const total = closedLength(pts);
  let target = t * total;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (target <= seg) {
      const k = seg > 0 ? target / seg : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    target -= seg;
  }
  return pts[0];
}

function makeRace(
  points: [number, number][],
  width: number,
  laps: number,
  arena: { w: number; h: number },
): Pick<MapDef, 'track' | 'spawns'> {
  const total = closedLength(points);
  const count = Math.max(8, Math.min(14, Math.round(total / 20)));
  const checkpoints: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.55) / count;
    const [x, z] = pointAt(points, t % 1);
    checkpoints.push({ x, z, r: width * 0.72 + 1.6 });
  }
  const [sx, sz] = points[0];
  const [nx, nz] = points[1];
  const f = Math.atan2(nz - sz, nx - sx);
  const bx = -Math.cos(f);
  const bz = -Math.sin(f);
  const lx = -Math.sin(f);
  const lz = Math.cos(f);
  const spawns: { x: number; z: number; f: number }[] = [];
  const cols = [1.5, 0.5, -0.55, -1.55];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4);
    const c = cols[i % 4];
    spawns.push({ x: sx + bx * (3 + row * 3.6) + lx * c * 2.1, z: sz + bz * (3 + row * 3.6) + lz * c * 2.1, f });
  }
  void arena;
  return {
    track: {
      center: points,
      width,
      laps,
      checkpoints,
      startLine: { x: sx, z: sz, f },
    },
    spawns,
  };
}

function onTrack(points: [number, number][], t: number, offset: number) {
  const total = closedLength(points);
  let target = ((t % 1) + 1) % 1 * total;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (target <= seg || i === points.length - 1) {
      const k = seg > 0 ? Math.min(1, target / seg) : 0;
      const x = a[0] + (b[0] - a[0]) * k;
      const z = a[1] + (b[1] - a[1]) * k;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const nx = -Math.sin(ang);
      const nz = Math.cos(ang);
      return { x: x + nx * offset, z: z + nz * offset, nx, nz, a: ang };
    }
    target -= seg;
  }
  return { x: points[0][0], z: points[0][1], nx: 0, nz: 1, a: 0 };
}

const CREW_POINTS: [number, number][] = [
  [-40, -30],
  [-18, -38],
  [4, -34],
  [24, -40],
  [42, -30],
  [48, -10],
  [38, 4],
  [44, 22],
  [30, 36],
  [8, 40],
  [-10, 34],
  [-24, 38],
  [-42, 26],
  [-48, 6],
  [-40, -10],
];

/** Spikes, spike walls and rolling logs spaced around the slide. */
function crewObstacles(width: number) {
  const w = width * 0.5;
  const list: NonNullable<MapDef['hazards']> = [];
  const spike = (t: number, off: number, r = 0.85) => {
    const p = onTrack(CREW_POINTS, t, off);
    list.push({ x: p.x, z: p.z, r, kind: 'spike' });
  };
  const wall = (t: number, span: number) => {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const off = -span + (i / (n - 1)) * span * 2;
      const p = onTrack(CREW_POINTS, t + i * 0.002, off);
      list.push({ x: p.x, z: p.z, r: 0.78, kind: 'spikewall' });
    }
  };
  const log = (t: number, speed: number, orbit: number) => {
    const p = onTrack(CREW_POINTS, t, 0);
    list.push({ x: p.x, z: p.z, r: 1.15, kind: 'log', speed, orbit, a: p.a });
  };

  spike(0.09, -w * 0.35);
  spike(0.11, w * 0.3);
  log(0.18, 1.15, w * 0.6);
  wall(0.27, w * 0.55);
  spike(0.35, w * 0.42);
  spike(0.36, w * 0.42);
  log(0.44, 0.85, w * 0.68);
  wall(0.53, w * 0.6);
  spike(0.61, -w * 0.45);
  log(0.68, 1.35, w * 0.55);
  wall(0.76, w * 0.5);
  spike(0.83, w * 0.35);
  spike(0.84, -w * 0.1);
  log(0.9, 1.0, w * 0.62);
  wall(0.96, w * 0.45);
  return list;
}

export const MAPS: MapDef[] = [
  {
    id: 'bubble_bay',
    name: 'Bubble Bay',
    mode: 'race',
    blurb: 'Suds-soaked docks with a long launch straight.',
    theme: harbor,
    arena: { type: 'rect', w: 100, h: 74 },
    ...makeRace(
      [
        [-36, -14],
        [-28, -26],
        [-10, -30],
        [8, -30],
        [24, -24],
        [34, -12],
        [32, 2],
        [22, 10],
        [14, 20],
        [2, 28],
        [-14, 28],
        [-28, 22],
        [-38, 10],
        [-42, -2],
      ],
      10,
      2,
      { w: 100, h: 74 },
    ),
    boostPads: [
      { x: 3, z: -30, f: Math.PI / 2, strength: 13, r: 3.2 },
      { x: 30, z: 8, f: -2.3, strength: 12, r: 3 },
      { x: -24, z: 25, f: 2.9, strength: 13, r: 3.2 },
    ],
    ramps: [
      { x: 16, z: -27.6, f: 0.1, r: 2.4, power: 11 },
      { x: -18, z: 27.4, f: Math.PI, r: 2.4, power: 10 },
    ],
  },
  {
    id: 'soapy_summit',
    name: 'Soapy Summit',
    mode: 'race',
    blurb: 'A slippery sky-palace chicane run. Turn late, turn loud.',
    theme: palace,
    arena: { type: 'rect', w: 90, h: 80 },
    ...makeRace(
      [
        [-30, -24],
        [-14, -32],
        [2, -26],
        [14, -32],
        [26, -24],
        [30, -10],
        [18, -4],
        [12, 6],
        [20, 16],
        [26, 26],
        [12, 32],
        [-4, 28],
        [-8, 16],
        [-20, 12],
        [-30, 18],
        [-34, 2],
        [-26, -8],
      ],
      8.6,
      2,
      { w: 90, h: 80 },
    ),
    boostPads: [
      { x: -14, z: -32, f: 0.2, strength: 12, r: 3 },
      { x: 30, z: -10, f: 1.8, strength: 13, r: 3 },
      { x: 15, z: 31, f: Math.PI - 0.2, strength: 12, r: 3 },
      { x: -32, z: 10, f: -1.5, strength: 12, r: 3 },
    ],
    ramps: [
      { x: 20, z: -20, f: 0.9, r: 2.3, power: 10.5 },
      { x: -18, z: 12, f: Math.PI * 1.1, r: 2.3, power: 10 },
    ],
  },
  {
    id: 'stadium_splash',
    name: 'Stadium Splash',
    mode: 'football',
    blurb: 'The classic bubble bowl, packed with screaming fans.',
    theme: stadium,
    arena: { type: 'rect', w: 66, h: 46 },
    spawns: [
      { x: -16, z: 0, f: 0 },
      { x: -22, z: 10, f: 0 },
      { x: -22, z: -10, f: 0 },
      { x: -12, z: 17, f: 0 },
      { x: 16, z: 0, f: Math.PI },
      { x: 22, z: 10, f: Math.PI },
      { x: 22, z: -10, f: Math.PI },
      { x: 12, z: -17, f: Math.PI },
    ],
    goals: [
      { x: -31.4, z: 0, width: 15, depth: 2.6, team: 0 },
      { x: 31.4, z: 0, width: 15, depth: 2.6, team: 1 },
    ],
    boostPads: [
      { x: 0, z: -21, f: 0, strength: 9, r: 2.6 },
      { x: 0, z: 21, f: 0, strength: 9, r: 2.6 },
      { x: -24, z: 18, f: 0.7, strength: 9, r: 2.4 },
      { x: 24, z: -18, f: -2.5, strength: 9, r: 2.4 },
    ],
    hazards: [],
  },
  {
    id: 'backyard_basin',
    name: 'Backyard Basin',
    mode: 'football',
    blurb: 'A tight patio pitch. Bumpers, sun loungers and chaos.',
    theme: garden,
    arena: { type: 'rect', w: 56, h: 40 },
    spawns: [
      { x: -14, z: 0, f: 0 },
      { x: -19, z: 9, f: 0 },
      { x: -19, z: -9, f: 0 },
      { x: -10, z: 15, f: 0 },
      { x: 14, z: 0, f: Math.PI },
      { x: 19, z: 9, f: Math.PI },
      { x: 19, z: -9, f: Math.PI },
      { x: 10, z: -15, f: Math.PI },
    ],
    goals: [
      { x: -26.4, z: 0, width: 13, depth: 2.4, team: 0 },
      { x: 26.4, z: 0, width: 13, depth: 2.4, team: 1 },
    ],
    hazards: [
      { x: 0, z: 8.5, r: 1.5, kind: 'bumper' },
      { x: 0, z: -8.5, r: 1.5, kind: 'bumper' },
    ],
    boostPads: [{ x: 0, z: 18, f: 0, strength: 9, r: 2.6 }],
  },
  {
    id: 'sumo_summit',
    name: 'Sumo Summit',
    mode: 'sumo',
    blurb: 'A floating spa ring above the clouds. No rails. No mercy.',
    theme: sunset,
    arena: { type: 'circle', r: 20 },
    spawns: [
      { x: 0, z: -13, f: Math.PI / 2 },
      { x: 9.5, z: -9, f: Math.PI / 2 + 0.8 },
      { x: 13, z: 0, f: Math.PI },
      { x: 9.5, z: 9, f: -Math.PI / 2 - 0.8 },
      { x: 0, z: 13, f: -Math.PI / 2 },
      { x: -9.5, z: 9, f: -Math.PI / 2 + 0.8 },
      { x: -13, z: 0, f: 0 },
      { x: -9.5, z: -9, f: Math.PI / 2 - 0.8 },
    ],
    hazards: [
      { x: 0, z: 0, r: 1.4, kind: 'spinner', speed: 0.55, orbit: 12 },
      { x: 0, z: 0, r: 1.4, kind: 'spinner', speed: -0.42, orbit: 12, },
    ],
    boostPads: [],
  },
  {
    id: 'lava_float',
    name: 'Volcano Float',
    mode: 'sumo',
    blurb: 'Magma-side sumo with very little patience for campers.',
    theme: volcano,
    arena: { type: 'circle', r: 18 },
    spawns: [
      { x: 0, z: -12, f: Math.PI / 2 },
      { x: 9, z: -8, f: Math.PI / 2 + 0.8 },
      { x: 12, z: 0, f: Math.PI },
      { x: 9, z: 8, f: -Math.PI / 2 - 0.8 },
      { x: 0, z: 12, f: -Math.PI / 2 },
      { x: -9, z: 8, f: -Math.PI / 2 + 0.8 },
      { x: -12, z: 0, f: 0 },
      { x: -9, z: -8, f: Math.PI / 2 - 0.8 },
    ],
    hazards: [
      { x: 0, z: 0, r: 1.2, kind: 'spinner', speed: 0.7, orbit: 10 },
      { x: -7, z: 6, r: 1.3, kind: 'pillar' },
      { x: 7, z: -6, r: 1.3, kind: 'pillar' },
    ],
    boostPads: [],
  },
  {
    id: 'slippery_slide',
    name: 'Slippery Slide',
    mode: 'crew',
    blurb: 'A four-bather water slide run. One tub, one nozzle per rider, and a lot of spikes.',
    theme: slideTheme,
    arena: { type: 'rect', w: 130, h: 120 },
    ...makeRace(CREW_POINTS, 11, 1, { w: 130, h: 120 }),
    hazards: crewObstacles(11),
    boostPads: [],
  },
  {
    id: 'sinking_spa',
    name: 'Sinking Spa',
    mode: 'survival',
    blurb: 'The tiles are leaving. The bubbles are not helping.',
    theme: spa,
    arena: { type: 'rect', w: 54, h: 54 },
    spawns: [
      { x: -6, z: -6, f: 0 },
      { x: 6, z: -6, f: 0 },
      { x: -6, z: 6, f: 0 },
      { x: 6, z: 6, f: 0 },
      { x: 0, z: -14, f: Math.PI / 2 },
      { x: 0, z: 14, f: -Math.PI / 2 },
      { x: -14, z: 0, f: 0 },
      { x: 14, z: 0, f: Math.PI },
    ],
    survivalGrid: { cols: 12, rows: 12, size: 4.5 },
    boostPads: [
      { x: 0, z: 0, f: 0, strength: 8, r: 2.4 },
    ],
    hazards: [
      { x: 0, z: 0, r: 1.1, kind: 'spinner', speed: 0.4, orbit: 9 },
    ],
  },
];

export function mapsForMode(mode: ModeId) {
  return MAPS.filter((m) => m.mode === mode);
}

export function getMap(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

/** Nearest point on the track centreline, plus how far off it we are. */
export function trackNearest(map: MapDef, x: number, z: number) {
  const t = map.track;
  if (!t) return { x, z, dist: 0, nx: 0, nz: 0, angle: 0 };
  const pts = t.center;
  let best = Infinity;
  let bx = x;
  let bz = z;
  let angle = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const len2 = abx * abx + abz * abz;
    let k = len2 > 0 ? ((x - a[0]) * abx + (z - a[1]) * abz) / len2 : 0;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const px = a[0] + abx * k;
    const pz = a[1] + abz * k;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < best) {
      best = d;
      bx = px;
      bz = pz;
      angle = Math.atan2(abz, abx);
    }
  }
  const dist = Math.sqrt(best);
  const nx = dist > 1e-5 ? (x - bx) / dist : 0;
  const nz = dist > 1e-5 ? (z - bz) / dist : 0;
  return { x: bx, z: bz, dist, nx, nz, angle };
}

/** Distance from a point to the race centreline (used for mud zones). */
export function distToTrack(map: MapDef, x: number, z: number) {
  const t = map.track;
  if (!t) return 0;
  let best = Infinity;
  const pts = t.center;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const len2 = abx * abx + abz * abz;
    let k = len2 > 0 ? ((x - a[0]) * abx + (z - a[1]) * abz) / len2 : 0;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const dx = x - (a[0] + abx * k);
    const dz = z - (a[1] + abz * k);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
