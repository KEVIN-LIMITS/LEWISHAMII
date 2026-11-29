import { angleDelta, clamp } from '../shared/constants';
import type { Control, MatchState, PlayerState } from '../shared/match';
import type { MapDef } from '../shared/types';

export const BOT_NAMES = [
  'Sir Toots',
  'Bubble Brent',
  'Gassy Gus',
  'Squeaky Pete',
  'Lil Puff',
  'Captain Splash',
  'Wobbly Wendy',
  'Drain Dan',
  'Señor Squeeze',
  'Puddle Pam',
  'Tubby Terry',
  'Cloudy Chloe',
  'Rumble Ron',
  'Breezy Bea',
  'Fizz Frida',
  'Soggy Sam',
];

type Brain = {
  seed: number;
  wander: number;
  skill: number;
  holding: boolean;
};

const brains = new Map<string, Brain>();

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function brainFor(id: string): Brain {
  let b = brains.get(id);
  if (!b) {
    const s = hash(id);
    b = { seed: s * Math.PI * 2, wander: 0, skill: 0.55 + s * 0.42, holding: false };
    brains.set(id, b);
  }
  return b;
}

function enemyGoal(map: MapDef, team: number) {
  const goals = map.goals ?? [];
  return goals.find((g) => g.team === team) ?? null;
}

export function botControl(m: MatchState, p: PlayerState, dt: number): Control {
  const b = brainFor(p.id);
  b.wander += dt * (0.7 + b.seed * 0.5);
  const wobble = Math.sin(b.wander * 1.7 + b.seed) * 0.18 * (1.2 - b.skill);
  let tx = p.body.x;
  let tz = p.body.z;
  let aimBoost = false;

  if (m.mode === 'race' && m.map.track) {
    const track = m.map.track;
    const cp = track.checkpoints[p.cp % track.checkpoints.length];
    // aim at a point slightly ahead of the gate to cut clean lines
    tx = cp.x + Math.cos(p.body.facing) * 0.5;
    tz = cp.z + Math.sin(p.body.facing) * 0.5;
    aimBoost = true;
  } else if (m.mode === 'football' && m.ball) {
    const goal = enemyGoal(m.map, p.team);
    const gx = goal ? goal.x : 0;
    const gz = 0;
    const bx = m.ball.x;
    const bz = m.ball.z;
    let dx = gx - bx;
    let dz = gz - bz;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    const behindX = bx - dx * (1.4 + 1.7);
    const behindZ = bz - dz * (1.4 + 1.7);
    const ballToGoal = dl;
    // defend when the ball is deep and an opponent is nearer
    const myGoal = (m.map.goals ?? []).find((g) => g.team === p.team);
    const ballNearMyGoal = myGoal ? Math.abs(bx - myGoal.x) < 16 : false;
    if (ballNearMyGoal && Math.hypot(behindX - p.body.x, behindZ - p.body.z) > 9) {
      tx = bx - dx * 3.4;
      tz = bz - dz * 3.4;
    } else {
      tx = behindX;
      tz = behindZ;
      if (Math.hypot(p.body.x - behindX, p.body.z - behindZ) < 3.5) {
        tx = bx + dx * 6;
        tz = bz + dz * 6;
      }
    }
    aimBoost = ballToGoal < 40;
  } else if (m.mode === 'sumo') {
    const distC = Math.hypot(p.body.x, p.body.z);
    if (distC > m.arenaR * 0.62) {
      tx = 0;
      tz = 0;
    } else {
      let best: PlayerState | null = null;
      let bestD = Infinity;
      for (const o of m.players) {
        if (o === p || !o.alive) continue;
        const d = Math.hypot(o.body.x - p.body.x, o.body.z - p.body.z);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
      if (best) {
        tx = best.body.x;
        tz = best.body.z;
      }
    }
    aimBoost = true;
  } else if (m.mode === 'crew' && m.map.track) {
    const track = m.map.track;
    const total = track.checkpoints.length;
    const cp = track.checkpoints[(m.crew?.cp ?? 0) % total];
    tx = cp.x;
    tz = cp.z;
    aimBoost = true;
    // sidestep the spikes and logs that sit on the racing line
    const speed = Math.hypot(p.body.vx, p.body.vz);
    if (m.map.hazards) {
      let pushX = 0;
      let pushZ = 0;
      for (const h of m.map.hazards) {
        const hx = h.x + (h.kind === 'log' && h.orbit && h.speed ? -Math.sin(h.a ?? 0) * Math.sin(m.elapsed * h.speed) * h.orbit : 0);
        const hz = h.z + (h.kind === 'log' && h.orbit && h.speed ? Math.cos(h.a ?? 0) * Math.sin(m.elapsed * h.speed) * h.orbit : 0);
        const dx = hx - p.body.x;
        const dz = hz - p.body.z;
        const d = Math.hypot(dx, dz);
        if (d > 16 || d < 1e-3) continue;
        const along = (dx * Math.cos(p.body.facing) + dz * Math.sin(p.body.facing)) / d;
        if (along < 0.05) continue;
        // when the tub is nearly stopped the sidestep matters far more than progress
        const w = (1 - d / 16) * 9 * (speed < 2.5 ? 2.4 : 1);
        pushX -= (dx / d) * w;
        pushZ -= (dz / d) * w;
      }
      tx += pushX;
      tz += pushZ;
    }
  } else if (m.mode === 'survival') {
    const grid = m.map.survivalGrid!;
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (!m.tiles[r * grid.cols + c]) continue;
        const x = (c - (grid.cols - 1) / 2) * grid.size;
        const z = (r - (grid.rows - 1) / 2) * grid.size;
        const d = Math.hypot(x - p.body.x, z - p.body.z);
        const centerBias = 1 - Math.hypot(x, z) / (grid.cols * grid.size * 0.5);
        let open = 0;
        for (let rr = -1; rr <= 1; rr++)
          for (let cc = -1; cc <= 1; cc++) {
            const nc = c + cc;
            const nr = r + rr;
            if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
            if (m.tiles[nr * grid.cols + nc]) open++;
          }
        const score = -d + centerBias * 4 + open * 1.4;
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
        }
      }
    }
    tx = bestX;
    tz = bestZ;
    aimBoost = true;
  }

  const dxT = tx - p.body.x;
  const dzT = tz - p.body.z;
  const dist = Math.hypot(dxT, dzT);
  const desired = Math.atan2(dzT, dxT) + wobble;
  const aligned = Math.abs(angleDelta(p.body.facing, desired)) < 0.38 + b.skill * 0.12;
  const speed = Math.hypot(p.body.vx, p.body.vz);

  let want = aimBoost ? 0.62 : 0.5;
  if (m.mode === 'race') {
    want = dist > 26 ? 0.92 : dist > 13 ? 0.7 : 0.38;
  } else if (m.mode === 'crew') {
    want = dist > 18 ? 0.95 : 0.6;
  } else if (m.mode === 'sumo') {
    want = dist > 8 ? 0.8 : 0.45;
  } else if (m.mode === 'football') {
    want = dist > 18 ? 0.8 : 0.45;
  }
  if (speed < 2.4) want = Math.min(1, want + 0.35);
  want = clamp(want * (0.85 + b.skill * 0.3), 0.2, 1);

  // bursts are instant now: bots tap whenever the cooldown is up and the line is good,
  // with a little human jitter so they do not all fire on the same frame
  const ready = p.body.cooldown <= 0 && p.body.stun <= 0;
  const tempo = Math.sin(b.wander * 2.1 + b.seed * 9) * 0.5 + 0.5;
  let fart = false;
  if (ready) {
    if (aligned && dist > 2 && tempo > 0.2) fart = true;
    if (!aligned && dist < 6.5) fart = true;
    if (dist > 18 && tempo > 0.42) fart = true;
  }
  b.holding = fart;

  const mag = dist < 1.6 ? 0.35 : 1;
  return {
    ax: Math.cos(desired),
    az: Math.sin(desired),
    mag,
    fart: m.phase === 'playing' ? fart : false,
  };
}

export function resetBrains() {
  brains.clear();
}
