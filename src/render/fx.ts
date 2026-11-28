import * as THREE from 'three';

type Particle = {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grow: number;
  drag: number;
  gravity: number;
  spin: number;
  baseOpacity: number;
  active: boolean;
};

type Ring = {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startSize: number;
  endSize: number;
  baseOpacity: number;
};

function radialTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shapeTexture(kind: 'star' | 'square' | 'heart') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 58 : 24;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
  } else if (kind === 'heart') {
    g.beginPath();
    g.moveTo(64, 108);
    g.bezierCurveTo(10, 68, 22, 20, 64, 42);
    g.bezierCurveTo(106, 20, 118, 68, 64, 108);
    g.fill();
  } else {
    g.fillRect(34, 34, 60, 60);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FX {
  private scene: THREE.Scene;
  private tex: THREE.Texture;
  private starTex: THREE.Texture;
  private squareTex: THREE.Texture;
  private pool: Particle[] = [];
  private rings: Ring[] = [];
  private ringGeo = new THREE.RingGeometry(0.42, 0.52, 24);
  private ringMats: THREE.MeshBasicMaterial[] = [];
  /** 0.55 on low-end phones, 1 on high: scales every emitted particle count. */
  readonly density: number;

  constructor(scene: THREE.Scene, quality: 'low' | 'medium' | 'high' = 'high') {
    this.scene = scene;
    this.tex = radialTexture();
    this.starTex = shapeTexture('star');
    this.squareTex = shapeTexture('square');
    this.density = quality === 'low' ? 0.42 : quality === 'medium' ? 0.7 : 1;
    const poolSize = Math.round(90 * this.density + 40);
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.scale.setScalar(1);
      scene.add(sprite);
      this.pool.push({
        sprite,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        grow: 1,
        drag: 1.6,
        gravity: 0,
        spin: 0,
        baseOpacity: 1,
        active: false,
      });
    }
    for (let i = 0; i < (quality === 'low' ? 5 : 9); i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.ringMats.push(mat);
      this.rings.push({ mesh, life: 0, maxLife: 0.5, startSize: 1, endSize: 3, baseOpacity: 0.7 });
    }
  }

  private grab(): Particle | null {
    for (const p of this.pool) if (!p.active) return p;
    return null;
  }

  puff(opts: {
    x: number;
    y: number;
    z: number;
    color: string;
    size: number;
    life?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    grow?: number;
    gravity?: number;
    drag?: number;
    opacity?: number;
    shape?: 'soft' | 'star' | 'square';
  }) {
    const p = this.grab();
    if (!p) return;
    const mat = p.sprite.material as THREE.SpriteMaterial;
    mat.map = opts.shape === 'star' ? this.starTex : opts.shape === 'square' ? this.squareTex : this.tex;
    mat.color.set(opts.color);
    mat.opacity = opts.opacity ?? 0.9;
    mat.rotation = Math.random() * Math.PI * 2;
    mat.needsUpdate = true;
    p.sprite.visible = true;
    p.sprite.position.set(opts.x, opts.y, opts.z);
    p.size = opts.size;
    p.sprite.scale.setScalar(opts.size);
    p.life = 0;
    p.maxLife = opts.life ?? 0.7;
    p.vx = opts.vx ?? (Math.random() - 0.5) * 9;
    p.vy = opts.vy ?? 0.6 + Math.random() * 2.4;
    p.vz = opts.vz ?? (Math.random() - 0.5) * 9;
    p.grow = opts.grow ?? 1.6;
    p.gravity = opts.gravity ?? 0;
    p.drag = opts.drag ?? 1.6;
    p.spin = (Math.random() - 0.5) * 4;
    p.baseOpacity = opts.opacity ?? 0.9;
    p.active = true;
  }

  fart(x: number, y: number, z: number, facing: number, tier: number, cosmetic: { color: string; color2: string; kind: string }) {
    const back = facing + Math.PI;
    const bx = x + Math.cos(back) * 0.6;
    const bz = z + Math.sin(back) * 0.6;
    const count = Math.round((10 + tier * 8) * this.density);
    for (let i = 0; i < count; i++) {
      const spread = 0.35 + Math.random() * 0.5;
      const ang = back + (Math.random() - 0.5) * spread;
      const sp = 6 + Math.random() * (5 + tier * 4);
      this.puff({
        x: bx + (Math.random() - 0.5) * 0.4,
        y: 0.25 + Math.random() * 0.35 + y,
        z: bz + (Math.random() - 0.5) * 0.4,
        color: Math.random() > 0.55 ? cosmetic.color : cosmetic.color2,
        size: 0.45 + Math.random() * 0.5 + tier * 0.15,
        life: 0.5 + Math.random() * 0.5,
        vx: Math.cos(ang) * sp,
        vy: 0.4 + Math.random() * 1.6,
        vz: Math.sin(ang) * sp,
        grow: 2 + Math.random() * 2,
        gravity: -1.4,
        drag: 2.4,
        opacity: 0.75,
        shape: cosmetic.kind === 'cosmic' ? 'star' : cosmetic.kind === 'royal' ? 'star' : 'soft',
      });
    }
    // ground dust ring
    this.ring(bx, 0.06, bz, cosmetic.color2, 0.8, 2.6, 0.4);
    // sparkles for fancy styles
    if (cosmetic.kind === 'neon' || cosmetic.kind === 'cosmic') {
      for (let i = 0; i < Math.round(8 * this.density); i++) {
        this.puff({
          x: bx,
          y: 0.4 + Math.random() * 0.6,
          z: bz,
          color: cosmetic.color2,
          size: 0.16 + Math.random() * 0.2,
          life: 0.7,
          vx: (Math.random() - 0.5) * 8,
          vy: 1 + Math.random() * 3,
          vz: (Math.random() - 0.5) * 8,
          grow: 0.6,
          gravity: -3,
          shape: 'star',
        });
      }
    }
  }

  trail(x: number, y: number, z: number, color: string, size = 0.35, shape: 'soft' | 'star' | 'square' = 'soft') {
    this.puff({
      x,
      y,
      z,
      color,
      size,
      life: 0.45 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 0.5 + Math.random() * 1.1,
      vz: (Math.random() - 0.5) * 1.6,
      grow: 1.4,
      gravity: 0.6,
      drag: 1.2,
      opacity: 0.8,
      shape,
    });
  }

  splash(x: number, z: number, color = '#bff4ff', power = 1) {
    const n = Math.round((12 * power + 6) * this.density);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2 + Math.random() * 6) * power;
      this.puff({
        x,
        y: 0.12,
        z,
        color,
        size: 0.22 + Math.random() * 0.35,
        life: 0.4 + Math.random() * 0.4,
        vx: Math.cos(a) * sp,
        vy: 2 + Math.random() * 4 * power,
        vz: Math.sin(a) * sp,
        grow: 1.1,
        gravity: -14,
        drag: 0.8,
        opacity: 0.9,
      });
    }
  }

  sparkle(x: number, y: number, z: number, color: string, n = 10) {
    const count = Math.max(3, Math.round(n * this.density));
    for (let i = 0; i < count; i++) {
      this.puff({
        x,
        y,
        z,
        color,
        size: 0.14 + Math.random() * 0.22,
        life: 0.6 + Math.random() * 0.5,
        vx: (Math.random() - 0.5) * 5,
        vy: 1.4 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 5,
        grow: 0.4,
        gravity: -5,
        drag: 0.7,
        shape: 'star',
      });
    }
  }

  ring(x: number, y: number, z: number, color: string, start = 1, end = 4, life = 0.45, opacity = 0.7) {
    const r = this.rings.find((r) => !r.mesh.visible);
    if (!r) return;
    r.mesh.visible = true;
    r.mesh.position.set(x, y, z);
    r.mesh.scale.setScalar(start);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
    r.life = 0;
    r.maxLife = life;
    r.startSize = start;
    r.endSize = end;
    r.baseOpacity = opacity;
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      const k = p.life / p.maxLife;
      if (k >= 1) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      p.vx -= p.vx * p.drag * dt;
      p.vz -= p.vz * p.drag * dt;
      p.vy -= p.vy * p.drag * dt;
      p.vy += p.gravity * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const scale = p.size * (1 + (p.grow - 1) * k);
      p.sprite.scale.setScalar(scale);
      const mat = p.sprite.material as THREE.SpriteMaterial;
      mat.opacity = p.baseOpacity * (1 - k) * (k < 0.15 ? k / 0.15 : 1);
      mat.rotation += p.spin * dt;
    }
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.life += dt;
      const k = r.life / r.maxLife;
      if (k >= 1) {
        r.mesh.visible = false;
        continue;
      }
      const s = r.startSize + (r.endSize - r.startSize) * Math.sqrt(k);
      r.mesh.scale.setScalar(s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.baseOpacity * (1 - k);
    }
  }

  dispose() {
    this.pool.forEach((p) => {
      (p.sprite.material as THREE.SpriteMaterial).dispose();
      this.scene.remove(p.sprite);
    });
    this.rings.forEach((r) => {
      (r.mesh.material as THREE.MeshBasicMaterial).dispose();
      this.scene.remove(r.mesh);
    });
    this.ringGeo.dispose();
    this.tex.dispose();
    this.starTex.dispose();
    this.squareTex.dispose();
    this.ringMats.forEach((m) => m.dispose());
  }
}
