export const stick = { x: 0, y: 0, active: false };
export const buttons = { fart: false };

const keys = new Set<string>();
// A very quick tap can start and end between two physics ticks. Latch it for a
// couple of ticks so an instant fart press is never swallowed.
let fartLatch = 0;

export function setStick(x: number, y: number, active = true) {
  stick.x = x;
  stick.y = y;
  stick.active = active;
}

export function setFart(v: boolean) {
  if (v && !buttons.fart) fartLatch = 2;
  buttons.fart = v;
}

export function isFartHeld() {
  return buttons.fart || keys.has('Space') || keys.has('KeyJ') || keys.has('ShiftLeft');
}

export function resetInput() {
  stick.x = 0;
  stick.y = 0;
  stick.active = false;
  buttons.fart = false;
  fartLatch = 0;
  keys.clear();
}

export type WorldInput = { ax: number; az: number; mag: number; fart: boolean };

/** Map stick / WASD into a world direction relative to the camera yaw. */
export function readInput(camYaw: number): WorldInput {
  const fartPressed = isFartHeld() || fartLatch > 0;
  if (fartLatch > 0) fartLatch--;
  let nx = stick.active ? stick.x : 0;
  let ny = stick.active ? stick.y : 0;
  let kx = 0;
  let ky = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
  if (kx !== 0 || ky !== 0) {
    nx = kx;
    ny = ky;
  }
  const rawLen = Math.hypot(nx, ny);
  if (rawLen < 0.12) return { ax: 0, az: 0, mag: 0, fart: fartPressed };
  const mag = Math.min(1, rawLen);
  const ux = nx / rawLen;
  const uy = ny / rawLen;
  const rightX = -Math.sin(camYaw);
  const rightZ = Math.cos(camYaw);
  const fwdX = Math.cos(camYaw);
  const fwdZ = Math.sin(camYaw);
  // screen up (uy < 0) maps to forward
  const ax = rightX * ux - fwdX * uy;
  const az = rightZ * ux - fwdZ * uy;
  return { ax, az, mag, fart: fartPressed };
}

export function installKeyboard() {
  if ((window as unknown as { __tubKeys?: boolean }).__tubKeys) return;
  (window as unknown as { __tubKeys?: boolean }).__tubKeys = true;
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (!keys.has(e.code) && (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'ShiftLeft')) fartLatch = 2;
    keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
}
