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
  // A fart is the only engine. A short gas burn on top of the initial kick gives
  // the tub a punchy but weighty shove instead of a teleport.
  FART_KICK: 2.3,
  FART_ACCEL: 25,
  FART_BURN: 0.16,
  FART_COOLDOWN: 0.36,
  // Steering only walks the rider around the rim (aims the nozzle).
  TURN_RATE: 7.4,
  AIR_TURN: 2.1,
  PADDLE_ACCEL: 0,
  PADDLE_SPEED: 0,
  AIR_PADDLE_MUL: 0,
  LINEAR_DRAG: 0.62,
  SPEED_DRAG: 0.017,
  AIR_DRAG: 0.09,
  FRICTION: 1.3,
  MUD_DRAG: 5.5,
  MUD_FRICTION: 6,
  LATERAL_GRIP: 0,
  AIR_LATERAL_GRIP: 0,
  RESTITUTION: 0.55,
  WALL_RESTITUTION: 0.3,
  LAND_RESTITUTION: 0.24,
  STUN_PER_SPEED: 0.035,
  MAX_SPEED: 30,
};

/** Co-op crew mode: up to four bathers share one tub. */
export const CREW = {
  MAX_PLAYERS: 4,
  FART_POWER: 2.9,
  SYNC_WINDOW: 0.42,
  TEAM_BONUS: 2.4,
  DRAG: 0.66,
  MAX_SPEED: 20,
  OBSTACLE_STUN: 0.42,
  OBSTACLE_KEEP: 0.32,
  WALL_KEEP: 0.35,
};

export const BALL = {
  RADIUS: 1.7,
  MASS: 2.9,
  DRAG: 1.15,
  RESTITUTION: 0.82,
  TUB_PUSH: 1.55,
  MAX_SPEED: 26,
};

export const MODES = ['race', 'football', 'sumo', 'survival', 'crew'] as const;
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
  crew: {
    name: 'Slide Crew',
    tagline: 'Four bathers, one tub',
    icon: '🛝',
    accent: '#4fd6ff',
    rules: 'Team up (1–4) in a single tub. Everyone farts the shared tub down the water slide — time your blasts together for a crew boost, and dodge the spikes and rolling logs.',
  },
};

/** Lobby size per mode. */
export const MODE_PLAYERS: Record<ModeId, number> = {
  race: MAX_PLAYERS,
  football: MAX_PLAYERS,
  sumo: MAX_PLAYERS,
  survival: MAX_PLAYERS,
  crew: CREW.MAX_PLAYERS,
};

export const MATCH = {
  COUNTDOWN: 3.2,
  RACE_LAPS: 2,
  RACE_TIME: 165,
  FOOTBALL_TIME: 180,
  FOOTBALL_TARGET: 5,
  SUMO_TIME: 95,
  SURVIVAL_TIME: 110,
  CREW_TIME: 100,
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
