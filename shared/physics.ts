import { PHYS, clamp, turnToward } from './constants';

export type Body = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  y: number;
  vy: number;
  facing: number;
  charge: number;
  cooldown: number;
  stun: number;
};

export type Control = { ax: number; az: number; mag: number; fart: boolean };

export type StepResult = {
  farted: boolean;
  tier: number;
  landImpact: number;
};

export type StepOpts = {
  canControl?: boolean;
  mud?: boolean;
  gravity?: number;
  noFriction?: boolean;
};

export function makeBody(x = 0, z = 0, facing = 0): Body {
  return { x, z, vx: 0, vz: 0, y: 0, vy: 0, facing, charge: 0, cooldown: 0, stun: 0 };
}

/**
 * The heart of the game. One fixed step of a bathtub's motion.
 *
 * Flow: steer -> instant burst opposite facing -> paddle -> drag/friction
 *       -> projection onto forward axis (grip) -> gravity -> integrate.
 *
 * A fart fires the moment the button is pressed (no charge-up); the cooldown is the
 * only gate, so timing and aim decide the burst instead of holding a bar.
 * The velocity-direction / facing mismatch is the drift: momentum is preserved in
 * the forward axis, lateral slides get scrubbed off gradually.
 */
export function stepBody(b: Body, c: Control, dt: number, opts: StepOpts = {}): StepResult {
  const res: StepResult = { farted: false, tier: 1, landImpact: 0 };
  const canControl = opts.canControl !== false;
  const air = b.y > 0.04;
  let mag = canControl ? clamp(c.mag, 0, 1) : 0;
  let ax = c.ax;
  let az = c.az;
  const m = Math.hypot(ax, az);
  if (m > 1e-4) {
    ax /= m;
    az /= m;
  } else {
    ax = 0;
    az = 0;
  }
  if (b.stun > 0) mag *= 0.1;

  // ---- steering -------------------------------------------------------
  const turnRate = (air ? PHYS.AIR_TURN : PHYS.TURN_RATE) * (b.stun > 0 ? 0.2 : 1);
  if (mag > 0.1) b.facing = turnToward(b.facing, Math.atan2(az, ax), turnRate * dt);

  if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);
  if (b.stun > 0) b.stun = Math.max(0, b.stun - dt);

  // ---- instant burst -------------------------------------------------
  b.charge = 0;
  if (canControl && c.fart && b.cooldown <= 0 && b.stun <= 0) {
    const power = PHYS.FART_POWER;
    // the burst leaves the nozzle at the back, shoving the tub forward
    b.vx += Math.cos(b.facing) * power;
    b.vz += Math.sin(b.facing) * power;
    if (air) b.vy += power * 0.06;
    b.cooldown = PHYS.FART_COOLDOWN;
    res.farted = true;
    res.tier = 2;
  }

  // ---- paddling (slow, always available) ----------------------------
  if (mag > 0.15 && ax + az !== 0) {
    const mult = air ? PHYS.AIR_PADDLE_MUL : 1;
    const along = b.vx * ax + b.vz * az;
    if (along < PHYS.PADDLE_SPEED * mag) {
      const add = Math.min(PHYS.PADDLE_ACCEL * dt * mag * mult, PHYS.PADDLE_SPEED * mag - along + 0.5);
      b.vx += ax * add;
      b.vz += az * add;
    }
  }

  // ---- drag & friction ----------------------------------------------
  const speed = Math.hypot(b.vx, b.vz);
  if (air) {
    const k = PHYS.AIR_DRAG;
    b.vx -= b.vx * k * dt;
    b.vz -= b.vz * k * dt;
  } else {
    const k = PHYS.LINEAR_DRAG + PHYS.SPEED_DRAG * speed + (opts.mud ? PHYS.MUD_DRAG : 0);
    b.vx -= b.vx * k * dt;
    b.vz -= b.vz * k * dt;
    if (opts.mud) {
      const sp = Math.hypot(b.vx, b.vz);
      const drop = Math.min(sp, PHYS.MUD_FRICTION * dt);
      if (sp > 1e-4) {
        b.vx -= (b.vx / sp) * drop;
        b.vz -= (b.vz / sp) * drop;
      }
    } else if (mag < 0.15 && !opts.noFriction) {
      const sp = Math.hypot(b.vx, b.vz);
      const drop = Math.min(sp, PHYS.FRICTION * dt);
      if (sp > 1e-4) {
        b.vx -= (b.vx / sp) * drop;
        b.vz -= (b.vz / sp) * drop;
      }
    }
  }

  // ---- grip: lateral velocity is scrubbed, forward momentum carried --
  const grip = air ? PHYS.AIR_LATERAL_GRIP : PHYS.LATERAL_GRIP;
  const fx = Math.cos(b.facing);
  const fz = Math.sin(b.facing);
  let vf = b.vx * fx + b.vz * fz;
  let vl = b.vx * -fz + b.vz * fx;
  vl *= Math.exp(-grip * dt);
  if (vf > PHYS.MAX_SPEED) vf = PHYS.MAX_SPEED;
  if (vf < -PHYS.MAX_SPEED * 0.7) vf = -PHYS.MAX_SPEED * 0.7;
  b.vx = fx * vf - fz * vl;
  b.vz = fz * vf + fx * vl;

  // ---- vertical ------------------------------------------------------
  if (b.y > 0 || b.vy > 0) {
    b.vy -= (opts.gravity ?? PHYS.GRAVITY) * dt;
    b.y += b.vy * dt;
    if (b.y <= 0) {
      b.y = 0;
      if (b.vy < -1.2) {
        res.landImpact = -b.vy;
        b.vy = -b.vy * PHYS.LAND_RESTITUTION;
        if (b.vy < 1.1) b.vy = 0;
      } else {
        b.vy = 0;
      }
    }
  }

  // ---- integrate -----------------------------------------------------
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  return res;
}

export type DynBody = { x: number; z: number; vx: number; vz: number; radius: number; mass: number };

/** Two dynamic circles collide. Returns relative impact speed (0 if apart). */
export function collideCircles(a: DynBody, b: DynBody, restitution: number): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  const min = a.radius + b.radius;
  if (dist >= min || dist < 1e-5) return 0;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = min - dist;
  const totalInv = 1 / a.mass + 1 / b.mass;
  a.x -= nx * overlap * (1 / a.mass / totalInv);
  a.z -= nz * overlap * (1 / a.mass / totalInv);
  b.x += nx * overlap * (1 / b.mass / totalInv);
  b.z += nz * overlap * (1 / b.mass / totalInv);
  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const sep = rvx * nx + rvz * nz;
  if (sep > 0) return 0;
  const j = (-(1 + restitution) * sep) / totalInv;
  a.vx -= (nx * j) / a.mass;
  a.vz -= (nz * j) / a.mass;
  b.vx += (nx * j) / b.mass;
  b.vz += (nz * j) / b.mass;
  return Math.abs(sep);
}

/** Push a dynamic circle out of a static circle and reflect it. */
export function collideStaticCircle(
  a: DynBody,
  cx: number,
  cz: number,
  radius: number,
  restitution: number,
): number {
  const dx = a.x - cx;
  const dz = a.z - cz;
  const dist = Math.hypot(dx, dz);
  const min = a.radius + radius;
  if (dist >= min) return 0;
  const nx = dist > 1e-5 ? dx / dist : 1;
  const nz = dist > 1e-5 ? dz / dist : 0;
  a.x = cx + nx * min;
  a.z = cz + nz * min;
  const vn = a.vx * nx + a.vz * nz;
  if (vn < 0) {
    a.vx -= (1 + restitution) * vn * nx;
    a.vz -= (1 + restitution) * vn * nz;
    return -vn;
  }
  return 0;
}

/** Arena walls. Returns impact speed. */
export function collideBounds(
  a: DynBody,
  shape: { type: 'rect'; w: number; h: number } | { type: 'circle'; r: number },
  restitution = PHYS.WALL_RESTITUTION,
): number {
  let impact = 0;
  if (shape.type === 'circle') {
    const dist = Math.hypot(a.x, a.z);
    const lim = shape.r - a.radius;
    if (dist > lim && dist > 1e-5) {
      const nx = a.x / dist;
      const nz = a.z / dist;
      a.x = nx * lim;
      a.z = nz * lim;
      const vn = a.vx * nx + a.vz * nz;
      if (vn > 0) {
        a.vx -= (1 + restitution) * vn * nx;
        a.vz -= (1 + restitution) * vn * nz;
        impact = vn;
      }
    }
  } else {
    const hw = shape.w / 2 - a.radius;
    const hh = shape.h / 2 - a.radius;
    if (a.x > hw) {
      impact = Math.max(impact, a.vx);
      a.x = hw;
      if (a.vx > 0) a.vx = -a.vx * restitution;
    } else if (a.x < -hw) {
      impact = Math.max(impact, -a.vx);
      a.x = -hw;
      if (a.vx < 0) a.vx = -a.vx * restitution;
    }
    if (a.z > hh) {
      impact = Math.max(impact, a.vz);
      a.z = hh;
      if (a.vz > 0) a.vz = -a.vz * restitution;
    } else if (a.z < -hh) {
      impact = Math.max(impact, -a.vz);
      a.z = -hh;
      if (a.vz < 0) a.vz = -a.vz * restitution;
    }
  }
  return Math.max(0, impact);
}

export function bodySpeed(b: { vx: number; vz: number }) {
  return Math.hypot(b.vx, b.vz);
}
