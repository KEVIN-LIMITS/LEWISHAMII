import * as THREE from 'three';
import { angleDelta } from '../../shared/constants';
import { findHat, findPose, findTub } from '../../shared/cosmetics';
import type { Cosmetic } from '../../shared/types';

const SKINS = ['#ffd7b3', '#e8b08a', '#c98a62', '#8d5a3b', '#f7c9a3', '#b9744f'];
const HAIRS = ['#2b2118', '#5a3a22', '#8c5a2b', '#e8c46a', '#1d1a26', '#b4442e', '#d9d9e2'];
const SHIRTS = ['#38e8c8', '#ff6b9d', '#ffd45c', '#7c9dff', '#b78bff', '#ff8a3d', '#5ce1a5'];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function canvasLabel(text: string, width = 512) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round(width / 4);
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.font = `700 ${Math.round(c.height * 0.48)}px "Baloo 2", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.min(c.width - 20, g.measureText(text).width + 70);
  const x = (c.width - w) / 2;
  g.fillStyle = 'rgba(15,10,30,0.62)';
  const r = 26;
  g.beginPath();
  g.moveTo(x + r, 22);
  g.lineTo(x + w - r, 22);
  g.quadraticCurveTo(x + w, 22, x + w, 22 + r);
  g.lineTo(x + w, 106 - r);
  g.quadraticCurveTo(x + w, 106, x + w - r, 106);
  g.lineTo(x + r, 106);
  g.quadraticCurveTo(x, 106, x, 106 - r);
  g.lineTo(x, 22 + r);
  g.quadraticCurveTo(x, 22, x + r, 22);
  g.fill();
  g.fillStyle = '#ffffff';
  g.fillText(text, c.width / 2, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TubView {
  root = new THREE.Group();
  tilt = new THREE.Group();
  character = new THREE.Group();
  head = new THREE.Group();
  shell: THREE.Mesh;
  water: THREE.Mesh;
  rim: THREE.Mesh;
  ring: THREE.Mesh;
  label!: THREE.Sprite;
  labelTex!: THREE.CanvasTexture;
  hatGroup = new THREE.Group();
  mouth: THREE.Mesh;
  eyes: THREE.Group[] = [];
  cheekL: THREE.Mesh;
  cheekR: THREE.Mesh;
  stream: THREE.Group;
  teamColor = '#ffffff';
  /** Hull pieces hidden when this view is only a rider in a co-op crew tub. */
  private tubParts: THREE.Object3D[] = [];
  private crew: { shell: boolean; seat: number; aim: number; index: number } | null = null;
  private riderScale = 1;

  private skin = '#ffd7b3';
  private hair = '#2b2118';
  private shirt = '#38e8c8';
  private sink = 0;
  private squash = 0;
  private squashV = 0;
  private pitch = 0;
  private roll = 0;
  private prevFacing = 0;
  private seed = 0;
  private quality: 'low' | 'medium' | 'high' = 'high';
  private leanX = 0;
  private leanZ = 0;
  private targetLeanX = 0;
  private targetLeanZ = 0;
  private charging = false;
  private poseKind = 'bounce';
  private baseCharY = 0.5;
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private bodyMat: THREE.MeshStandardMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;

  constructor(cosmetic: Cosmetic, name: string, id: string, quality: 'low' | 'medium' | 'high' = 'high') {
    this.seed = (hash(id) % 1000) / 1000;
    this.quality = quality;
    this.root.add(this.tilt);
    this.root.add(this.makeLabel(name));
    this.tilt.add(this.character);
    this.tilt.add(this.hatGroup);

    this.bodyMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.35, metalness: 0.2 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.3, metalness: 0.55 });
    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#8fe7ff',
      transparent: true,
      opacity: 0.86,
      roughness: 0.12,
      metalness: 0.25,
    });
    this.mats.push(this.bodyMat, this.trimMat, this.waterMat);

    // tub shell
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.02, 0.04),
      new THREE.Vector2(0.72, 0.04),
      new THREE.Vector2(0.86, 0.14),
      new THREE.Vector2(1.0, 0.44),
      new THREE.Vector2(1.02, 0.6),
      new THREE.Vector2(0.96, 0.68),
      new THREE.Vector2(0.88, 0.6),
      new THREE.Vector2(0.84, 0.36),
      new THREE.Vector2(0.8, 0.14),
    ];
    const shellGeo = new THREE.LatheGeometry(profile, 26);
    this.geos.push(shellGeo);
    this.shell = new THREE.Mesh(shellGeo, this.bodyMat);
    this.shell.castShadow = true;
    this.shell.receiveShadow = true;
    this.tilt.add(this.shell);
    this.tubParts.push(this.shell);

    const rimGeo = new THREE.TorusGeometry(0.965, 0.075, 8, 26);
    this.geos.push(rimGeo);
    this.rim = new THREE.Mesh(rimGeo, this.trimMat);
    this.rim.rotation.x = Math.PI / 2;
    this.rim.position.y = 0.66;
    this.rim.castShadow = true;
    this.tilt.add(this.rim);
    this.tubParts.push(this.rim);

    const waterGeo = new THREE.CircleGeometry(0.87, 26);
    this.geos.push(waterGeo);
    this.water = new THREE.Mesh(waterGeo, this.waterMat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = 0.5;
    this.tilt.add(this.water);
    this.tubParts.push(this.water);

    // feet
    const footGeo = new THREE.SphereGeometry(0.15, 10, 8);
    this.geos.push(footGeo);
    const footMat = new THREE.MeshStandardMaterial({ color: '#d8b26a', roughness: 0.35, metalness: 0.7 });
    this.mats.push(footMat);
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 4) + (i * Math.PI) / 2;
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(Math.cos(a) * 0.72, 0.0, Math.sin(a) * 0.72);
      foot.scale.set(1, 0.8, 1);
      this.tilt.add(foot);
      this.tubParts.push(foot);
    }

    // nozzle at the back
    const nozzleGeo = new THREE.ConeGeometry(0.13, 0.26, 8);
    this.geos.push(nozzleGeo);
    const nozzle = new THREE.Mesh(nozzleGeo, this.trimMat);
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(-1.0, 0.24, 0);
    this.tilt.add(nozzle);
    this.tubParts.push(nozzle);

    // rubber duck
    const duck = this.makeDuck();
    duck.position.set(0.35, 0.56, 0.3);
    this.tilt.add(duck);
    this.tubParts.push(duck);

    // team / identity glow ring
    const ringGeo = new THREE.RingGeometry(1.05, 1.3, 28);
    this.geos.push(ringGeo);
    this.ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    );
    this.mats.push(this.ring.material as THREE.Material);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.035;
    this.tilt.add(this.ring);
    this.tubParts.push(this.ring);

    // ---- character ----
    const bodyGeo = new THREE.CapsuleGeometry(0.24, 0.16, 6, 12);
    this.geos.push(bodyGeo);
    this.bodyMat = this.bodyMat;
    const skinMat = new THREE.MeshStandardMaterial({ color: this.skin, roughness: 0.55 });
    this.mats.push(skinMat);
    const torso = new THREE.Mesh(bodyGeo, skinMat);
    torso.position.y = this.baseCharY + 0.26;
    torso.castShadow = true;
    this.character.add(torso);
    this.character.userData.skinMat = skinMat;

    const shirtGeo = new THREE.CylinderGeometry(0.27, 0.3, 0.24, 12);
    this.geos.push(shirtGeo);
    const shirtMat = new THREE.MeshStandardMaterial({ color: this.shirt, roughness: 0.7 });
    this.mats.push(shirtMat);
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.y = this.baseCharY + 0.16;
    this.character.add(shirt);
    this.character.userData.shirtMat = shirtMat;

    const headGeo = new THREE.SphereGeometry(0.27, 18, 14);
    this.geos.push(headGeo);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    this.head.add(headMesh);
    this.head.position.y = this.baseCharY + 0.78;
    this.character.add(this.head);

    // hair cap
    const hairGeo = new THREE.SphereGeometry(0.282, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.geos.push(hairGeo);
    const hairMat = new THREE.MeshStandardMaterial({ color: this.hair, roughness: 0.85 });
    this.mats.push(hairMat);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.rotation.z = 0.15;
    hair.position.y = 0.03;
    this.head.add(hair);
    this.character.userData.hairMat = hairMat;

    // eyes
    const eyeGeo = new THREE.SphereGeometry(0.062, 10, 8);
    this.geos.push(eyeGeo);
    const pupilGeo = new THREE.SphereGeometry(0.032, 8, 6);
    this.geos.push(pupilGeo);
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: '#1a1424', roughness: 0.4 });
    this.mats.push(white, black);
    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      const e = new THREE.Mesh(eyeGeo, white);
      e.scale.set(1, 1.15, 0.7);
      const p = new THREE.Mesh(pupilGeo, black);
      p.position.set(0.042, 0, 0);
      eg.add(e, p);
      eg.position.set(0.215, 0.03, side * 0.105);
      this.head.add(eg);
      this.eyes.push(eg);
    }

    // mouth
    const mouthGeo = new THREE.TorusGeometry(0.075, 0.02, 6, 12, Math.PI);
    this.geos.push(mouthGeo);
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#6b2b3a', roughness: 0.6 });
    this.mats.push(mouthMat);
    this.mouth = new THREE.Mesh(mouthGeo, mouthMat);
    this.mouth.rotation.set(0, Math.PI / 2, Math.PI);
    this.mouth.position.set(0.245, -0.055, 0);
    this.head.add(this.mouth);

    // cheeks
    const cheekGeo = new THREE.SphereGeometry(0.055, 8, 6);
    this.geos.push(cheekGeo);
    const cheekMat = new THREE.MeshStandardMaterial({
      color: '#ff8f9e',
      transparent: true,
      opacity: 0.55,
      roughness: 0.8,
    });
    this.mats.push(cheekMat);
    this.cheekL = new THREE.Mesh(cheekGeo, cheekMat);
    this.cheekL.position.set(0.17, -0.02, 0.16);
    this.cheekR = new THREE.Mesh(cheekGeo, cheekMat);
    this.cheekR.position.set(0.17, -0.02, -0.16);
    this.cheekL.scale.set(0.4, 0.4, 0.4);
    this.cheekR.scale.set(0.4, 0.4, 0.4);
    this.head.add(this.cheekL, this.cheekR);

    // fart stream visual (shown while charging)
    this.stream = new THREE.Group();
    this.stream.visible = false;
    this.tilt.add(this.stream);

    this.setCosmetic(cosmetic);
  }

  private makeLabel(name: string) {
    this.labelTex = canvasLabel(name, this.quality === 'low' ? 256 : 512);
    const mat = new THREE.SpriteMaterial({
      map: this.labelTex,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    this.mats.push(mat);
    this.label = new THREE.Sprite(mat);
    this.label.scale.set(2.6, 0.65, 1);
    this.label.position.y = 2.6;
    return this.label;
  }

  private makeDuck() {
    const duck = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#ffd93d', roughness: 0.5 });
    this.mats.push(mat);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat);
    b.scale.set(1.2, 0.9, 1);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mat);
    h.position.set(0.09, 0.09, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 6), new THREE.MeshStandardMaterial({ color: '#ff8a3d' }));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.17, 0.075, 0);
    duck.add(b, h, beak);
    this.geos.push(b.geometry as THREE.BufferGeometry, h.geometry as THREE.BufferGeometry);
    this.mats.push(beak.material as THREE.Material);
    this.geos.push(beak.geometry as THREE.BufferGeometry);
    return duck;
  }

  /**
   * Crew mode: one tub is the hull, every other view in the group is just its rider
   * walking the rim. `seat` is the rider's local angle around the tub.
   */
  setCrew(shell: boolean | null, seat: number, aim: number, index = 0) {
    this.crew = shell === null ? null : { shell, seat, aim, index };
    const showHull = shell !== false;
    for (const part of this.tubParts) part.visible = showHull;
    // slightly smaller co-op riders so four of them fit without merging into a blob
    this.riderScale = showHull ? 1 : 0.74;
    this.character.scale.setScalar(this.riderScale);
  }

  /** Rider shifts inside the tub toward the stick direction. */
  setLean(x: number, z: number) {
    this.targetLeanX = x;
    this.targetLeanZ = z;
  }

  setName(name: string) {
    this.labelTex.dispose();
    this.labelTex = canvasLabel(name, this.quality === 'low' ? 256 : 512);
    (this.label.material as THREE.SpriteMaterial).map = this.labelTex;
    (this.label.material as THREE.SpriteMaterial).needsUpdate = true;
  }

  setTeamColor(color: string) {
    this.teamColor = color;
    (this.ring.material as THREE.MeshBasicMaterial).color.set(color);
  }

  setCosmetic(c: Cosmetic) {
    const tub = findTub(c.tub);
    const hat = findHat(c.hat);
    this.bodyMat.color.set(tub.body);
    this.bodyMat.metalness = tub.metalness;
    this.bodyMat.roughness = tub.roughness;
    this.trimMat.color.set(tub.trim);
    this.waterMat.color.set(tub.water);
    const skinMat = this.character.userData.skinMat as THREE.MeshStandardMaterial;
    const shirtMat = this.character.userData.shirtMat as THREE.MeshStandardMaterial;
    const hairMat = this.character.userData.hairMat as THREE.MeshStandardMaterial;
    const h = hash(c.tub + c.hat + c.pose);
    skinMat.color.set(SKINS[h % SKINS.length]);
    hairMat.color.set(HAIRS[(h >> 3) % HAIRS.length]);
    shirtMat.color.set(SHIRTS[(h >> 6) % SHIRTS.length]);
    this.buildHat(hat.id, hat.color);
    this.poseKind = findPose(c.pose).kind;
  }

  private buildHat(kind: string, color: string) {
    while (this.hatGroup.children.length) {
      const c = this.hatGroup.children[0];
      this.hatGroup.remove(c);
    }
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd45c', roughness: 0.25, metalness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: '#332a44', roughness: 0.7 });
    this.mats.push(mat, gold, dark);
    const add = (mesh: THREE.Mesh, x = 0, y = 0, z = 0) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      g.add(mesh);
      this.geos.push(mesh.geometry as THREE.BufferGeometry);
      return mesh;
    };
    if (kind === 'duck') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), new THREE.MeshStandardMaterial({ color: '#ffd93d', roughness: 0.5 }));
      body.scale.set(1.05, 0.85, 1);
      add(body, 0, 0.1, 0).scale.set(1.1, 0.9, 1);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), body.material as THREE.Material);
      add(head, 0.03, 0.24, 0);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 6), new THREE.MeshStandardMaterial({ color: '#ff8a3d' }));
      beak.rotation.z = -Math.PI / 2;
      add(beak, 0.14, 0.23, 0);
      this.mats.push(beak.material as THREE.Material);
    } else if (kind === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.11, 12), gold);
      add(band, 0, 0.08, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), gold);
        this.geos.push(spike.geometry as THREE.BufferGeometry);
        spike.position.set(Math.cos(a) * 0.14, 0.18, Math.sin(a) * 0.14);
        g.add(spike);
      }
    } else if (kind === 'shark') {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), new THREE.MeshStandardMaterial({ color: '#7d8fa8', roughness: 0.5, metalness: 0.3 }));
      fin.scale.set(0.35, 1, 1);
      add(fin, -0.02, 0.2, 0);
      this.mats.push(fin.material as THREE.Material);
    } else if (kind === 'cap') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
      add(dome, 0, 0.02, 0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.2), mat);
      add(brim, 0.14, 0.02, 0);
    } else if (kind === 'tophah') {
      // fallback, handled below
    } else if (kind === 'tophah' || kind === 'tophat') {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12), dark);
      add(top, 0, 0.16, 0);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 14), dark);
      add(brim, 0, 0.03, 0);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.04, 12), new THREE.MeshStandardMaterial({ color: '#ff4f7d' }));
      add(band, 0, 0.09, 0);
      this.mats.push(band.material as THREE.Material);
    } else if (kind === 'antenna') {
      const mat2 = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, roughness: 0.4 });
      this.mats.push(mat2);
      for (const side of [-1, 1]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6), dark);
        this.geos.push(stalk.geometry as THREE.BufferGeometry);
        stalk.position.set(0.02, 0.2, side * 0.09);
        stalk.rotation.z = side * 0.2;
        g.add(stalk);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat2);
        ball.position.set(0.03, 0.35, side * 0.12);
        g.add(ball);
        this.geos.push(ball.geometry as THREE.BufferGeometry);
      }
    }
    g.position.set(0, this.baseCharY + 1.0, 0);
    this.hatGroup.add(g);
    this.hatGroup.userData.anim = (t: number) => {
      g.rotation.z = Math.sin(t * 3) * 0.05;
    };
  }

  bounce(power: number) {
    this.squashV = -Math.min(3.2, power * 0.09);
  }

  pop(tier: number) {
    this.squashV = -2 - tier * 0.6;
  }

  update(
    dt: number,
    p: { x: number; z: number; y: number; f: number; vx: number; vz: number; charge: number; alive: boolean; stun: number },
    elapsed: number,
    opts: { charging: boolean; isSelf: boolean; victory?: boolean },
  ) {
    const speed = Math.hypot(p.vx, p.vz);
    const f = p.f;
    this.charging = opts.charging || p.charge > 0.05;
    const bob = Math.sin(elapsed * 3.4 + this.seed * 7) * 0.022 * (1 + Math.min(speed / 12, 1.2));
    const jitter = this.charging ? Math.sin(elapsed * 48) * 0.018 * p.charge : 0;
    if (p.alive) this.sink = 0;
    else this.sink = Math.min(2.6, this.sink + dt * 2.4);
    this.root.position.set(p.x, p.y + bob + jitter - this.sink, p.z);
    this.root.rotation.y = -f + (p.alive ? 0 : this.sink * 2.2);

    // --- springy squash
    this.squashV += (-this.squash * 120 - this.squashV * 13) * dt;
    this.squash += this.squashV * dt;
    const sq = Math.max(-0.32, Math.min(0.28, this.squash));
    this.tilt.scale.set(1 - sq * 0.45, 1 + sq, 1 - sq * 0.45);

    // --- lean: pitch back under throttle, roll into turns
    const yawRate = angleDelta(this.prevFacing, f) / Math.max(dt, 0.0001);
    this.prevFacing = f;
    const targetPitch = Math.min(0.22, speed * 0.006) + (this.charging ? -0.07 * p.charge : 0);
    const targetRoll = Math.max(-0.3, Math.min(0.3, -yawRate * Math.min(speed, 16) * 0.012));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 7);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 6);
    this.tilt.rotation.z = this.pitch;
    this.tilt.rotation.x = this.roll;
    this.tilt.rotation.y = Math.sin(elapsed * 2.2 + this.seed * 5) * 0.012;

    // --- water sloshes the other way
    this.water.rotation.z = -this.pitch * 0.8 + Math.sin(elapsed * 5 + this.seed) * 0.03;
    this.water.rotation.x = -Math.PI / 2 + this.roll * 0.7;
    this.water.position.y = 0.5 + Math.sin(elapsed * 4 + this.seed * 3) * 0.008;
    this.water.scale.set(1 + p.charge * 0.02, 1 + p.charge * 0.02, 1);

    // --- character reacts
    const chargeK = this.charging ? p.charge : 0;
    this.leanX += (this.targetLeanX - this.leanX) * Math.min(1, dt * 9);
    this.leanZ += (this.targetLeanZ - this.leanZ) * Math.min(1, dt * 9);
    const crewR = this.crew ? 0.5 + (this.crew.index % 2) * 0.12 : 0;
    const crewX = this.crew ? Math.cos(this.crew.seat) * crewR : 0;
    const crewZ = this.crew ? Math.sin(this.crew.seat) * crewR : 0;
    this.character.position.x = this.leanX * 0.24 + crewX;
    this.character.position.z = this.leanZ * 0.2 + crewZ;
    this.character.position.y = -chargeK * 0.05;
    this.character.rotation.x = Math.sin(elapsed * 7 + this.seed * 9) * 0.02 + chargeK * 0.12;
    this.character.rotation.z = -this.roll * 0.5 + Math.sin(elapsed * 5.2 + this.seed) * 0.015;
    this.character.rotation.y = this.crew ? f - this.crew.aim : 0;
    const wobble = Math.sin(elapsed * 9) * 0.12 * Math.min(1, p.stun * 4);
    this.head.rotation.z = wobble - this.roll * 0.35;
    this.head.rotation.x = -this.pitch * 0.4 + Math.sin(elapsed * 4 + this.seed) * 0.03;
    this.head.position.y = this.baseCharY + 0.78 - chargeK * 0.06;

    const squint = p.stun > 0.05 ? 1 : this.charging ? 0.65 : 0;
    for (const e of this.eyes) {
      e.scale.y = 1 - squint * 0.85;
      e.scale.x = 1 + chargeK * 0.15;
      e.rotation.z = p.stun > 0.05 ? 0.5 : 0;
    }
    const mouthOpen = this.charging ? 0.4 + chargeK * 1.5 : p.stun > 0.05 ? 1.3 : 1;
    this.mouth.scale.set(1 + chargeK * 0.4, mouthOpen, 1);
    this.mouth.rotation.z = Math.PI + (p.stun > 0.05 ? 0.2 : 0);
    this.cheekL.scale.setScalar(0.4 + chargeK * 0.9);
    this.cheekR.scale.setScalar(0.4 + chargeK * 0.9);

    if (this.hatGroup.userData.anim) (this.hatGroup.userData.anim as (t: number) => void)(elapsed + this.seed);
    this.hatGroup.rotation.z = this.roll * 0.25;
    this.hatGroup.position.y = Math.sin(elapsed * 6 + this.seed) * 0.01;

    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.min(0.4, speed * 0.02);

    this.label.position.y = 2.62 + Math.sin(elapsed * 2 + this.seed) * 0.04;

    if (opts.victory && p.alive) {
      const k = elapsed;
      if (this.poseKind === 'spin') {
        this.root.rotation.y += dt * 4.2;
        this.root.position.y += Math.abs(Math.sin(k * 5)) * 0.25;
      } else if (this.poseKind === 'bounce') {
        this.root.position.y += Math.abs(Math.sin(k * 6.5)) * 0.55;
        this.tilt.rotation.z += Math.sin(k * 6.5) * 0.08;
      } else if (this.poseKind === 'flex') {
        this.character.scale.setScalar(this.riderScale * (1 + Math.abs(Math.sin(k * 4)) * 0.14));
        this.tilt.rotation.x = Math.sin(k * 4) * 0.12;
      } else if (this.poseKind === 'wave') {
        this.head.rotation.z = Math.sin(k * 7) * 0.35;
        this.character.position.y += Math.sin(k * 3) * 0.05;
      } else if (this.poseKind === 'flop') {
        this.tilt.rotation.x = Math.sin(k * 2.6) * 0.5;
      }
    } else if (this.poseKind === 'flex') {
      this.character.scale.setScalar(this.riderScale);
    }
    void opts.isSelf;
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.labelTex.dispose();
  }
}
