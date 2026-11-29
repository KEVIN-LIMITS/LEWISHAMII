import * as THREE from 'three';
import type { MapDef } from '../../shared/types';

type Updatable = (dt: number, t: number) => void;

function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });
}

function box(w: number, h: number, d: number, color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#20182e';
      g.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class World {
  scene: THREE.Scene;
  group = new THREE.Group();
  map: MapDef;
  private quality: 'low' | 'medium' | 'high';
  gates: { group: THREE.Group; ringMat: THREE.MeshStandardMaterial }[] = [];
  private pads: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; base: number }[] = [];
  private updaters: Updatable[] = [];
  private tileMesh: THREE.InstancedMesh | null = null;
  private tileInfo: { y: number; vy: number; rot: number; state: 0 | 1 | 2 }[] = [];
  private tileTiles: boolean[] = [];
  private platform: THREE.Group | null = null;
  private platformBaseR = 1;
  private orbs: { mesh: THREE.Mesh; x: number; z: number; orbit: number; speed: number }[] = [];
  private crowd: THREE.InstancedMesh | null = null;
  private bubbles: { mesh: THREE.InstancedMesh; data: { x: number; y: number; z: number; sp: number; ph: number }[] } | null = null;
  private disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  constructor(scene: THREE.Scene, map: MapDef, quality: 'low' | 'medium' | 'high') {
    this.scene = scene;
    this.map = map;
    this.quality = quality;
    this.group.name = 'world';
    scene.add(this.group);
    this.build();
  }

  private keep<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private build() {
    const map = this.map;
    const theme = map.theme;
    this.scene.background = new THREE.Color(theme.sky);
    const low = this.quality === 'low';
    this.scene.fog = new THREE.Fog(theme.fog, low ? 70 : 100, low ? 200 : this.quality === 'high' ? 300 : 240);

    // sky dome
    const skyGeo = this.keep(new THREE.SphereGeometry(240, low ? 14 : 24, low ? 9 : 16));
    const skyMat = this.keep(
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color(theme.sky) },
          bottom: { value: new THREE.Color(theme.fog) },
        },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y / 260.0 * 0.6 + 0.45, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }',
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.name = 'sky';
    this.group.add(sky);

    if (map.mode === 'race') this.buildRace();
    else if (map.mode === 'football') this.buildFootball();
    else if (map.mode === 'sumo') this.buildSumo();
    else if (map.mode === 'crew') this.buildCrew();
    else this.buildSurvival();

    this.addAmbient();
    if (map.theme.decor === 'harbor') this.addHarbor();
    else if (map.theme.decor === 'palace') this.addPalace();
    else if (map.theme.decor === 'stadium') this.addStadiumBits();
    else if (map.theme.decor === 'void') this.addVoidDecor();
    else if (map.theme.decor === 'slide') this.addSlideDecor();
    else this.addSpaDecor();
  }

  // ---------------------------------------------------------------- common

  private groundPlate(color: string, size = 400, y = -0.35, opacity = 1) {
    const geo = this.keep(new THREE.CircleGeometry(size / 2, this.quality === 'low' ? 24 : 44));
    const m = this.keep(
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.05, transparent: opacity < 1, opacity }),
    );
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private addClouds(count: number, radius: number, y: number, color = '#ffffff', scale = 1) {
    const cloudMat = this.keep(
      new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, transparent: true, opacity: 0.92 }),
    );
    const puffGeo = this.keep(new THREE.SphereGeometry(6, 10, 8));
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const p = new THREE.Mesh(puffGeo, cloudMat);
        p.position.set((j - n / 2) * 4.4 + Math.random() * 2, Math.random() * 1.6, Math.random() * 2.4 - 1.2);
        p.scale.set(1 + Math.random() * 0.6, 0.75 + Math.random() * 0.4, 0.9 + Math.random() * 0.5);
        g.add(p);
      }
      const a = (i / count) * Math.PI * 2 + Math.random();
      const r = radius * (0.6 + Math.random() * 0.5);
      g.position.set(Math.cos(a) * r, y + Math.random() * 12, Math.sin(a) * r);
      g.scale.setScalar(scale);
      this.group.add(g);
      const drift = 0.15 + Math.random() * 0.25;
      this.updaters.push((_dt, t) => {
        g.position.x += Math.sin(t * 0.15 + i) * drift * 0.02;
      });
    }
  }

  private addBubbleField(count: number, radius: number, height: number, color: string) {
    const geo = this.keep(new THREE.SphereGeometry(0.32, 8, 6));
    const m = this.keep(new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.2 }));
    const inst = new THREE.InstancedMesh(geo, m, count);
    const data: { x: number; y: number; z: number; sp: number; ph: number }[] = [];
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = radius * (0.35 + Math.random() * 0.8);
      const d = { x: Math.cos(a) * r, y: Math.random() * height, z: Math.sin(a) * r, sp: 0.5 + Math.random(), ph: Math.random() * 10 };
      data.push(d);
      mtx.makeTranslation(d.x, d.y, d.z);
      mtx.scale(new THREE.Vector3(1 + Math.random() * 1.2, 1 + Math.random() * 1.2, 1 + Math.random() * 1.2));
      inst.setMatrixAt(i, mtx);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
    this.bubbles = { mesh: inst, data };
    const tmp = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    this.updaters.push((dt, t) => {
      for (let i = 0; i < data.length; i++) {
        const d = data[i];
        d.y += d.sp * dt * (1.4 + Math.sin(t + d.ph) * 0.3);
        if (d.y > height) d.y = 0;
        const wob = Math.sin(t * 1.4 + d.ph) * 0.6;
        pos.set(d.x + wob, d.y, d.z + Math.cos(t + d.ph) * 0.6);
        sc.setScalar(0.7 + Math.sin(t * 2 + d.ph) * 0.25);
        tmp.compose(pos, q, sc);
        inst.setMatrixAt(i, tmp);
      }
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  private addAmbient() {
    const q = this.quality;
    this.addClouds(q === 'low' ? 4 : q === 'medium' ? 6 : 8, 110, 26, this.map.theme.accent2, 1.1);
    this.addBubbleField(q === 'low' ? 14 : q === 'medium' ? 22 : 30, 46, 16, this.map.theme.accent2);
  }

  // ---------------------------------------------------------------- race

  private buildRace() {
    const map = this.map;
    const theme = map.theme;
    const track = map.track!;
    this.groundPlate(theme.ground);

    // water/ground texture rings
    const ringGeo = this.keep(new THREE.RingGeometry(44, 47, this.quality === 'low' ? 24 : 48));
    const ringMat = this.keep(new THREE.MeshBasicMaterial({ color: theme.ground2, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.rotation.x = -Math.PI / 2;
    r.position.y = -0.2;
    this.group.add(r);

    // track ribbon
    const pts = track.center;
    const w = track.width / 2;
    const verts: number[] = [];
    const idx: number[] = [];
    const nrm: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const next = pts[(i + 1) % pts.length];
      let dx = next[0] - prev[0];
      let dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const nx = -dz;
      const nz = dx;
      verts.push(p[0] + nx * w, 0.03, p[1] + nz * w);
      verts.push(p[0] - nx * w, 0.03, p[1] - nz * w);
      nrm.push(0, 1, 0, 0, 1, 0);
    }
    for (let i = 0; i < pts.length; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = ((i + 1) % pts.length) * 2;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = this.keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setIndex(idx);
    const trackMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.track, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }),
    );
    const ribbon = new THREE.Mesh(geo, trackMat);
    ribbon.receiveShadow = true;
    this.group.add(ribbon);

    // kerbs as instanced dashes
    const dashGeo = this.keep(new THREE.BoxGeometry(0.55, 0.06, 1.5));
    const dashMat = this.keep(new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    const kerbPieces: { x: number; z: number; a: number; c: boolean }[] = [];
    let acc = 0;
    let flip = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.floor(segLen / 1.8));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const nx = -Math.sin(ang);
        const nz = Math.cos(ang);
        for (const side of [-1, 1]) {
          kerbPieces.push({
            x: x + nx * (w + 0.32) * side,
            z: z + nz * (w + 0.32) * side,
            a: ang,
            c: flip++ % 2 === 0,
          });
        }
        acc += 1.8;
      }
    }
    const kerb = new THREE.InstancedMesh(dashGeo, dashMat, kerbPieces.length);
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const scale = new THREE.Vector3(1, 1, 1);
    const colorA = new THREE.Color(theme.trackEdge);
    const colorB = new THREE.Color('#ffffff');
    kerbPieces.forEach((k, i) => {
      e.set(0, -k.a, 0);
      q.setFromEuler(e);
      mtx.compose(new THREE.Vector3(k.x, 0.07, k.z), q, scale);
      kerb.setMatrixAt(i, mtx);
      kerb.setColorAt(i, k.c ? colorA : colorB);
    });
    kerb.instanceMatrix.needsUpdate = true;
    if (kerb.instanceColor) kerb.instanceColor.needsUpdate = true;
    this.group.add(kerb);

    // dashed centre line for readability
    const dashMat2 = this.keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28 }));
    const dashGeo2 = this.keep(new THREE.BoxGeometry(0.2, 0.02, 1.5));
    const dashes: { x: number; z: number; a: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.floor(segLen / 5));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        dashes.push({
          x: a[0] + (b[0] - a[0]) * t,
          z: a[1] + (b[1] - a[1]) * t,
          a: Math.atan2(b[1] - a[1], b[0] - a[0]),
        });
      }
    }
    const dashInst = new THREE.InstancedMesh(dashGeo2, dashMat2, dashes.length);
    const dm = new THREE.Matrix4();
    const dq = new THREE.Quaternion();
    const de = new THREE.Euler();
    const ds = new THREE.Vector3(1, 1, 1);
    dashes.forEach((d, i) => {
      de.set(0, -d.a, 0);
      dq.setFromEuler(de);
      dm.compose(new THREE.Vector3(d.x, 0.055, d.z), dq, ds);
      dashInst.setMatrixAt(i, dm);
    });
    dashInst.instanceMatrix.needsUpdate = true;
    this.group.add(dashInst);

    // start line
    const lineTex = this.keep(checkerTexture());
    const lineMat = this.keep(new THREE.MeshStandardMaterial({ map: lineTex, roughness: 0.5, side: THREE.DoubleSide }));
    const lineGeo = this.keep(new THREE.PlaneGeometry(track.width, 2.4));
    const line = new THREE.Mesh(lineGeo, lineMat);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = -track.startLine.f;
    line.position.set(track.startLine.x, 0.06, track.startLine.z);
    this.group.add(line);

    // gates
    const gateDir = (i: number) => {
      const n = track.checkpoints.length;
      const a = track.checkpoints[(i - 1 + n) % n];
      const b = track.checkpoints[(i + 1) % n];
      return Math.atan2(b.z - a.z, b.x - a.x);
    };
    const half = track.width * 0.62;
    track.checkpoints.forEach((cp, i) => {
      const g = new THREE.Group();
      const postMat = this.keep(new THREE.MeshStandardMaterial({ color: '#fdfbff', roughness: 0.3, metalness: 0.25 }));
      const accent = this.keep(
        new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.35, roughness: 0.4 }),
      );
      const postGeo = this.keep(new THREE.CylinderGeometry(0.18, 0.22, 6.3, 8));
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(0, 3.15, side * half);
        post.castShadow = true;
        g.add(post);
      }
      const bannerGeo = this.keep(new THREE.BoxGeometry(0.34, 0.55, half * 2 + 0.4));
      const banner = new THREE.Mesh(bannerGeo, accent);
      banner.position.y = 6.9;
      g.add(banner);
      const ringMat = this.keep(
        new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.6, transparent: true, opacity: 0.5 }),
      );
      const ring = new THREE.Mesh(this.keep(new THREE.RingGeometry(half * 0.84, half * 0.94, 30)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.075;
      g.add(ring);
      g.position.set(cp.x, 0, cp.z);
      g.rotation.y = -gateDir(i);
      this.group.add(g);
      this.gates.push({ group: g, ringMat: ringMat as THREE.MeshStandardMaterial });
    });

    // boost pads
    for (const pad of map.boostPads ?? []) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        this.keep(new THREE.CylinderGeometry(pad.r, pad.r, 0.16, 20)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.5, roughness: 0.4 })),
      );
      base.position.y = 0.1;
      base.receiveShadow = true;
      g.add(base);
      for (let i = 0; i < 3; i++) {
        const chev = new THREE.Mesh(
          this.keep(new THREE.ConeGeometry(0.62, 1.1, 3)),
          this.keep(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.3 })),
        );
        chev.rotation.x = -Math.PI / 2;
        chev.rotation.z = -Math.PI / 2;
        chev.position.set(-0.5 + i * 0.6, 0.2, 0);
        chev.scale.set(1, 1, 0.18);
        g.add(chev);
      }
      g.position.set(pad.x, 0, pad.z);
      g.rotation.y = -pad.f;
      this.group.add(g);
      this.pads.push({ mesh: base, mat: base.material as THREE.MeshStandardMaterial, base: 0.5 });
    }

    // ramps
    for (const ramp of map.ramps ?? []) {
      const g = new THREE.Group();
      const deck = box(3.6, 0.5, ramp.r * 2.2, theme.track);
      deck.rotation.z = -0.22;
      deck.position.y = 0.5;
      g.add(deck);
      const stripe = box(3.4, 0.08, 0.5, theme.accent, { emissive: theme.accent, emissiveIntensity: 0.4 });
      stripe.rotation.z = -0.22;
      stripe.position.set(0, 0.78, ramp.r * 0.55);
      g.add(stripe);
      g.position.set(ramp.x, 0, ramp.z);
      g.rotation.y = -ramp.f;
      this.group.add(g);
    }

    // floating deco buoys
    const buoyMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, roughness: 0.4 }));
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = 46 + Math.random() * 24;
      const b = new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.9, 10, 8)), buoyMat);
      b.position.set(Math.cos(a) * rad, 0.4, Math.sin(a) * rad);
      b.castShadow = true;
      this.group.add(b);
    }
  }

  // ---------------------------------------------------------------- crew slide

  private buildCrew() {
    const map = this.map;
    const theme = map.theme;
    const track = map.track!;
    const low = this.quality === 'low';
    this.scene.fog = new THREE.Fog(theme.fog, low ? 90 : 130, low ? 260 : 340);
    this.groundPlate(theme.ground, 900, -1.4);

    const pts = track.center;
    const w = track.width / 2;

    // A strip following the centreline. Used for water and for the slide shell.
    const ribbon = (halfW: number, y: number) => {
      const verts: number[] = [];
      const idx: number[] = [];
      const nrm: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[(i - 1 + pts.length) % pts.length];
        const next = pts[(i + 1) % pts.length];
        let dx = next[0] - prev[0];
        let dz = next[1] - prev[1];
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const nx = -dz;
        const nz = dx;
        verts.push(p[0] + nx * halfW, y, p[1] + nz * halfW);
        verts.push(p[0] - nx * halfW, y, p[1] - nz * halfW);
        nrm.push(0, 1, 0, 0, 1, 0);
      }
      for (let i = 0; i < pts.length; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = ((i + 1) % pts.length) * 2;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const geo = this.keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setIndex(idx);
      return geo;
    };

    // channel shell under the water
    const shellMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.ground2, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
    );
    const shell = new THREE.Mesh(ribbon(w * 1.02, -0.75), shellMat);
    shell.receiveShadow = true;
    this.group.add(shell);

    // water
    const waterMat = this.keep(
      new THREE.MeshStandardMaterial({
        color: theme.track,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.94,
        emissive: theme.track,
        emissiveIntensity: 0.09,
        side: THREE.DoubleSide,
      }),
    );
    const water = new THREE.Mesh(ribbon(w, 0.03), waterMat);
    water.receiveShadow = true;
    this.group.add(water);

    // flow dashes down the middle, so speed reads at a glance
    const dashGeo = this.keep(new THREE.BoxGeometry(0.22, 0.02, 2.0));
    const dashMat = this.keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3 }));
    const dashes: { x: number; z: number; a: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.floor(segLen / 5));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        dashes.push({
          x: a[0] + (b[0] - a[0]) * t,
          z: a[1] + (b[1] - a[1]) * t,
          a: Math.atan2(b[1] - a[1], b[0] - a[0]),
        });
      }
    }
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashes.length);
    const dm = new THREE.Matrix4();
    const dq = new THREE.Quaternion();
    const de = new THREE.Euler();
    const ds = new THREE.Vector3(1, 1, 1);
    dashes.forEach((d, i) => {
      de.set(0, -d.a, 0);
      dq.setFromEuler(de);
      dm.compose(new THREE.Vector3(d.x, 0.06, d.z), dq, ds);
      dashInst.setMatrixAt(i, dm);
    });
    dashInst.instanceMatrix.needsUpdate = true;
    this.group.add(dashInst);

    // trough walls: continuous vertical ribbons so the flume reads as one slide
    const wallMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.trackEdge, roughness: 0.32, metalness: 0.18, side: THREE.DoubleSide }),
    );
    const railMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.2, roughness: 0.4 }),
    );
    for (const side of [-1, 1]) {
      const verts: number[] = [];
      const idx: number[] = [];
      const nrm: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[(i - 1 + pts.length) % pts.length];
        const next = pts[(i + 1) % pts.length];
        let dx = next[0] - prev[0];
        let dz = next[1] - prev[1];
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const nx = -dz * side;
        const nz = dx * side;
        const px = p[0] + nx * w;
        const pz = p[1] + nz * w;
        verts.push(px, -0.55, pz);
        verts.push(px, 1.15, pz);
        nrm.push(-dz, 0, dx, -dz, 0, dx);
      }
      for (let i = 0; i < pts.length; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = ((i + 1) % pts.length) * 2;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const geo = this.keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setIndex(idx);
      const wall = new THREE.Mesh(geo, wallMat);
      wall.receiveShadow = true;
      this.group.add(wall);

      // fat rail cap on top of the wall
      const railVerts: number[] = [];
      const railIdx: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[(i - 1 + pts.length) % pts.length];
        const next = pts[(i + 1) % pts.length];
        let dx = next[0] - prev[0];
        let dz = next[1] - prev[1];
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const nx = -dz * side;
        const nz = dx * side;
        railVerts.push(p[0] + nx * w, 1.18, p[1] + nz * w);
        railVerts.push(p[0] + nx * (w + 0.42), 1.08, p[1] + nz * (w + 0.42));
      }
      for (let i = 0; i < pts.length; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = ((i + 1) % pts.length) * 2;
        const d = c + 1;
        railIdx.push(a, c, b, b, c, d);
      }
      const railGeo = this.keep(new THREE.BufferGeometry());
      railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railVerts, 3));
      railGeo.setIndex(railIdx);
      railGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(railGeo, railMat));
    }

    // support towers under the flume
    const legMat = this.keep(new THREE.MeshStandardMaterial({ color: '#bfe7f4', roughness: 0.6 }));
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      const leg = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(1.1, 1.9, 20, 8)), legMat);
      leg.position.set(p[0], -10.4, p[1]);
      this.group.add(leg);
    }

    // start line
    const lineTex = this.keep(checkerTexture());
    const lineMat = this.keep(new THREE.MeshStandardMaterial({ map: lineTex, roughness: 0.5, side: THREE.DoubleSide }));
    const line = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(track.width, 2.6)), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = -track.startLine.f;
    line.position.set(track.startLine.x, 0.07, track.startLine.z);
    this.group.add(line);

    // gates
    const gateDir = (i: number) => {
      const n = track.checkpoints.length;
      const a = track.checkpoints[(i - 1 + n) % n];
      const b = track.checkpoints[(i + 1) % n];
      return Math.atan2(b.z - a.z, b.x - a.x);
    };
    const half = track.width * 0.62;
    const postGeo = this.keep(new THREE.CylinderGeometry(0.16, 0.2, 5.6, 8));
    const postMat = this.keep(new THREE.MeshStandardMaterial({ color: '#fdfbff', roughness: 0.3, metalness: 0.25 }));
    track.checkpoints.forEach((cp, i) => {
      const g = new THREE.Group();
      const accent = this.keep(
        new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.35, roughness: 0.4 }),
      );
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(0, 2.8, side * half);
        g.add(post);
      }
      const banner = new THREE.Mesh(this.keep(new THREE.BoxGeometry(0.3, 0.5, half * 2 + 0.4)), accent);
      banner.position.y = 6.0;
      g.add(banner);
      const ringMat = this.keep(
        new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.6, transparent: true, opacity: 0.5 }),
      );
      const ring = new THREE.Mesh(this.keep(new THREE.RingGeometry(half * 0.84, half * 0.94, 28)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);
      g.position.set(cp.x, 0, cp.z);
      g.rotation.y = -gateDir(i);
      this.group.add(g);
      this.gates.push({ group: g, ringMat: ringMat as THREE.MeshStandardMaterial });
    });

    // spikes: every hazard shares one instanced cone mesh
    const hazards = map.hazards ?? [];
    const spikeSpots: { x: number; z: number; r: number }[] = [];
    for (const h of hazards) {
      if (h.kind !== 'spike' && h.kind !== 'spikewall') continue;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        spikeSpots.push({ x: h.x + Math.cos(a) * h.r * 0.45, z: h.z + Math.sin(a) * h.r * 0.45, r: h.r });
      }
    }
    if (spikeSpots.length) {
      const spikeGeo = this.keep(new THREE.ConeGeometry(0.34, 1.25, 5));
      const spikeMat = this.keep(new THREE.MeshStandardMaterial({ color: '#e8f4ff', metalness: 0.6, roughness: 0.25 }));
      const inst = new THREE.InstancedMesh(spikeGeo, spikeMat, spikeSpots.length);
      const m4 = new THREE.Matrix4();
      spikeSpots.forEach((s, i) => {
        m4.makeTranslation(s.x, 0.5, s.z);
        inst.setMatrixAt(i, m4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      this.group.add(inst);
      // dark base pad under each spike cluster
      const baseGeo = this.keep(new THREE.CylinderGeometry(1, 1, 0.18, 12));
      const baseMat = this.keep(new THREE.MeshStandardMaterial({ color: '#ff5470', emissive: '#ff5470', emissiveIntensity: 0.25, roughness: 0.5 }));
      const pads = hazards.filter((h) => h.kind === 'spike' || h.kind === 'spikewall');
      const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, pads.length);
      pads.forEach((h, i) => {
        m4.makeScale(h.r, 1, h.r);
        m4.setPosition(h.x, 0.06, h.z);
        baseInst.setMatrixAt(i, m4);
      });
      baseInst.instanceMatrix.needsUpdate = true;
      this.group.add(baseInst);
    }

    // rolling logs
    const logMat = this.keep(new THREE.MeshStandardMaterial({ color: '#b07a45', roughness: 0.85 }));
    for (const h of hazards) {
      if (h.kind !== 'log') continue;
      const log = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(h.r * 0.48, h.r * 0.48, track.width * 0.78, 12)), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = -(h.a ?? 0);
      log.position.set(h.x, h.r * 0.48, h.z);
      log.castShadow = true;
      this.group.add(log);
      const speed = h.speed ?? 1;
      const orbit = h.orbit ?? 0;
      const axis = h.a ?? 0;
      this.updaters.push((_dt, t) => {
        const s = Math.sin(t * speed) * orbit;
        log.position.x = h.x - Math.sin(axis) * s;
        log.position.z = h.z + Math.cos(axis) * s;
        log.rotation.x = s * 0.8;
      });
    }
  }

  // ---------------------------------------------------------------- football

  private buildFootball() {
    const map = this.map;
    const theme = map.theme;
    const a = map.arena as { w: number; h: number };
    this.groundPlate(theme.ground);

    const pitch = new THREE.Mesh(
      this.keep(new THREE.PlaneGeometry(a.w + 8, a.h + 8)),
      this.keep(new THREE.MeshStandardMaterial({ color: theme.track, roughness: 0.85 })),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.01;
    pitch.receiveShadow = true;
    this.group.add(pitch);

    // mowing stripes
    for (let i = 0; i < 8; i++) {
      const stripe = new THREE.Mesh(
        this.keep(new THREE.PlaneGeometry((a.w + 8) / 8 - 0.3, a.h + 7)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.ground2, transparent: true, opacity: 0.35 })),
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(-(a.w + 8) / 2 + (i + 0.5) * ((a.w + 8) / 8), 0.02, 0);
      this.group.add(stripe);
    }

    // low rink boards so the play area reads clearly
    const boardMat = this.keep(new THREE.MeshStandardMaterial({ color: '#fdfbff', roughness: 0.55, metalness: 0.1 }));
    const trimMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.25, roughness: 0.5 }),
    );
    const addBoard = (bx: number, bz: number, bw: number, bd: number) => {
      const b = new THREE.Mesh(this.keep(new THREE.BoxGeometry(bw, 1.05, bd)), boardMat);
      b.position.set(bx, 0.5, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      this.group.add(b);
      const stripe = new THREE.Mesh(this.keep(new THREE.BoxGeometry(bw + 0.02, 0.16, bd + 0.02)), trimMat);
      stripe.position.set(bx, 0.86, bz);
      this.group.add(stripe);
    };
    const bw2 = a.w / 2 + 0.5;
    const bh2 = a.h / 2 + 0.5;
    addBoard(-bw2, 0, 0.9, a.h + 1.8);
    addBoard(bw2, 0, 0.9, a.h + 1.8);
    addBoard(0, -bh2, a.w + 1.8, 0.9);
    addBoard(0, bh2, a.w + 1.8, 0.9);

    // markings
    const lineMat = this.keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
    const mkLine = (w: number, d: number, x: number, z: number) => {
      const l = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, d)), lineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(x, 0.04, z);
      this.group.add(l);
    };
    mkLine(a.w, 0.16, 0, -a.h / 2);
    mkLine(a.w, 0.16, 0, a.h / 2);
    mkLine(0.16, a.h, -a.w / 2, 0);
    mkLine(0.16, a.h, a.w / 2, 0);
    mkLine(0.16, a.h, 0, 0);
    const circle = new THREE.Mesh(this.keep(new THREE.RingGeometry(5.4, 5.6, 40)), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.04;
    this.group.add(circle);
    const spot = new THREE.Mesh(this.keep(new THREE.CircleGeometry(0.4, 12)), lineMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.y = 0.04;
    this.group.add(spot);
    for (const side of [-1, 1]) {
      mkLine(9, 0.16, side * (a.w / 2 - 7), -a.h / 2 + 0.02);
      mkLine(9, 0.16, side * (a.w / 2 - 7), a.h / 2 - 0.02);
      void side;
    }
    for (const side of [-1, 1]) {
      mkLine(0.16, 10, side * (a.w / 2 - 5.5), -a.h / 2 + 5);
      mkLine(0.16, 10, side * (a.w / 2 - 5.5), a.h / 2 - 5);
    }

    // goals
    for (const goal of map.goals ?? []) {
      const g = new THREE.Group();
      const postMat = this.keep(new THREE.MeshStandardMaterial({ color: '#fdfbff', roughness: 0.3, metalness: 0.3 }));
      const postGeo = this.keep(new THREE.CylinderGeometry(0.2, 0.2, 3.4, 8));
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(0, 1.7, (side * goal.width) / 2);
        post.castShadow = true;
        g.add(post);
      }
      const bar = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.2, 0.2, goal.width, 8)), postMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(0, 3.4, 0);
      g.add(bar);
      // net
      const netMat = this.keep(new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 }));
      const netPts: number[] = [];
      const depth = goal.depth * (goal.x < 0 ? -1 : 1);
      for (let i = 0; i <= 6; i++) {
        const z = -goal.width / 2 + (i / 6) * goal.width;
        netPts.push(0, 0, z, depth * 1.2, 0, z);
        netPts.push(0, 3.4, z, depth * 1.2, 3.4, z);
        netPts.push(depth * 1.2, 0, z, depth * 1.2, 3.4, z);
      }
      for (let i = 0; i <= 4; i++) {
        const y = (i / 4) * 3.4;
        netPts.push(0, y, -goal.width / 2, depth * 1.2, y, -goal.width / 2);
        netPts.push(0, y, goal.width / 2, depth * 1.2, y, goal.width / 2);
        netPts.push(depth * 1.2, y, -goal.width / 2, depth * 1.2, y, goal.width / 2);
      }
      const netGeo = this.keep(new THREE.BufferGeometry());
      netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netPts, 3));
      g.add(new THREE.LineSegments(netGeo, netMat));
      // back board
      const board = box(0.3, 3.4, goal.width + 1.2, goal.team === 0 ? theme.accent : theme.accent2, {
        emissive: goal.team === 0 ? theme.accent : theme.accent2,
        emissiveIntensity: 0.25,
      });
      board.position.set(depth * 1.4, 1.7, 0);
      g.add(board);
      g.position.set(goal.x, 0, goal.z);
      this.group.add(g);
    }

    // boost pads
    for (const pad of map.boostPads ?? []) {
      const disc = new THREE.Mesh(
        this.keep(new THREE.CylinderGeometry(pad.r, pad.r, 0.14, 18)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, emissive: theme.accent2, emissiveIntensity: 0.45 })),
      );
      disc.position.set(pad.x, 0.08, pad.z);
      this.group.add(disc);
      this.pads.push({ mesh: disc, mat: disc.material as THREE.MeshStandardMaterial, base: 0.45 });
    }

    // hazards
    for (const h of map.hazards ?? []) {
      const orb = new THREE.Mesh(
        this.keep(new THREE.SphereGeometry(h.r, 14, 12)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, emissive: theme.accent2, emissiveIntensity: 0.25, roughness: 0.4 })),
      );
      orb.position.set(h.x, 0.85, h.z);
      orb.castShadow = true;
      this.group.add(orb);
    }

    // stands
    const standMat = this.keep(new THREE.MeshStandardMaterial({ color: '#e9e5f7', roughness: 0.7 }));
    const roofMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, roughness: 0.6 }));
    const sides = [
      { x: 0, z: -a.h / 2 - 10, w: a.w + 24, d: 18, rot: 0 },
      { x: 0, z: a.h / 2 + 10, w: a.w + 24, d: 18, rot: 0 },
      { x: -a.w / 2 - 10, z: 0, w: 18, d: a.h + 10, rot: 0 },
      { x: a.w / 2 + 10, z: 0, w: 18, d: a.h + 10, rot: 0 },
    ];
    for (const s of sides) {
      const tier = box(s.w, 3, s.d, '#d8d3ea', { roughness: 0.8 });
      tier.position.set(s.x * 1, 1.1, s.z);
      this.group.add(tier);
      const tier2 = box(s.w, 2.4, s.d * 0.7, '#c7c0e0');
      tier2.position.set(s.x, 3.2, s.z);
      this.group.add(tier2);
      const roof = box(s.w + 2, 0.6, s.d + 2, theme.accent, { emissive: theme.accent, emissiveIntensity: 0.12 });
      roof.position.set(s.x, 8.2, s.z);
      this.group.add(roof);
      void standMat;
      void roofMat;
    }
    // crowd
    const crowdGeo = this.keep(new THREE.SphereGeometry(0.42, 6, 5));
    const crowdMat = this.keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    const total = this.quality === 'low' ? 160 : 420;
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, total);
    const cols = ['#ff6b9d', '#38e8c8', '#ffd45c', '#7c9dff', '#ff8a3d', '#b78bff', '#5ce1a5'];
    let ci = 0;
    const m4 = new THREE.Matrix4();
    for (const s of sides) {
      const along = Math.abs(s.w) > Math.abs(s.d) ? 'x' : 'z';
      const len = along === 'x' ? s.w : s.d;
      const count = Math.floor(total / 4);
      for (let i = 0; i < count; i++) {
        const t = (i / count - 0.5) * len * 0.92;
        const row = i % 3;
        const px = along === 'x' ? s.x + t : s.x + (s.x < 0 ? row * 1.4 : -row * 1.4);
        const pz = along === 'x' ? s.z + (s.z < 0 ? row * 1.4 : -row * 1.4) : s.z + t;
        m4.makeTranslation(px, 2.7 + row * 0.85, pz);
        crowd.setMatrixAt(ci, m4);
        crowd.setColorAt(ci, new THREE.Color(cols[ci % cols.length]));
        ci++;
        if (ci >= total) break;
      }
      if (ci >= total) break;
    }
    crowd.count = ci;
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    this.group.add(crowd);
    this.crowd = crowd;

    // floodlights
    for (const [fx, fz] of [
      [-a.w / 2 - 12, -a.h / 2 - 12],
      [a.w / 2 + 12, -a.h / 2 - 12],
      [-a.w / 2 - 12, a.h / 2 + 12],
      [a.w / 2 + 12, a.h / 2 + 12],
    ]) {
      const pole = box(0.6, 22, 0.6, '#5d5470', { metalness: 0.4, roughness: 0.5 });
      pole.position.set(fx, 11, fz);
      this.group.add(pole);
      const lamp = box(4.4, 2.4, 0.3, '#fff6cf', { emissive: '#fff2b0', emissiveIntensity: 0.9 });
      lamp.position.set(fx, 22, fz);
      lamp.lookAt(0, 0, 0);
      this.group.add(lamp);
    }
  }

  // ---------------------------------------------------------------- sumo

  private buildSumo() {
    const map = this.map;
    const theme = map.theme;
    const baseR = map.arena.type === 'circle' ? map.arena.r : 20;
    this.platformBaseR = baseR;

    const platform = new THREE.Group();
    const topMat = this.keep(
      new THREE.MeshStandardMaterial({
        color: theme.track,
        roughness: 0.5,
        metalness: 0.15,
        emissive: theme.track,
        emissiveIntensity: 0.05,
      }),
    );
    const top = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(baseR, baseR * 0.96, 1.6, 56)), topMat);
    top.position.y = -0.8;
    top.receiveShadow = true;
    top.castShadow = true;
    platform.add(top);

    const rim = new THREE.Mesh(
      this.keep(new THREE.TorusGeometry(baseR * 0.99, 0.28, 8, 64)),
      this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4 })),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02;
    platform.add(rim);

    // rings on the floor
    for (let i = 1; i <= 3; i++) {
      const rg = new THREE.Mesh(
        this.keep(new THREE.RingGeometry(baseR * (0.2 * i), baseR * (0.2 * i) + 0.18, 56)),
        this.keep(new THREE.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide })),
      );
      rg.rotation.x = -Math.PI / 2;
      rg.position.y = 0.03;
      platform.add(rg);
    }

    const underside = new THREE.Mesh(
      this.keep(new THREE.ConeGeometry(baseR * 0.94, 9, 40, 1, true)),
      this.keep(new THREE.MeshStandardMaterial({ color: theme.ground2, roughness: 0.8, side: THREE.DoubleSide })),
    );
    underside.rotation.x = Math.PI;
    underside.position.y = -6.4;
    platform.add(underside);

    // rim lights make the shrinking edge readable
    const bulbMat = this.keep(
      new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffe680', emissiveIntensity: 1.3, roughness: 0.3 }),
    );
    const bulbGeo = this.keep(new THREE.SphereGeometry(0.24, 8, 6));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(Math.cos(a) * baseR * 0.975, 0.2, Math.sin(a) * baseR * 0.975);
      platform.add(bulb);
    }

    // pillars / hazard bases
    for (const h of map.hazards ?? []) {
      if (h.kind === 'spinner') {
        const orb = new THREE.Mesh(
          this.keep(new THREE.SphereGeometry(h.r, 16, 12)),
          this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.3 })),
        );
        orb.position.y = 0.9;
        this.group.add(orb);
        this.orbs.push({ mesh: orb, x: h.x, z: h.z, orbit: h.orbit ?? 0, speed: h.speed ?? 0 });
        // tether ring around platform centre
        const orbitRing = new THREE.Mesh(
          this.keep(new THREE.RingGeometry((h.orbit ?? 10) - 0.1, (h.orbit ?? 10) + 0.1, 64)),
          this.keep(new THREE.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.15, side: THREE.DoubleSide })),
        );
        orbitRing.rotation.x = -Math.PI / 2;
        orbitRing.position.y = 0.04;
        platform.add(orbitRing);
      } else {
        const pillar = new THREE.Mesh(
          this.keep(new THREE.CylinderGeometry(h.r, h.r * 1.1, 2.4, 14)),
          this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, roughness: 0.5, metalness: 0.2 })),
        );
        pillar.position.set(h.x, -0.2, h.z);
        pillar.castShadow = true;
        platform.add(pillar);
      }
    }

    this.group.add(platform);
    this.platform = platform;

    this.addClouds(12, 72, -26, '#ffffff', 1.7);
    // floating rocks
    const rockMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.ground2, roughness: 0.95 }));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rad = 36 + Math.random() * 30;
      const rock = new THREE.Mesh(this.keep(new THREE.DodecahedronGeometry(1.4 + Math.random() * 2.4, 0)), rockMat);
      rock.position.set(Math.cos(a) * rad, -6 - Math.random() * 14, Math.sin(a) * rad);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      this.group.add(rock);
      const ph = Math.random() * 8;
      this.updaters.push((_dt, t) => {
        rock.position.y += Math.sin(t * 0.6 + ph) * 0.004;
        rock.rotation.y += 0.001;
      });
    }
  }

  // ---------------------------------------------------------------- survival

  private buildSurvival() {
    const map = this.map;
    const theme = map.theme;
    const grid = map.survivalGrid!;
    this.groundPlate(theme.ground, 500, -8, 0.35);

    // water pool below
    const water = this.groundPlate(theme.accent2, 120, -1.6, 0.4);

    const tileW = grid.size * 0.94;
    const tileGeo = this.keep(new THREE.BoxGeometry(tileW, 0.7, tileW));
    const tileMat = this.keep(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }));
    const inst = new THREE.InstancedMesh(tileGeo, tileMat, grid.cols * grid.rows);
    inst.receiveShadow = true;
    inst.castShadow = true;
    const colors = [new THREE.Color(theme.track), new THREE.Color(theme.ground2), new THREE.Color(theme.trackEdge)];
    const m4 = new THREE.Matrix4();
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const i = r * grid.cols + c;
        const x = (c - (grid.cols - 1) / 2) * grid.size;
        const z = (r - (grid.rows - 1) / 2) * grid.size;
        m4.makeTranslation(x, -0.15, z);
        inst.setMatrixAt(i, m4);
        inst.setColorAt(i, colors[i % colors.length]);
        this.tileInfo.push({ y: -0.15, vy: 0, rot: 0, state: 0 });
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.group.add(inst);
    this.tileMesh = inst;
    this.tileTiles = new Array(grid.cols * grid.rows).fill(true);

    // edge frame
    const frameSize = grid.size * grid.cols + 2;
    for (const [x, z, w, d] of [
      [0, -frameSize / 2, frameSize, 1.2],
      [0, frameSize / 2, frameSize, 1.2],
      [-frameSize / 2, 0, 1.2, frameSize],
      [frameSize / 2, 0, 1.2, frameSize],
    ]) {
      const rail = box(w, 1.1, d, theme.trackEdge, { metalness: 0.3, roughness: 0.5 });
      rail.position.set(x, 0.25, z);
      this.group.add(rail);
    }

    // steam vents
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const vent = new THREE.Mesh(
        this.keep(new THREE.CylinderGeometry(0.8, 1.0, 1.2, 12)),
        this.keep(new THREE.MeshStandardMaterial({ color: '#e8fbf8', roughness: 0.4, metalness: 0.4 })),
      );
      vent.position.set(Math.cos(a) * 31, -0.2, Math.sin(a) * 31);
      this.group.add(vent);
      const ph = i * 1.7;
      this.updaters.push((_dt, t) => {
        vent.rotation.y = t * 0.3 + ph;
      });
    }

    // hazard spinners (visual)
    for (const h of map.hazards ?? []) {
      const orb = new THREE.Mesh(
        this.keep(new THREE.SphereGeometry(h.r, 14, 12)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.4, roughness: 0.35 })),
      );
      orb.position.y = 0.9;
      this.group.add(orb);
      this.orbs.push({ mesh: orb, x: h.x, z: h.z, orbit: h.orbit ?? 0, speed: h.speed ?? 0 });
    }
    void water;
  }

  // ---------------------------------------------------------------- decor

  private addHarbor() {
    const theme = this.map.theme;
    const hutMat = this.keep(new THREE.MeshStandardMaterial({ color: '#ffd7a8', roughness: 0.8 }));
    const roofMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, roughness: 0.6 }));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const rad = 88 + Math.random() * 18;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const hut = box(7, 5, 7, '#ffd7a8', { roughness: 0.8 });
      hut.position.set(x, 1.6, z);
      this.group.add(hut);
      const roof = new THREE.Mesh(this.keep(new THREE.ConeGeometry(6.2, 4, 4)), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(x, 6, z);
      this.group.add(roof);
    }
    // lighthouse
    const lighthouse = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(2.6, 4, 22, 14)), this.keep(new THREE.MeshStandardMaterial({ color: '#f6f4ee', roughness: 0.5 })));
    lighthouse.position.set(-96, 9, -52);
    this.group.add(lighthouse);
    const stripe1 = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(2.8, 3.1, 3.4, 14)), this.keep(new THREE.MeshStandardMaterial({ color: '#ff6b6b', roughness: 0.5 })));
    stripe1.position.set(-96, 12, -52);
    this.group.add(stripe1);
    const lamp = new THREE.Mesh(this.keep(new THREE.SphereGeometry(1.5, 12, 10)), this.keep(new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffe680', emissiveIntensity: 1.1 })));
    lamp.position.set(-96, 21, -52);
    this.group.add(lamp);
    void hutMat;
  }

  private addPalace() {
    const theme = this.map.theme;
    const pillarMat = this.keep(new THREE.MeshStandardMaterial({ color: '#fff4fb', roughness: 0.4, metalness: 0.1 }));
    const candyMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, roughness: 0.3, metalness: 0.2 }));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = 64 + Math.random() * 26;
      const h = 8 + Math.random() * 16;
      const p = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(1.4, 1.8, h, 10)), pillarMat);
      p.position.set(Math.cos(a) * rad, h / 2 - 1, Math.sin(a) * rad);
      this.group.add(p);
      const cap = new THREE.Mesh(this.keep(new THREE.SphereGeometry(2.4, 12, 10)), candyMat);
      cap.position.copy(p.position);
      cap.position.y += h / 2;
      this.group.add(cap);
      const ph = Math.random() * 5;
      this.updaters.push((_dt, t) => {
        cap.position.y = p.position.y + h / 2 + Math.sin(t * 0.8 + ph) * 0.6;
        cap.rotation.y += 0.004;
      });
    }
    // banners
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = box(0.4, 5, 3.4, theme.accent2, { emissive: theme.accent2, emissiveIntensity: 0.2 });
      b.position.set(Math.cos(a) * 40, 7, Math.sin(a) * 40);
      b.rotation.y = -a;
      this.group.add(b);
    }
  }

  private addStadiumBits() {
    const theme = this.map.theme;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.8;
      const balloon = new THREE.Mesh(
        this.keep(new THREE.SphereGeometry(4, 14, 12)),
        this.keep(new THREE.MeshStandardMaterial({ color: i % 2 ? theme.accent : theme.accent2, roughness: 0.5 })),
      );
      const base = 34 + Math.random() * 12;
      balloon.position.set(Math.cos(a) * base, 30 + Math.random() * 10, Math.sin(a) * base);
      this.group.add(balloon);
      const basket = box(2, 1.6, 2, '#a9744a');
      basket.position.copy(balloon.position);
      basket.position.y -= 8;
      this.group.add(basket);
      const ph = Math.random() * 6;
      this.updaters.push((_dt, t) => {
        balloon.position.y += Math.sin(t * 0.5 + ph) * 0.01;
        balloon.rotation.y = t * 0.1;
      });
    }
  }

  private addVoidDecor() {
    const theme = this.map.theme;
    // distant floating spa islands
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const rad = 70 + Math.random() * 40;
      const isle = new THREE.Group();
      const rock = new THREE.Mesh(
        this.keep(new THREE.DodecahedronGeometry(8 + Math.random() * 4, 0)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.ground2, roughness: 0.9 })),
      );
      rock.scale.set(1, 0.5, 1);
      isle.add(rock);
      const grass = new THREE.Mesh(
        this.keep(new THREE.CylinderGeometry(9, 8.4, 1.4, 16)),
        this.keep(new THREE.MeshStandardMaterial({ color: theme.track, roughness: 0.8 })),
      );
      grass.position.y = 2.4;
      isle.add(grass);
      isle.position.set(Math.cos(a) * rad, -10 + Math.random() * 6, Math.sin(a) * rad);
      this.group.add(isle);
      const ph = Math.random() * 8;
      this.updaters.push((_dt, t) => {
        isle.position.y += Math.sin(t * 0.4 + ph) * 0.012;
        isle.rotation.y += 0.0008;
      });
    }
  }

  private addSlideDecor() {
    const theme = this.map.theme;
    const ringMat = this.keep(new THREE.MeshStandardMaterial({ color: theme.accent2, roughness: 0.45 }));
    const whiteMat = this.keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.4;
      const rad = 70 + Math.random() * 35;
      const isle = new THREE.Group();
      const floater = new THREE.Mesh(this.keep(new THREE.TorusGeometry(3.2, 0.85, 8, 18)), i % 3 === 0 ? whiteMat : ringMat);
      floater.rotation.x = Math.PI / 2;
      isle.add(floater);
      isle.position.set(Math.cos(a) * rad, -2 + Math.random() * 3, Math.sin(a) * rad);
      isle.scale.setScalar(0.8 + Math.random() * 0.6);
      this.group.add(isle);
      const ph = Math.random() * 8;
      this.updaters.push((_dt, t) => {
        isle.position.y += Math.sin(t * 0.7 + ph) * 0.006;
        isle.rotation.y += 0.002;
      });
    }
    // floating splash signs
    const signMat = this.keep(
      new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.35, roughness: 0.4 }),
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sign = new THREE.Mesh(this.keep(new THREE.BoxGeometry(0.5, 4, 3)), signMat);
      sign.position.set(Math.cos(a) * 58, 9, Math.sin(a) * 58);
      sign.rotation.y = -a;
      this.group.add(sign);
    }
  }

  private addSpaDecor() {
    const theme = this.map.theme;
    const potMat = this.keep(new THREE.MeshStandardMaterial({ color: '#f6e7d2', roughness: 0.7 }));
    const leafMat = this.keep(new THREE.MeshStandardMaterial({ color: '#4fae63', roughness: 0.8 }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rad = 34 + Math.random() * 8;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const pot = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(1.3, 1.0, 2.2, 10)), potMat);
      pot.position.set(x, 0.4, z);
      this.group.add(pot);
      for (let j = 0; j < 4; j++) {
        const leaf = new THREE.Mesh(this.keep(new THREE.SphereGeometry(1.2, 8, 6)), leafMat);
        leaf.scale.set(0.5, 1.8, 0.5);
        leaf.position.set(x + Math.cos((j / 4) * Math.PI * 2) * 0.5, 2.6, z + Math.sin((j / 4) * Math.PI * 2) * 0.5);
        leaf.rotation.z = Math.cos((j / 4) * Math.PI * 2) * 0.4;
        this.group.add(leaf);
      }
    }
  }

  // ---------------------------------------------------------------- update

  update(dt: number, t: number, state: { arenaR: number; tiles: boolean[] | null; nextCp: number; myId: string | null }) {
    for (const u of this.updaters) u(dt, t);

    for (const p of this.pads) {
      const pulse = 0.35 + Math.sin(t * 3) * 0.2;
      p.mat.emissiveIntensity = pulse + 0.3;
    }

    if (this.gates.length) {
      this.gates.forEach((g, i) => {
        const active = i === state.nextCp;
        g.ringMat.opacity = active ? 0.65 + Math.sin(t * 4) * 0.25 : 0.14;
        g.ringMat.emissiveIntensity = active ? 1.1 : 0.25;
        g.group.scale.setScalar(active ? 1.03 : 1);
      });
    }

    if (this.platform && this.map.arena.type === 'circle') {
      const s = state.arenaR / this.platformBaseR;
      this.platform.scale.set(s, 1, s);
      // sink the platform slightly as it shrinks
      this.platform.position.y = -(1 - s) * 1.2;
    }

    if (this.tileMesh && state.tiles) {
      const grid = this.map.survivalGrid!;
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const sc = new THREE.Vector3();
      let changed = false;
      for (let i = 0; i < grid.cols * grid.rows; i++) {
        const alive = state.tiles[i];
        const info = this.tileInfo[i];
        const prev = this.tileTiles[i];
        this.tileTiles[i] = alive;
        if (prev !== alive && !alive && info.state === 0) {
          info.state = 1;
          info.vy = 0.6;
          changed = true;
        }
        if (info.state === 1) {
          info.vy -= 14 * dt;
          info.y += info.vy * dt;
          info.rot += dt * 1.6;
          const r = Math.floor(i / grid.cols);
          const c = i % grid.cols;
          const x = (c - (grid.cols - 1) / 2) * grid.size;
          const z = (r - (grid.rows - 1) / 2) * grid.size;
          e.set(info.rot * 0.6, info.rot, info.rot * 0.3);
          q.setFromEuler(e);
          sc.set(1, 1, 1);
          m4.compose(new THREE.Vector3(x, info.y, z), q, sc);
          this.tileMesh.setMatrixAt(i, m4);
          changed = true;
          if (info.y < -14) info.state = 2;
        }
      }
      if (changed) this.tileMesh.instanceMatrix.needsUpdate = true;
    }

    for (const o of this.orbs) {
      const a = t * o.speed;
      o.mesh.position.x = o.x + Math.cos(a) * o.orbit;
      o.mesh.position.z = o.z + Math.sin(a) * o.orbit;
      o.mesh.rotation.y = t * 1.2;
    }

    if (this.crowd) {
      this.crowd.rotation.y = Math.sin(t * 0.15) * 0.002;
    }
    if (this.bubbles) {
      this.bubbles.mesh.visible = true;
    }
  }

  getBallTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fdfdff';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#1f1a33';
    const pent = (cx: number, cy: number, r: number, rot = 0) => {
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = rot + (i / 5) * Math.PI * 2 - Math.PI / 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
    };
    pent(128, 70, 15);
    pent(54, 148, 15, 0.6);
    pent(202, 148, 15, -0.6);
    pent(128, 216, 14, 0.3);
    pent(24, 34, 11, 0.2);
    pent(232, 34, 11, -0.3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
    });
    this.disposables.forEach((d) => d.dispose());
  }
}
