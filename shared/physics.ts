import { PHYS, clamp, turnToward } from './constants';

export type Body = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  y: number;
  vy: number;
  /** Where the nozzle points: the fart shoves the tub this way. */
  facing: number;
  /** Visual yaw of the tub itself; it follows the water, never the stick. */
  heading: number;
  /** Remaining gas burn of the current fart, in seconds. */
  thrust: number;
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
  return {
    x,
    z,
    vx: 0,
    vz: 0,
    y: 0,
    vy: 0,
    facing,
    heading: facing,
    thrust: 0,
    charge: 0,
    cooldown: 0,
    stun: 0,
  };
}

/**
 * Water drag. Exposed so the crew tub can share the exact same feel.
 */
export function applyWaterDrag(b: { vx: number; vz: number }, dt: number, mud = false) {
  const speed = Math.hypot(b.vx, b.vz);
  const k = PHYS.LINEAR_DRAG + PHYS.SPEED_DRAG * speed + (mud ? PHYS.MUD_DRAG : 0);
  const damp = Math.exp(-k * dt);
  b.vx *= damp;
  b.vz *= damp;
  if (mud) {
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 1e-4) {
      const drop = Math.min(sp, PHYS.MUD_FRICTION * dt);
      b.vx -= (b.vx / sp) * drop;
      b.vz -= (b.vz / sp) * drop;
    }
  }
}

/**
 * Nudge the tub's visual heading toward where it is actually travelling.
 * Turning is slow and speed dependent, so the hull never snaps around with the stick.
 */
export function updateHeading(b: Body, dt: number) {
  const speed = Math.hypot(b.vx, b.vz);
  // A parked tub stays parked: the hull only follows the water, never the stick.
  if (speed < 0.9) return;
  const rate = 2.2 + speed * 0.075;
  b.heading = turnToward(b.heading, Math.atan2(b.vz, b.vx), rate * dt);
}

/**
 * One fixed step of a bathtub's motion.
 *
 * The tub has no engine. Steering walks the rider around the rim, which aims the
 * nozzle; firing the fart is the only thing that moves the tub. The blast is a
 * kick plus a short gas burn, then pure water drag and momentum — so corners are
 * taken by aiming early and letting the tub carry its speed through them.
 */
export function stepBody(b: Body, c: Control, dt: number, opts: StepOpts = {}): StepResult {
  const res: StepResult = { farted: false, tier: 1, landImpact: 0 };
  const canControl = opts.canControl !== false;
  const air = b.y > 0.04;
  const mag = canControl ? clamp(c.mag, 0, 1) : 0;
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

  if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);
  if (b.stun > 0) b.stun = Math.max(0, b.stun - dt);

  // ---- aim: the rider walks around the rim -----------------------------
  if (mag > 0.06) {
    const turnRate = (air ? PHYS.AIR_TURN : PHYS.TURN_RATE) * (b.stun > 0 ? 0.35 : 1);
    b.facing = turnToward(b.facing, Math.atan2(az, ax), turnRate * dt * (0.75 + mag * 0.25));
  }

  // ---- the only engine -------------------------------------------------
  b.charge = 0;
  if (canControl && c.fart && b.cooldown <= 0) {
    // even a dazed bather can still toot: stun weakens the blast, never disables it
    const weak = b.stun > 0 ? 0.6 : 1;
    b.vx += Math.cos(b.facing) * PHYS.FART_KICK * weak;
    b.vz += Math.sin(b.facing) * PHYS.FART_KICK * weak;
    if (air) b.vy += 1.1;
    b.thrust = PHYS.FART_BURN * weak;
    b.cooldown = PHYS.FART_COOLDOWN;
    res.farted = true;
    res.tier = 2;
  }
  if (b.thrust > 0) {
    const burn = Math.min(dt, b.thrust);
    b.thrust = Math.max(0, b.thrust - dt);
    const power = PHYS.FART_ACCEL * burn * (air ? 0.45 : 1);
    b.vx += Math.cos(b.facing) * power;
    b.vz += Math.sin(b.facing) * power;
  }

  // ---- drag & friction -------------------------------------------------
  if (air) {
    const k = Math.exp(-PHYS.AIR_DRAG * dt);
    b.vx *= k;
    b.vz *= k;
  } else {
    applyWaterDrag(b, dt, opts.mud);
    if (opts.noFriction === false) {
      const sp = Math.hypot(b.vx, b.vz);
      if (sp < 0.35 && b.thrust <= 0 && mag < 0.06) {
        b.vx *= 0.9;
        b.vz *= 0.9;
      }
    }
  }

  const speed = Math.hypot(b.vx, b.vz);
  if (speed > PHYS.MAX_SPEED) {
    b.vx = (b.vx / speed) * PHYS.MAX_SPEED;
    b.vz = (b.vz / speed) * PHYS.MAX_SPEED;
  }
  updateHeading(b, dt);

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
