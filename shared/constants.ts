// Core tuning shared by client prediction and the authoritative server.
export const TICK_HZ = 30;
export const DT = 1 / TICK_HZ;
export const SNAPSHOT_HZ = 20;
export const SNAPSHOT_MS = 1000 / SNAPSHOT_HZ;
export const MAX_PLAYERS = 8;
export const ROOM_CODE_LEN = 5;

export const PHYS = {
  GRAVITY: 30,
  TUB_RADIUS: 0.95,
  TUB_MASS: 1,
  FART_POWER: 10.4,
  FART_COOLDOWN: 0.42,
  TURN_RATE: 5.6,
  AIR_TURN: 1.9,
  PADDLE_ACCEL: 21,
  PADDLE_SPEED: 7.2,
  AIR_PADDLE_MUL: 0.45,
  LINEAR_DRAG: 0.4,
  SPEED_DRAG: 0.012,
  AIR_DRAG: 0.1,
  FRICTION: 1.3,
  MUD_DRAG: 5.5,
  MUD_FRICTION: 6,
  LATERAL_GRIP: 3.6,
  AIR_LATERAL_GRIP: 0.25,
  RESTITUTION: 0.55,
  WALL_RESTITUTION: 0.3,
  LAND_RESTITUTION: 0.24,
  STUN_PER_SPEED: 0.035,
  MAX_SPEED: 30,
};

export const BALL = {
  RADIUS: 1.7,
  MASS: 2.9,
  DRAG: 1.15,
  RESTITUTION: 0.82,
  TUB_PUSH: 1.55,
  MAX_SPEED: 26,
};

export const MODES = ['race', 'football', 'sumo', 'survival'] as const;
export type ModeId = (typeof MODES)[number];

export const MODE_INFO: Record<
  ModeId,
  { name: string; tagline: string; icon: string; accent: string; rules: string }
> = {
  race: {
    name: 'Slide Race',
    tagline: 'Butt-first racing',
    icon: '🏁',
    accent: '#38e8c8',
    rules: 'Blast through every checkpoint in order. 2 laps. Momentum is king.',
  },
  football: {
    name: 'Tub Football',
    tagline: 'Two teams, one giant ball',
    icon: '⚽',
    accent: '#ffcf3f',
    rules: 'Shove the giant ball into the enemy net. First to 5 or best score in 3:00.',
  },
  sumo: {
    name: 'Sumo Splash',
    tagline: 'Last tub floating',
    icon: '🍥',
    accent: '#ff6b9d',
    rules: 'The float shrinks. Bump rivals into the void. Last bather wins.',
  },
  survival: {
    name: 'Sinking Spa',
    tagline: 'The floor is leaving',
    icon: '🧊',
    accent: '#9d8bff',
    rules: 'Tiles crumble into the abyss. Keep moving. Last one dry wins.',
  },
};

export const MATCH = {
  COUNTDOWN: 3.2,
  RACE_LAPS: 2,
  RACE_TIME: 165,
  FOOTBALL_TIME: 180,
  FOOTBALL_TARGET: 5,
  SUMO_TIME: 95,
  SURVIVAL_TIME: 110,
  SURVIVAL_DROP_INTERVAL: 2.6,
  SUMO_START_RADIUS: 20,
  SUMO_MIN_RADIUS: 7.4,
  RESPAWN_TIME: 1.6,
};

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function angleDelta(a: number, b: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function turnToward(current: number, target: number, maxStep: number) {
  const d = angleDelta(current, target);
  if (Math.abs(d) <= maxStep) return target;
  return current + Math.sign(d) * maxStep;
}
