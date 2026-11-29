import * as THREE from 'three';
import type { Cosmetic, MapDef, PlayerSnapshot } from '../../shared/types';
import { World } from './world';
import { FX } from './fx';
import { TubView } from './tub';
import { BALL } from '../../shared/constants';

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  fx: FX;
  world: World | null = null;
  tubs = new Map<string, TubView>();
  ballMesh: THREE.Mesh;
  ballSpin = new THREE.Vector2();
  quality: 'low' | 'medium' | 'high';
  container: HTMLElement;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private rim: THREE.DirectionalLight;
  private ballTex: THREE.Texture | null = null;
  private baseDpr: number;
  private dprScale = 1;
  private perfAcc = 0;
  private perfFrames = 0;
  private lastW = 1;
  private lastH = 1;
  private stickX = 0;
  private stickZ = 0;
  private lowFps = 0;

  constructor(container: HTMLElement, quality: 'low' | 'medium' | 'high') {
    this.container = container;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      // MSAA is a big cost on mobile GPUs: only the high preset pays for it
      antialias: quality === 'high',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    // Fill rate is the main mobile bottleneck: keep the backing buffer modest and
    // let the dynamic scaler trade pixels for a locked 60 instead.
    this.baseDpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : quality === 'medium' ? 1.2 : 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
    this.camera.position.set(0, 10, 14);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#4a3b6b', 1.15);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.1);
    this.sun.position.set(24, 40, 18);
    this.sun.castShadow = quality !== 'low';
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.autoUpdate = true;
    this.sun.shadow.camera.left = -55;
    this.sun.shadow.camera.right = 55;
    this.sun.shadow.camera.top = 55;
    this.sun.shadow.camera.bottom = -55;
    this.sun.shadow.camera.far = 160;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.rim = new THREE.DirectionalLight('#9fd8ff', 0.7);
    this.rim.position.set(-20, 14, -24);
    this.scene.add(this.rim);

    this.fx = new FX(this.scene, quality);

    const ballGeo = new THREE.SphereGeometry(BALL.RADIUS, quality === 'low' ? 18 : 26, quality === 'low' ? 12 : 18);
    const ballMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.34, metalness: 0.04 });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.visible = false;
    this.scene.add(this.ballMesh);

    this.resize();
    this.applyPixelRatio();
    window.addEventListener('resize', this.resize);
  }

  /** Local stick input, used to slide the rider around the tub. */
  setStick(x: number, z: number) {
    this.stickX = x;
    this.stickZ = z;
  }

  setMap(map: MapDef) {
    if (this.world) this.world.dispose();
    this.world = new World(this.scene, map, this.quality);
    this.scene.background = new THREE.Color(map.theme.sky);
    this.sun.color.set(map.theme.sun);
    this.sun.position.set(30, 46, 22);
    this.hemi.color.set(map.theme.ambient);
    this.hemi.groundColor.set(map.theme.ground);
    if (map.mode === 'football') {
      if (!this.ballTex) this.ballTex = this.world.getBallTexture();
      const mat = this.ballMesh.material as THREE.MeshStandardMaterial;
      mat.map = this.ballTex;
      mat.needsUpdate = true;
      this.ballMesh.visible = true;
      this.ballMesh.scale.setScalar(1);
    } else {
      this.ballMesh.visible = false;
    }
    // clear old tubs
    for (const [, t] of this.tubs) {
      this.scene.remove(t.root);
      t.dispose();
    }
    this.tubs.clear();
  }

  syncPlayers(
    players: PlayerSnapshot[],
    selfId: string,
    selfPos: { x: number; z: number; y: number; f: number; vx: number; vz: number; aim?: number } | null,
    charging: boolean,
    dt: number,
    elapsed: number,
    victory = false,
    crew = false,
  ) {
    const seen = new Set<string>();
    const crewLeader = players.length ? players[0].id : '';
    for (let index = 0; index < players.length; index++) {
      const p = players[index];
      seen.add(p.id);
      let view = this.tubs.get(p.id);
      if (!view) {
        view = new TubView(p.cosmetic, p.name, p.id, this.quality);
        this.tubs.set(p.id, view);
        this.scene.add(view.root);
      }
      const isSelf = p.id === selfId;
      view.setLean(isSelf ? this.stickX : 0, isSelf ? this.stickZ : 0);
      if (crew) {
        const aim = p.aim ?? p.f;
        const spread = (index - (players.length - 1) / 2) * 1.0;
        view.setCrew(p.id === crewLeader, aim + Math.PI - p.f + spread, aim, index);
      } else {
        view.setCrew(null, 0, 0);
      }
      view.setTeamColor(
        crew
          ? '#4fd6ff'
          : p.team === 0 && this.world?.map.mode === 'football'
            ? '#5b9bff'
            : p.team === 1 && this.world?.map.mode === 'football'
              ? '#ff6b8a'
              : '#ffffff',
      );
      const base = isSelf && selfPos ? { ...p, ...selfPos } : p;
      view.update(
        dt,
        {
          x: base.x,
          z: base.z,
          y: base.y,
          f: base.f,
          vx: base.vx,
          vz: base.vz,
          charge: p.charge,
          alive: p.alive,
          stun: p.stun,
        },
        elapsed,
        { charging: isSelf ? charging : p.charge > 0.02, isSelf, victory },
      );
      view.label.visible = !isSelf && !crew;
    }
    for (const [id, view] of this.tubs) {
      if (!seen.has(id)) {
        this.scene.remove(view.root);
        view.dispose();
        this.tubs.delete(id);
      }
    }
  }

  updateBall(ball: { x: number; z: number; y: number; vx: number; vz: number; spin: number } | null, dt: number) {
    if (!ball) {
      this.ballMesh.visible = false;
      return;
    }
    this.ballMesh.visible = true;
    this.ballMesh.position.set(ball.x, BALL.RADIUS + (ball.y || 0), ball.z);
    this.ballSpin.x += ball.vz * dt * 0.55;
    this.ballSpin.y += ball.vx * dt * 0.55;
    this.ballMesh.rotation.set(this.ballSpin.x, ball.spin, -this.ballSpin.y);
    this.ballMesh.position.y += Math.sin(performance.now() * 0.004) * 0.01;
  }

  render(dt = 0.016) {
    if (typeof document !== 'undefined' && document.hidden) return;
    // dynamic resolution: if the device cannot hold ~45fps, render fewer pixels
    this.perfAcc += dt;
    this.perfFrames++;
    if (this.perfAcc >= 0.9) {
      const fps = this.perfFrames / this.perfAcc;
      let next = this.dprScale;
      if (fps < 58) next = Math.max(0.5, this.dprScale - (fps < 42 ? 0.16 : 0.07));
      else if (fps > 66 && this.dprScale < 1.15) next = Math.min(1.15, this.dprScale + 0.05);
      if (Math.abs(next - this.dprScale) > 0.001) {
        this.dprScale = next;
        this.applyPixelRatio();
      }
      // one-way fallback: a device that cannot hold 45 fps at half resolution
      // loses sun shadows before it loses the frame rate
      if (fps < 44 && this.renderer.shadowMap.enabled && this.dprScale <= 0.56) this.lowFps = (this.lowFps ?? 0) + 1;
      else this.lowFps = 0;
      if (this.lowFps >= 2 && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
        this.lowFps = 0;
      }
      this.perfAcc = 0;
      this.perfFrames = 0;
    }
    this.renderer.render(this.scene, this.camera);
  }

  private applyPixelRatio() {
    this.renderer.setPixelRatio(this.baseDpr * this.dprScale);
    this.renderer.setSize(this.lastW, this.lastH, false);
  }

  resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.lastW = w;
    this.lastH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  dispose() {
    window.removeEventListener('resize', this.resize);
    for (const [, t] of this.tubs) {
      this.scene.remove(t.root);
      t.dispose();
    }
    this.tubs.clear();
    this.world?.dispose();
    this.fx.dispose();
    this.ballMesh.geometry.dispose();
    (this.ballMesh.material as THREE.Material).dispose();
    this.ballTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
