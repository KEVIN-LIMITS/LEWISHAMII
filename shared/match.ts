import {
  BALL,
  CREW,
  DT,
  MATCH,
  PHYS,
  clamp,
  lerp,
  turnToward,
  type ModeId,
} from './constants';
import {
  type Body,
  type Control,
  type DynBody,
  applyWaterDrag,
  collideBounds,
  collideCircles,
  collideStaticCircle,
  makeBody,
  stepBody,
  bodySpeed,
  updateHeading,
} from './physics';
import { distToTrack, getMap, trackNearest } from './maps';
import type { Cosmetic, GameEvent, MapDef } from './types';

export type { Control } from './physics';

export interface PlayerState {
  id: string;
  name: string;
  bot: boolean;
  team: number;
  cosmetic: Cosmetic;
  body: Body;
  alive: boolean;
  score: number;
  lap: number;
  cp: number;
  finished: boolean;
  finishTime: number;
  progress: number;
  place: number;
  padCd: number;
  lastFart: number;
  elimAt: number;
  falls: number;
  input: Control;
  touches: number;
}

export interface BallState extends DynBody {
  spin: number;
}

/** One tub, up to four bathers, one shared body. */
export interface CrewState {
  body: Body;
  cp: number;
  finished: boolean;
  finishTime: number;
  sync: number;
  farters: number;
  hitCd: number;
}

export interface Entrant {
  id: string;
  name: string;
  bot: boolean;
  team: number;
  cosmetic: Cosmetic;
}

export interface MatchState {
  mode: ModeId;
  map: MapDef;
  players: PlayerState[];
  ball: BallState | null;
  phase: 'countdown' | 'playing' | 'over';
  countdown: number;
  timer: number;
  elapsed: number;
  arenaR: number;
  tiles: boolean[];
  dropOrder: number[];
  dropCursor: number;
  dropTimer: number;
  freeze: number;
  scores: [number, number];
  events: GameEvent[];
  ended: boolean;
  endReason: string;
  finishCount: number;
  elimCount: number;
  lastGoalTeam: number;
  crew: CrewState | null;
}

const TEAM_SPAWN_OFFSET = [0, 1];

export function createMatch(mode: ModeId, mapId: string, entrants: Entrant[]): MatchState {
  const map = getMap(mapId);
  const players: PlayerState[] = entrants.map((e, i) => {
    const sp = map.spawns[i % map.spawns.length];
    const body = makeBody(sp.x, sp.z, sp.f);
    return {
      id: e.id,
      name: e.name,
      bot: e.bot,
      team: mode === 'football' ? e.team : i % 2,
      cosmetic: e.cosmetic,
      body,
      alive: true,
      score: 0,
      lap: 0,
      cp: 0,
      finished: false,
      finishTime: 0,
      progress: 0,
      place: 0,
      padCd: 0,
      lastFart: -10,
      elimAt: 0,
      falls: 0,
      touches: 0,
      input: { ax: 0, az: 0, mag: 0, fart: false },
    };
  });

  const grid = map.survivalGrid;
  const tiles: boolean[] = grid ? new Array(grid.cols * grid.rows).fill(true) : [];
  const dropOrder: number[] = [];
  if (grid) {
    const cx = (grid.cols - 1) / 2;
    const cy = (grid.rows - 1) / 2;
    const cells: { i: number; d: number; j: number }[] = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const dx = c - cx;
        const dy = r - cy;
        cells.push({ i: r * grid.cols + c, d: Math.hypot(dx, dy), j: Math.random() });
      }
    }
    cells.sort((a, b) => b.d + (b.j - 0.5) * 2.4 - (a.d + (a.j - 0.5) * 2.4));
    for (const c of cells) dropOrder.push(c.i);
  }

  let ball: BallState | null = null;
  if (mode === 'football') {
    ball = {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      radius: BALL.RADIUS,
      mass: BALL.MASS,
      spin: 0,
    };
  }

  const timer =
    mode === 'race'
      ? MATCH.RACE_TIME
      : mode === 'football'
        ? MATCH.FOOTBALL_TIME
        : mode === 'sumo'
          ? MATCH.SUMO_TIME
          : mode === 'crew'
            ? MATCH.CREW_TIME
            : MATCH.SURVIVAL_TIME;

  let crew: CrewState | null = null;
  if (mode === 'crew') {
    const sp = map.spawns[0];
    crew = {
      body: makeBody(sp.x, sp.z, sp.f),
      cp: 0,
      finished: false,
      finishTime: 0,
      sync: 0,
      farters: 0,
      hitCd: 0,
    };
    players.forEach((p, i) => {
      Object.assign(p.body, makeBody(sp.x, sp.z, sp.f));
      p.body.facing = sp.f + (i - (players.length - 1) / 2) * 0.22;
    });
  }

  // Team balancing for football spawns
  if (mode === 'football') {
    const teams = [0, 0];
    for (const p of players) {
      const t = teams[0] <= teams[1] ? 0 : 1;
      teams[t]++;
      p.team = t;
    }
    // place each team on its own half using the map spawn ordering
    const byTeam: PlayerState[][] = [[], []];
    players.forEach((p) => byTeam[p.team].push(p));
    for (const t of TEAM_SPAWN_OFFSET) {
      byTeam[t].forEach((p, idx) => {
        const sp = map.spawns[t === 0 ? idx % 4 : 4 + (idx % 4)];
        p.body.x = sp.x + (idx >= 4 ? -Math.sign(sp.x) * 3 : 0);
        p.body.z = sp.z;
        p.body.facing = sp.f;
        p.body.vx = 0;
        p.body.vz = 0;
      });
    }
  }

  return {
    mode,
    map,
    players,
    ball,
    phase: 'countdown',
    countdown: MATCH.COUNTDOWN,
    timer,
    elapsed: 0,
    arenaR: mode === 'sumo' ? map.arena.type === 'circle' ? map.arena.r : MATCH.SUMO_START_RADIUS : 0,
    tiles,
    dropOrder,
    dropCursor: 0,
    dropTimer: 0,
    freeze: 0,
    scores: [0, 0],
    events: [],
    ended: false,
    endReason: '',
    finishCount: 0,
    elimCount: 0,
    lastGoalTeam: -1,
    crew,
  };
}

function resetForKickoff(m: MatchState) {
  if (m.ball) {
    m.ball.x = 0;
    m.ball.z = 0;
    m.ball.vx = 0;
    m.ball.vz = 0;
    m.ball.spin = 0;
  }
  const byTeam: PlayerState[][] = [[], []];
  m.players.forEach((p) => byTeam[p.team]?.push(p));
  for (const p of m.players) {
    const idx = byTeam[p.team] ? byTeam[p.team].indexOf(p) : 0;
    const sp = m.map.spawns[p.team === 0 ? idx % 4 : 4 + (idx % 4)];
    Object.assign(p.body, makeBody(sp.x, sp.z, sp.f));
    p.input = { ax: 0, az: 0, mag: 0, fart: false };
    p.padCd = 0;
    p.lastFart = -10;
  }
}

function trackTotal(map: MapDef) {
  return map.track ? map.track.checkpoints.length : 1;
}

export function playerProgress(m: MatchState, p: PlayerState) {
  if (m.mode === 'crew') return m.crew ? m.crew.cp : 0;
  if (m.mode === 'race') {
    const total = trackTotal(m.map);
    return p.lap * total + p.cp + (p.finished ? total : 0);
  }
  return p.score;
}

function applyWorldForces(m: MatchState, p: PlayerState, dt: number) {
  const map = m.map;
  // boost pads
  if (p.padCd > 0) p.padCd = Math.max(0, p.padCd - dt);
  if (map.boostPads && p.padCd <= 0) {
    for (const pad of map.boostPads) {
      const d = Math.hypot(p.body.x - pad.x, p.body.z - pad.z);
      if (d < pad.r + PHYS.TUB_RADIUS * 0.6) {
        p.body.vx += Math.cos(pad.f) * pad.strength;
        p.body.vz += Math.sin(pad.f) * pad.strength;
        p.padCd = 0.85;
        m.events.push({ k: 'boost', id: p.id, x: pad.x, z: pad.z });
        break;
      }
    }
  }
  // ramps
  if (map.ramps) {
    for (const ramp of map.ramps) {
      const d = Math.hypot(p.body.x - ramp.x, p.body.z - ramp.z);
      if (d < ramp.r && p.body.y <= 0.05) {
        const sp = bodySpeed(p.body);
        if (sp > 2.5) {
          p.body.vy = ramp.power * clamp(sp / 12, 0.55, 1.35);
          p.body.y = 0.06;
          m.events.push({ k: 'launch', id: p.id, x: p.body.x, z: p.body.z });
        }
      }
    }
  }
}

function hazardPositions(m: MatchState) {
  const out: { x: number; z: number; r: number; kind: string }[] = [];
  if (!m.map.hazards) return out;
  for (const h of m.map.hazards) {
    let x = h.x;
    let z = h.z;
    if (h.kind === 'spinner' && h.orbit && h.speed) {
      const a = m.elapsed * h.speed;
      x += Math.cos(a) * h.orbit;
      z += Math.sin(a) * h.orbit;
    } else if (h.kind === 'log' && h.orbit && h.speed) {
      const slide = Math.sin(m.elapsed * h.speed) * h.orbit;
      x += -Math.sin(h.a ?? 0) * slide;
      z += Math.cos(h.a ?? 0) * slide;
    }
    out.push({ x, z, r: h.r, kind: h.kind });
  }
  return out;
}

/** Shared-tub simulation for the co-op slide run. */
function stepCrew(m: MatchState, dt: number) {
  const crew = m.crew!;
  const track = m.map.track!;
  const b = crew.body;
  const playing = m.phase === 'playing' && m.freeze <= 0 && !crew.finished;
  crew.sync = Math.max(0, crew.sync - dt);
  if (crew.hitCd > 0) crew.hitCd = Math.max(0, crew.hitCd - dt);
  if (b.stun > 0) b.stun = Math.max(0, b.stun - dt);

  let teamFarts = 0;
  let bx = 0;
  let bz = 0;

  for (const p of m.players) {
    if (p.body.cooldown > 0) p.body.cooldown = Math.max(0, p.body.cooldown - dt);
    const c = p.input;
    let ax = c.ax;
    let az = c.az;
    const mag = playing ? clamp(c.mag, 0, 1) : 0;
    const len = Math.hypot(ax, az);
    if (len > 1e-4) {
      ax /= len;
      az /= len;
    } else {
      ax = 0;
      az = 0;
    }
    if (mag > 0.06) {
      p.body.facing = turnToward(
        p.body.facing,
        Math.atan2(az, ax),
        PHYS.TURN_RATE * dt * (0.7 + mag * 0.3) * (b.stun > 0 ? 0.35 : 1),
      );
    }
    if (playing && c.fart && p.body.cooldown <= 0) {
      p.body.cooldown = PHYS.FART_COOLDOWN;
      b.vx += Math.cos(p.body.facing) * CREW.FART_POWER;
      b.vz += Math.sin(p.body.facing) * CREW.FART_POWER;
      bx += Math.cos(p.body.facing);
      bz += Math.sin(p.body.facing);
      teamFarts++;
      crew.sync = CREW.SYNC_WINDOW;
      p.lastFart = m.elapsed;
      m.events.push({
        k: 'fart',
        id: p.id,
        x: b.x - Math.cos(p.body.facing) * 0.9,
        z: b.z - Math.sin(p.body.facing) * 0.9,
        f: p.body.facing,
        tier: 2,
      });
    }
  }
  crew.farters = teamFarts;

  // everyone blasting together is worth more than four solo puffs
  if (teamFarts >= 2) {
    const n = Math.hypot(bx, bz) || 1;
    const bonus = CREW.TEAM_BONUS * (teamFarts - 1);
    b.vx += (bx / n) * bonus;
    b.vz += (bz / n) * bonus;
    m.events.push({ k: 'boost', id: 'crew', x: b.x, z: b.z });
  }

  applyWaterDrag(b, dt);
  const sp = Math.hypot(b.vx, b.vz);
  if (sp > CREW.MAX_SPEED) {
    b.vx = (b.vx / sp) * CREW.MAX_SPEED;
    b.vz = (b.vz / sp) * CREW.MAX_SPEED;
  }
  updateHeading(b, dt);
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.y = 0;

  // slide trough walls
  const near = trackNearest(m.map, b.x, b.z);
  const limit = Math.max(1.6, track.width / 2 - PHYS.TUB_RADIUS * 0.7);
  if (near.dist > limit) {
    b.x = near.x + near.nx * limit;
    b.z = near.z + near.nz * limit;
    const vn = b.vx * near.nx + b.vz * near.nz;
    if (vn > 0) {
      b.vx -= (1 + PHYS.WALL_RESTITUTION) * vn * near.nx;
      b.vz -= (1 + PHYS.WALL_RESTITUTION) * vn * near.nz;
      b.vx *= CREW.WALL_KEEP;
      b.vz *= CREW.WALL_KEEP;
      if (vn > 3) m.events.push({ k: 'wall', id: 'crew', x: b.x, z: b.z, power: vn });
    }
  }

  // spikes and rolling logs: they shove the tub and scrub speed, they never wall it in
  for (const h of hazardPositions(m)) {
    const dx = b.x - h.x;
    const dz = b.z - h.z;
    const d = Math.hypot(dx, dz);
    const min = h.r + PHYS.TUB_RADIUS;
    if (d >= min || d < 1e-5) continue;
    const nx = dx / d;
    const nz = dz / d;
    b.x = h.x + nx * min;
    b.z = h.z + nz * min;
    if (crew.hitCd > 0) continue;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      b.vx -= 1.2 * vn * nx;
      b.vz -= 1.2 * vn * nz;
    }
    const keep = h.kind === 'log' ? CREW.OBSTACLE_KEEP + 0.25 : CREW.OBSTACLE_KEEP + 0.1;
    b.vx = b.vx * keep + nx * 3.4;
    b.vz = b.vz * keep + nz * 3.4;
    b.stun = Math.max(b.stun, h.kind === 'log' ? 0.14 : 0.26);
    crew.hitCd = 0.5;
    m.events.push({ k: 'hit', x: b.x, z: b.z, power: h.kind === 'log' ? 5 : 8, a: 'crew' });
  }

  // checkpoints: get the whole tub through the gate
  if (playing) {
    const n = track.checkpoints.length;
    const cp = track.checkpoints[crew.cp % n];
    if (Math.hypot(b.x - cp.x, b.z - cp.z) < cp.r) {
      crew.cp++;
      m.events.push({ k: 'checkpoint', id: 'crew', n: crew.cp, total: n });
      if (crew.cp >= n) {
        crew.finished = true;
        crew.finishTime = m.elapsed;
        endMatch(m, 'crew-finish');
      }
    }
  }

  for (const p of m.players) {
    p.body.x = b.x;
    p.body.z = b.z;
    p.body.y = b.y;
    p.body.vx = b.vx;
    p.body.vz = b.vz;
    p.body.heading = b.heading;
    p.progress = crew.cp;
    p.score = crew.cp;
  }
}

function stepPlayersAndCollisions(m: MatchState, dt: number) {
  const live = m.players.filter((p) => p.alive);
  const hazardCd = (p: PlayerState) => p.padCd > 0;

  for (const p of live) {
    const wasAir = p.body.y > 0.05;
    const mud =
      m.mode === 'race' && m.map.track
        ? distToTrack(m.map, p.body.x, p.body.z) > m.map.track.width * 0.56 + 1.0
        : false;
    const canControl = m.phase === 'playing' && m.freeze <= 0 && !p.finished;
    const res = stepBody(p.body, p.input, dt, { canControl, mud });
    if (res.farted) {
      p.lastFart = m.elapsed;
      m.events.push({
        k: 'fart',
        id: p.id,
        x: p.body.x - Math.cos(p.body.facing) * 1.0,
        z: p.body.z - Math.sin(p.body.facing) * 1.0,
        f: p.body.facing,
        tier: res.tier,
      });
    }
    if (res.landImpact > 2 && wasAir) {
      m.events.push({
        k: 'land',
        id: p.id,
        x: p.body.x,
        z: p.body.z,
        power: res.landImpact,
      });
    }
    if (m.phase === 'playing' && m.freeze <= 0) applyWorldForces(m, p, dt);
    void hazardCd;
  }

  // player collisions
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (Math.abs(a.body.y - b.body.y) > 1.4) continue;
      const da = { ...a.body, radius: PHYS.TUB_RADIUS, mass: PHYS.TUB_MASS };
      const db = { ...b.body, radius: PHYS.TUB_RADIUS, mass: PHYS.TUB_MASS };
      const impact = collideCircles(da, db, PHYS.RESTITUTION);
      if (impact > 0) {
        Object.assign(a.body, { x: da.x, z: da.z, vx: da.vx, vz: da.vz });
        Object.assign(b.body, { x: db.x, z: db.z, vx: db.vx, vz: db.vz });
      }
      if (impact > 0.6) {
        m.events.push({
          k: 'hit',
          x: (a.body.x + b.body.x) / 2,
          z: (a.body.z + b.body.z) / 2,
          power: impact,
          a: a.id,
          b: b.id,
        });
        if (impact > 4) {
          const stun = Math.min(0.5, impact * PHYS.STUN_PER_SPEED);
          a.body.stun = Math.max(a.body.stun, stun);
          b.body.stun = Math.max(b.body.stun, stun);
        }
      }
    }
  }

  // hazards
  const hazards = hazardPositions(m);
  for (const p of live) {
    for (const h of hazards) {
      if (p.body.y > 1.6) continue;
      const impact = collideStaticCircle(
        { ...p.body, radius: PHYS.TUB_RADIUS, mass: PHYS.TUB_MASS },
        h.x,
        h.z,
        h.r,
        1.05,
      );
      // collideStaticCircle mutates a copy; redo the push on the real body
      if (impact > 0) {
        const nx = p.body.x - h.x;
        const nz = p.body.z - h.z;
        const d = Math.hypot(nx, nz) || 1;
        const min = h.r + PHYS.TUB_RADIUS;
        p.body.x = h.x + (nx / d) * min;
        p.body.z = h.z + (nz / d) * min;
        p.body.vx *= 1.06;
        p.body.vz *= 1.06;
        p.body.stun = Math.max(p.body.stun, 0.12);
        m.events.push({ k: 'hit', x: p.body.x, z: p.body.z, power: impact + 3, a: p.id });
      }
    }
  }
}

function stepRace(m: MatchState, dt: number) {
  const track = m.map.track!;
  for (const p of m.players) {
    if (!p.alive) continue;
    if (p.finished) {
      p.body.vx *= Math.exp(-1.6 * dt);
      p.body.vz *= Math.exp(-1.6 * dt);
      continue;
    }
    const cp = track.checkpoints[p.cp % track.checkpoints.length];
    const d = Math.hypot(p.body.x - cp.x, p.body.z - cp.z);
    p.progress = p.lap * track.checkpoints.length + p.cp;
    if (d < cp.r) {
      p.cp++;
      m.events.push({ k: 'checkpoint', id: p.id, n: p.cp, total: track.checkpoints.length });
      if (p.cp >= track.checkpoints.length) {
        p.cp = 0;
        p.lap++;
        if (p.lap >= track.laps) {
          p.finished = true;
          p.finishTime = m.elapsed;
          p.place = ++m.finishCount;
          p.score = p.place;
          m.events.push({ k: 'finish', id: p.id, place: p.place });
        } else {
          m.events.push({ k: 'lap', id: p.id, lap: p.lap + 1 });
        }
      }
      p.progress = p.lap * track.checkpoints.length + p.cp;
    }
    // arena walls
    const a = m.map.arena;
    if (a.type === 'rect') {
      const hw = a.w / 2 - PHYS.TUB_RADIUS;
      const hh = a.h / 2 - PHYS.TUB_RADIUS;
      let hit = 0;
      if (p.body.x > hw) {
        hit = Math.max(hit, p.body.vx);
        p.body.x = hw;
        p.body.vx = -p.body.vx * PHYS.WALL_RESTITUTION;
      } else if (p.body.x < -hw) {
        hit = Math.max(hit, -p.body.vx);
        p.body.x = -hw;
        p.body.vx = -p.body.vx * PHYS.WALL_RESTITUTION;
      }
      if (p.body.z > hh) {
        hit = Math.max(hit, p.body.vz);
        p.body.z = hh;
        p.body.vz = -p.body.vz * PHYS.WALL_RESTITUTION;
      } else if (p.body.z < -hh) {
        hit = Math.max(hit, -p.body.vz);
        p.body.z = -hh;
        p.body.vz = -p.body.vz * PHYS.WALL_RESTITUTION;
      }
      if (hit > 3) m.events.push({ k: 'wall', id: p.id, x: p.body.x, z: p.body.z, power: hit });
    }
  }

  const allDone = m.players.every((p) => p.finished);
  if (allDone || m.timer <= 0) {
    endMatch(m, allDone ? 'all-finished' : 'time');
  }
}

function stepFootball(m: MatchState, dt: number) {
  const ball = m.ball!;
  const a = m.map.arena;
  const hw = (a as { w: number }).w / 2;
  const hh = (a as { h: number }).h / 2;

  if (m.freeze > 0) {
    m.freeze = Math.max(0, m.freeze - dt);
    ball.vx *= Math.exp(-6 * dt);
    ball.vz *= Math.exp(-6 * dt);
  } else {
    // drag
    ball.vx -= ball.vx * BALL.DRAG * dt;
    ball.vz -= ball.vz * BALL.DRAG * dt;
    const sp = Math.hypot(ball.vx, ball.vz);
    if (sp > BALL.MAX_SPEED) {
      ball.vx = (ball.vx / sp) * BALL.MAX_SPEED;
      ball.vz = (ball.vz / sp) * BALL.MAX_SPEED;
    }
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    ball.spin += (ball.vx * 0.4 - ball.vz * 0.2) * dt;
  }

  // tub vs ball
  for (const p of m.players) {
    if (!p.alive) continue;
    const dx = ball.x - p.body.x;
    const dz = ball.z - p.body.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dp = { ...p.body, radius: PHYS.TUB_RADIUS, mass: PHYS.TUB_MASS };
    const impact = collideCircles(dp, ball, BALL.RESTITUTION);
    if (impact > 0) {
      Object.assign(p.body, { x: dp.x, z: dp.z, vx: dp.vx, vz: dp.vz });
    }
    if (impact > 0.4) {
      const nx = dx / dist;
      const nz = dz / dist;
      const fan = clamp(impact / 8, 0, 1.4);
      ball.vx += nx * impact * 0.34 * BALL.TUB_PUSH;
      ball.vz += nz * impact * 0.34 * BALL.TUB_PUSH;
      p.touches++;
      m.events.push({
        k: 'hit',
        x: ball.x,
        z: ball.z,
        power: impact,
        a: p.id,
      });
      void fan;
    }
  }

  // hazards vs ball
  for (const h of hazardPositions(m)) {
    collideStaticCircle(ball, h.x, h.z, h.r, 0.9);
  }

  // goal detection
  for (const goal of m.map.goals ?? []) {
    const inMouth = Math.abs(ball.z) < goal.width / 2;
    const crossed = goal.x < 0 ? ball.x < goal.x + 0.9 : ball.x > goal.x - 0.9;
    if (inMouth && crossed) {
      const scoring = 1 - goal.team;
      m.scores[scoring]++;
      m.lastGoalTeam = scoring;
      m.events.push({ k: 'goal', team: scoring });
      resetForKickoff(m);
      m.freeze = 1.1;
      break;
    }
  }

  // walls (ball) — goal mouths are handled above
  const bx = hw - ball.radius;
  const bz = hh - ball.radius;
  if (ball.z > bz) {
    ball.z = bz;
    ball.vz = -Math.abs(ball.vz) * BALL.RESTITUTION;
  } else if (ball.z < -bz) {
    ball.z = -bz;
    ball.vz = Math.abs(ball.vz) * BALL.RESTITUTION;
  }
  if (ball.x > bx) {
    ball.x = bx;
    ball.vx = -Math.abs(ball.vx) * BALL.RESTITUTION;
  } else if (ball.x < -bx) {
    ball.x = -bx;
    ball.vx = Math.abs(ball.vx) * BALL.RESTITUTION;
  }
  if (Math.hypot(ball.vx, ball.vz) > 1.2) {
    const sp = Math.hypot(ball.vx, ball.vz);
    ball.spin += sp * dt * 0.4;
  }

  // players bounds
  for (const p of m.players) {
    if (!p.alive) continue;
    if (a.type !== 'rect') continue;
    const limX = hw - PHYS.TUB_RADIUS;
    const limZ = hh - PHYS.TUB_RADIUS;
    let impact = 0;
    if (p.body.x > limX) {
      impact = Math.max(impact, p.body.vx);
      p.body.x = limX;
      p.body.vx = -p.body.vx * PHYS.WALL_RESTITUTION;
    } else if (p.body.x < -limX) {
      impact = Math.max(impact, -p.body.vx);
      p.body.x = -limX;
      p.body.vx = -p.body.vx * PHYS.WALL_RESTITUTION;
    }
    if (p.body.z > limZ) {
      impact = Math.max(impact, p.body.vz);
      p.body.z = limZ;
      p.body.vz = -p.body.vz * PHYS.WALL_RESTITUTION;
    } else if (p.body.z < -limZ) {
      impact = Math.max(impact, -p.body.vz);
      p.body.z = -limZ;
      p.body.vz = -p.body.vz * PHYS.WALL_RESTITUTION;
    }
    if (impact > 3) m.events.push({ k: 'wall', id: p.id, x: p.body.x, z: p.body.z, power: impact });
  }

  if (m.scores[0] >= MATCH.FOOTBALL_TARGET || m.scores[1] >= MATCH.FOOTBALL_TARGET || m.timer <= 0) {
    endMatch(m, 'time');
  }
}

function stepSumo(m: MatchState, dt: number) {
  const shrink = clamp(m.elapsed / (MATCH.SUMO_TIME * 0.78), 0, 1);
  m.arenaR = lerp(MATCH.SUMO_START_RADIUS, MATCH.SUMO_MIN_RADIUS, shrink);

  for (const p of m.players) {
    if (!p.alive) continue;
    const d = Math.hypot(p.body.x, p.body.z);
    if (d > m.arenaR + 0.25) {
      p.alive = false;
      p.elimAt = m.elapsed;
      p.place = Math.max(1, aliveCount(m) + 1);
      m.events.push({ k: 'elim', id: p.id, x: p.body.x, z: p.body.z });
      p.body.vx *= 0.3;
      p.body.vz *= 0.3;
    }
  }
  const alive = m.players.filter((p) => p.alive).length;
  if (alive <= 1 || m.timer <= 0) endMatch(m, alive <= 1 ? 'last-one' : 'time');
}

function stepSurvival(m: MatchState, dt: number) {
  const grid = m.map.survivalGrid!;
  m.dropTimer -= dt;
  if (m.dropTimer <= 0) {
    m.dropTimer = MATCH.SURVIVAL_DROP_INTERVAL;
    const total = grid.cols * grid.rows;
    const remaining = m.tiles.filter((t) => t).length;
    const perWave = Math.max(2, Math.round((total / 26) * (1 + (total - remaining) / total)));
    for (let i = 0; i < perWave && m.dropCursor < m.dropOrder.length; i++) {
      const idx = m.dropOrder[m.dropCursor++];
      if (m.tiles[idx]) m.tiles[idx] = false;
    }
  }
  for (const p of m.players) {
    if (!p.alive) continue;
    const c = Math.round(p.body.x / grid.size + (grid.cols - 1) / 2);
    const r = Math.round(p.body.z / grid.size + (grid.rows - 1) / 2);
    let gone = true;
    if (c >= 0 && c < grid.cols && r >= 0 && r < grid.rows) {
      gone = !m.tiles[r * grid.cols + c];
      if (gone) {
        // check neighbouring tiles so you can cling to an edge
        const nb = [
          [c - 1, r],
          [c + 1, r],
          [c, r - 1],
          [c, r + 1],
        ];
        for (const [nc, nr] of nb) {
          if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
          if (!m.tiles[nr * grid.cols + nc]) continue;
          const tx = (nc - (grid.cols - 1) / 2) * grid.size;
          const tz = (nr - (grid.rows - 1) / 2) * grid.size;
          if (Math.hypot(p.body.x - tx, p.body.z - tz) < grid.size * 0.62) {
            gone = false;
            break;
          }
        }
      }
    }
    if (gone && p.body.y <= 0.15) {
      p.alive = false;
      p.falls++;
      p.elimAt = m.elapsed;
      p.place = Math.max(1, aliveCount(m) + 1);
      m.events.push({ k: 'elim', id: p.id, x: p.body.x, z: p.body.z });
    }
  }
  const alive = m.players.filter((p) => p.alive).length;
  if (alive <= 1 || m.timer <= 0) endMatch(m, alive <= 1 ? 'last-one' : 'time');
}

function aliveCount(m: MatchState) {
  return m.players.filter((p) => p.alive).length;
}

export function endMatch(m: MatchState, reason: string) {
  if (m.ended) return;
  m.ended = true;
  m.phase = 'over';
  m.endReason = reason;
  m.events.push({ k: 'end', reason });
  if (m.mode === 'race' || m.mode === 'football' || m.mode === 'crew') {
    assignPlaces(m);
  } else {
    // eliminated players already hold places; survivors share the win
    let nextPlace = 1;
    const survivors = m.players.filter((p) => p.alive);
    if (survivors.length === 0) {
      const sorted = [...m.players].sort((a, b) => b.elimAt - a.elimAt);
      sorted.forEach((p, i) => (p.place = i + 1));
    } else {
      survivors.forEach((p) => (p.place = 1));
      nextPlace = 2;
      const out = m.players.filter((p) => !p.alive).sort((a, b) => b.elimAt - a.elimAt);
      out.forEach((p) => (p.place = nextPlace++));
    }
  }
}

export function assignPlaces(m: MatchState) {
  if (m.mode === 'crew') {
    const crew = m.crew;
    const won = !!crew?.finished;
    const cp = crew?.cp ?? 0;
    m.players.forEach((p) => {
      p.place = won ? 1 : 2;
      p.finished = won;
      p.finishTime = won ? (crew?.finishTime ?? 0) : 0;
      p.score = Math.round(won ? 1000 + cp * 10 - (crew?.finishTime ?? 0) * 3 : cp * 10);
    });
    return;
  }
  if (m.mode === 'race') {
    const sorted = [...m.players].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((p, i) => (p.place = i + 1));
  } else if (m.mode === 'football') {
    const [a, b] = m.scores;
    m.players.forEach((p) => {
      const mine = m.scores[p.team];
      const theirs = m.scores[1 - p.team];
      p.place = mine >= theirs ? 1 : 2;
      p.score = mine;
    });
  }
}

export function stepMatch(m: MatchState, dt: number) {
  if (m.phase === 'over') return;
  m.elapsed += dt;
  if (m.phase === 'countdown') {
    m.countdown -= dt;
    if (m.countdown <= 0) {
      m.phase = 'playing';
      m.countdown = 0;
      m.events.push({ k: 'go' });
    }
    // let bodies settle but keep them frozen
    for (const p of m.players) {
      p.input = { ax: 0, az: 0, mag: 0, fart: false };
    }
    return;
  }

  m.timer = Math.max(0, m.timer - dt);

  if (m.mode === 'crew') {
    stepCrew(m, dt);
    if (m.timer <= 0) endMatch(m, 'time');
    return;
  }

  stepPlayersAndCollisions(m, dt);

  if (m.mode === 'race') stepRace(m, dt);
  else if (m.mode === 'football') stepFootball(m, dt);
  else if (m.mode === 'sumo') stepSumo(m, dt);
  else stepSurvival(m, dt);
}

export function makeSnapshotPayload(m: MatchState, tick: number) {
  return {
    type: 'snap' as const,
    t: Date.now(),
    tick,
    phase: m.phase,
    timer: m.timer,
    countdown: m.countdown,
    players: m.players.map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      bot: p.bot,
      x: p.body.x,
      z: p.body.z,
      y: p.body.y,
      vx: p.body.vx,
      vz: p.body.vz,
      f: m.crew ? m.crew.body.heading : p.body.heading,
      charge: p.body.charge,
      alive: p.alive,
      stun: p.body.stun,
      score: p.score,
      lap: p.lap,
      cp: p.cp,
      finished: p.finished,
      finishTime: p.finishTime,
      cosmetic: p.cosmetic,
      aim: p.body.facing,
    })),
    crew: m.crew
      ? {
          cp: m.crew.cp,
          totalCp: m.map.track?.checkpoints.length ?? 0,
          finished: m.crew.finished,
          finishTime: m.crew.finishTime,
          sync: m.crew.sync,
        }
      : null,
    ball: m.ball
      ? { x: m.ball.x, z: m.ball.z, y: 0, vx: m.ball.vx, vz: m.ball.vz, spin: m.ball.spin }
      : null,
    arenaR: m.mode === 'sumo' ? m.arenaR : null,
    tiles: m.mode === 'survival' ? m.tiles : null,
    scores: m.mode === 'football' ? m.scores : null,
    events: m.events.slice(0, 48),
    standings: standings(m),
  };
}

export function standings(m: MatchState): string[] {
  if (m.mode === 'crew') return m.players.map((p) => p.id);
  if (m.mode === 'race') {
    return [...m.players]
      .sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return playerProgress(m, b) - playerProgress(m, a);
      })
      .map((p) => p.id);
  }
  if (m.mode === 'football') {
    return [...m.players].sort((a, b) => a.team - b.team).map((p) => p.id);
  }
  return [...m.players]
    .sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return a.elimAt - b.elimAt;
    })
    .map((p) => p.id);
}

export type ResultRow = {
  id: string;
  name: string;
  bot: boolean;
  place: number;
  score: number;
  team: number;
  detail: string;
  time: number;
};

export function computeResults(m: MatchState): ResultRow[] {
  assignPlaces(m);
  const rows: ResultRow[] = m.players.map((p) => {
    let detail = '';
    if (m.mode === 'crew') {
      detail = m.crew?.finished ? `Crew finish ${formatTime(m.crew.finishTime)}` : `${m.crew?.cp ?? 0}/${m.map.track?.checkpoints.length ?? 0} gates`;
    } else if (m.mode === 'race') {
      detail = p.finished ? formatTime(p.finishTime) : `${Math.max(0, m.map.track!.laps - p.lap)} lap(s) left`;
    } else if (m.mode === 'football') {
      detail = `${m.scores[p.team]} – ${m.scores[1 - p.team]}`;
    } else {
      detail = p.alive ? 'Last tub standing' : 'Splashdown';
    }
    return {
      id: p.id,
      name: p.name,
      bot: p.bot,
      place: p.place,
      score: m.mode === 'football' ? m.scores[p.team] : p.score,
      team: p.team,
      detail,
      time: p.finished ? p.finishTime : m.elapsed,
    };
  });
  rows.sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
  return rows;
}

export function formatTime(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t * 100) % 100);
  return `${m}:${s.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}`;
}

export function makeInput(ax: number, az: number, mag: number, fart: boolean): Control {
  return { ax, az, mag: clamp(mag, 0, 1), fart: !!fart };
}

/** Client-side prediction helper: step only my own tub using the map's world rules. */
export function predictBody(
  body: Body,
  input: Control,
  dt: number,
  m: { mode: ModeId; map: MapDef },
) {
  const mud =
    m.mode === 'race' && m.map.track
      ? distToTrack(m.map, body.x, body.z) > m.map.track.width * 0.56 + 1.0
      : false;
  return stepBody(body, input, dt, { canControl: true, mud });
}

export const MATCH_DT = DT;
