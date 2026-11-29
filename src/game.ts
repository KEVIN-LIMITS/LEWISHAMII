import * as THREE from 'three';
import { DT, BALL, PHYS, angleDelta, clamp, turnToward } from '../shared/constants';
import { getMap, distToTrack } from '../shared/maps';
import { makeBody, stepBody, type Body } from '../shared/physics';
import { predictBody } from '../shared/match';
import type { GameEvent, MapDef, PlayerSnapshot, Snapshot } from '../shared/types';
import type { ModeId } from '../shared/constants';
import { findFart, findTrail } from '../shared/cosmetics';
import { Stage } from './render/stage';
import { audio } from './audio';
import { readInput, resetInput, stick } from './input';
import type { HudLayout } from './profile';
import { matchStats } from './matchStats';
import { onNet, send } from './net';

export type Settings = {
  cameraSens: number;
  graphics: 'low' | 'medium' | 'high';
  sfx: number;
  music: number;
  joystick: number;
  fartButton: number;
  shake: boolean;
  hud: HudLayout;
};

export type HudPlayer = {
  id: string;
  name: string;
  bot: boolean;
  team: number;
  alive: boolean;
  finished: boolean;
  lap: number;
  cp: number;
  score: number;
  place: number;
  self: boolean;
  x: number;
  z: number;
};

export type Hud = {
  mode: ModeId;
  mapId: string;
  phase: 'countdown' | 'playing' | 'over';
  countdown: number;
  timer: number;
  scores: [number, number] | null;
  players: HudPlayer[];
  self: HudPlayer | null;
  speed: number;
  fartCd: number;
  fartReady: boolean;
  alive: boolean;
  totalCp: number;
  nextCp: number;
  arenaR: number;
  leaderName: string;
  nextCpAngle: number;
  nextCpDist: number;
  offTrack: boolean;
  crewCp: number;
  crewTotal: number;
  crewFinished: boolean;
  crewSync: number;
  crewMates: number;
};

export class GameController {
  stage: Stage;
  map: MapDef;
  mode: ModeId;
  myId: string;
  settings: Settings;
  hud: Hud;
  snaps: { at: number; snap: Snapshot }[] = [];
  selfBody: Body = makeBody();
  hasSelf = false;
  camYaw = 0;
  private camPos = new THREE.Vector3(0, 12, 16);
  private lookSmooth = new THREE.Vector3();
  private shake = 0;
  private elapsed = 0;
  private last = 0;
  private raf = 0;
  private predAcc = 0;
  private trailTimer = 0;
  private hudAcc = 0;
  private lastCount = 99;
  private padCd = 0;
  private unsub: () => void;
  private intro = 1;
  private keys: string[] = [];
  private lastSnapTick = -1;
  private destroyed = false;
  private ballTailTimer = 0;
  private lastPhase: Snapshot['phase'] = 'countdown';
  private seq = 0;
  private crewCd = 0;
  private crewMode: boolean;

  constructor(container: HTMLElement, mode: ModeId, mapId: string, myId: string, settings: Settings) {
    this.mode = mode;
    this.crewMode = mode === 'crew';
    this.map = getMap(mapId);
    this.myId = myId;
    this.settings = settings;
    resetInput();
    this.stage = new Stage(container, settings.graphics);
    this.stage.setMap(this.map);
    const sp = this.map.spawns[0];
    this.selfBody = makeBody(sp.x, sp.z, sp.f);
    this.camPos.set(sp.x - Math.cos(sp.f) * 14, 12, sp.z - Math.sin(sp.f) * 14);
    this.stage.camera.position.copy(this.camPos);
    this.hud = {
      mode,
      mapId,
      phase: 'countdown',
      countdown: 3,
      timer: 0,
      scores: null,
      players: [],
      self: null,
      speed: 0,
      fartCd: 0,
      fartReady: true,
      alive: true,
      totalCp: this.map.track?.checkpoints.length ?? 0,
      nextCp: 0,
      arenaR: 0,
      leaderName: '',
      nextCpAngle: 0,
      nextCpDist: 0,
      offTrack: false,
      crewCp: 0,
      crewTotal: this.map.track?.checkpoints.length ?? 0,
      crewFinished: false,
      crewSync: 0,
      crewMates: 0,
    };
    audio.setVolumes(settings.sfx, settings.music);
    this.unsub = onNet((msg) => {
      if (msg.t === 'snap') this.onSnapshot(msg.snap);
    });
    this.last = performance.now();
    (window as unknown as { __tubGame?: GameController }).__tubGame = this;
    this.loop();
  }

  private onSnapshot(snap: Snapshot) {
    if (snap.tick === this.lastSnapTick) return;
    this.lastSnapTick = snap.tick;
    this.snaps.push({ at: performance.now(), snap });
    if (this.snaps.length > 26) this.snaps.shift();
    const self = snap.players.find((p) => p.id === this.myId);
    if (self) {
      if (!this.hasSelf) {
        this.hasSelf = true;
        this.selfBody = makeBody(self.x, self.z, self.f);
        this.selfBody.y = self.y;
        this.camYaw = self.f;
        this.resetCamera(self);
      } else {
        const dx = self.x - this.selfBody.x;
        const dz = self.z - this.selfBody.z;
        const err = Math.hypot(dx, dz);
        if (err > 4.5) {
          this.selfBody.x = self.x;
          this.selfBody.z = self.z;
          this.selfBody.vx = self.vx ?? 0;
          this.selfBody.vz = self.vz ?? 0;
          this.selfBody.facing = self.f;
        } else {
          this.selfBody.x += dx * 0.1;
          this.selfBody.z += dz * 0.1;
          this.selfBody.vx += (self.vx - this.selfBody.vx) * 0.18;
          this.selfBody.vz += (self.vz - this.selfBody.vz) * 0.18;
          this.selfBody.facing += angleDelta(this.selfBody.facing, self.f) * 0.16;
        }
        this.selfBody.y = self.y;
        if (self.y <= 0.001) this.selfBody.vy = Math.max(0, this.selfBody.vy);
      }
    }
    this.handleEvents(snap.events, self ?? null);
    if (snap.phase === 'playing' && this.lastPhase === 'countdown') {
      audio.play('go');
    }
    this.lastPhase = snap.phase;
    if (snap.phase === 'countdown') {
      const c = Math.ceil(snap.countdown);
      if (c !== this.lastCount && c > 0) {
        this.lastCount = c;
        audio.play('countdown');
      }
    }
  }

  private handleEvents(events: GameEvent[], self: PlayerSnapshot | null) {
    const selfX = this.selfBody.x;
    const selfZ = this.selfBody.z;
    const rightX = -Math.sin(this.camYaw);
    const rightZ = Math.cos(this.camYaw);
    for (const e of events) {
      switch (e.k) {
        case 'fart': {
          if (e.id === this.myId) break;
          const p = this.snapPlayer(e.id);
          const fartDef = findFart(p?.cosmetic.fart ?? 'classic');
          this.stage.fx.fart(e.x, 0.2, e.z, e.f, e.tier, {
            color: fartDef.color,
            color2: fartDef.color2,
            kind: fartDef.kind,
          });
          const pan = clamp(((e.x - selfX) * rightX + (e.z - selfZ) * rightZ) / 16, -1, 1);
          audio.play('fart', { tier: e.tier, style: fartDef.kind, pan });
          break;
        }
        case 'hit': {
          const power = Math.min(1.6, e.power / 10);
          this.stage.fx.ring(e.x, 0.15, e.z, '#ffffff', 0.6, 2.4 + power * 2.4, 0.35, 0.65);
          this.stage.fx.sparkle(e.x, 0.7, e.z, '#ffe9a8', 5);
          const pan = clamp(((e.x - selfX) * rightX + (e.z - selfZ) * rightZ) / 16, -1, 1);
          audio.play(e.power > 5 ? 'hit' : 'bump', { power: e.power, pan });
          if (e.a === this.myId || e.b === this.myId || e.a === 'crew') this.shake = Math.min(1.1, this.shake + e.power * 0.045);
          break;
        }
        case 'wall': {
          if ((e.id === this.myId || e.id === 'crew') && e.power > 4) {
            audio.play('bump', { power: e.power * 0.6 });
            this.stage.fx.splash(e.x, e.z, this.map.theme.accent2, 0.5);
            this.shake = Math.min(0.7, this.shake + e.power * 0.02);
            const tub = this.stage.tubs.get(e.id);
            tub?.bounce(e.power);
          }
          break;
        }
        case 'land': {
          if (e.id === this.myId) this.shake = Math.min(0.8, this.shake + e.power * 0.012);
          if (e.power > 3) {
            this.stage.fx.splash(e.x, e.z, '#dff7ff', Math.min(1.4, e.power / 9));
            const tub = this.stage.tubs.get(e.id);
            tub?.bounce(e.power);
            if (e.id === this.myId) audio.play('land');
          }
          break;
        }
        case 'launch': {
          this.stage.fx.ring(e.x, 0.1, e.z, '#ffffff', 0.8, 3, 0.4, 0.5);
          if (e.id === this.myId) audio.play('boost');
          break;
        }
        case 'boost': {
          this.stage.fx.ring(e.x, 0.1, e.z, '#ffe066', 0.8, 3.4, 0.45, 0.7);
          this.stage.fx.sparkle(e.x, 0.5, e.z, '#ffe066', 8);
          if (e.id === this.myId || e.id === 'crew') {
            audio.play('boost');
            this.shake = Math.min(0.6, this.shake + 0.18);
          }
          break;
        }
        case 'goal': {
          audio.play('goal');
          const ball = this.stage.ballMesh;
          this.stage.fx.sparkle(ball.position.x, 1.4, ball.position.z, '#ffe066', 26);
          this.stage.fx.ring(ball.position.x, 0.2, ball.position.z, '#ffe066', 1, 10, 0.7, 0.9);
          this.shake = 1.4;
          const selfTeam = self?.team ?? 0;
          if (selfTeam === e.team) matchStats.goalsFor++;
          break;
        }
        case 'elim': {
          this.stage.fx.splash(e.x, e.z, '#ffffff', 1.2);
          this.stage.fx.ring(e.x, 0.2, e.z, this.map.theme.accent, 1, 5, 0.6, 0.8);
          if (e.id === this.myId) {
            audio.play('elim');
            this.shake = 1.2;
          }
          break;
        }
        case 'checkpoint': {
          if (e.id === this.myId || e.id === 'crew') {
            audio.play('cp');
            this.stage.fx.sparkle(this.selfBody.x, 1, this.selfBody.z, this.map.theme.accent, 10);
          }
          break;
        }
        case 'lap': {
          if (e.id === this.myId) {
            audio.play('lap');
            this.shake = Math.min(0.6, this.shake + 0.25);
          }
          break;
        }
        case 'finish': {
          if (e.id === this.myId) {
            audio.play('finish');
            matchStats.finishTime = this.latestSnap()?.players.find((p) => p.id === this.myId)?.finishTime ?? 0;
            this.stage.fx.sparkle(this.selfBody.x, 1.4, this.selfBody.z, '#ffe066', 24);
          }
          break;
        }
        case 'end': {
          break;
        }
        default:
          break;
      }
    }
  }

  private snapPlayer(id: string): PlayerSnapshot | null {
    const latest = this.latestSnap();
    return latest ? latest.players.find((p) => p.id === id) ?? null : null;
  }

  private latestSnap(): Snapshot | null {
    return this.snaps.length ? this.snaps[this.snaps.length - 1].snap : null;
  }

  private resetCamera(p: PlayerSnapshot) {
    const back = 11;
    this.camPos.set(p.x - Math.cos(p.f) * back, 11, p.z - Math.sin(p.f) * back);
    this.stage.camera.position.copy(this.camPos);
    this.lookSmooth.set(p.x, 1.2, p.z);
    this.stage.camera.lookAt(this.lookSmooth);
  }

  private loop = () => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;
    this.frame(dt);
  };

  private frame(dt: number) {
    const latest = this.latestSnap();
    const playing = latest?.phase === 'playing';
    const self = latest?.players.find((p) => p.id === this.myId) ?? null;

    // ---- local prediction -------------------------------------------
    this.predAcc += dt;
    let steps = 0;
    let farting = false;
    this.crewCd = Math.max(0, this.crewCd - dt);
    while (this.predAcc >= DT && steps < 5) {
      this.predAcc -= DT;
      steps++;
      const ctl = readInput(this.camYaw);
      if (this.selfBody.stun > 0) ctl.mag *= 0.2;
      const canMove = playing && self?.alive !== false && !self?.finished;
      send({
        t: 'input',
        ax: ctl.ax,
        az: ctl.az,
        mag: canMove ? ctl.mag : 0,
        fart: canMove ? ctl.fart : false,
        seq: this.seq++,
      });
      if (this.crewMode) {
        // The crew tub is authoritative: only the rider's aim is local, so the
        // nozzle still feels instant while the shared hull stays in sync.
        if (canMove && ctl.mag > 0.06) {
          const dir = Math.atan2(ctl.az, ctl.ax);
          this.selfBody.facing = turnToward(this.selfBody.facing, dir, PHYS.TURN_RATE * DT * (0.75 + ctl.mag * 0.25));
        }
        if (canMove && ctl.fart && this.crewCd <= 0) {
          this.crewCd = PHYS.FART_COOLDOWN;
          farting = true;
          matchStats.farts++;
          this.localFart(2);
        }
        continue;
      }
      const res = stepBody(
        this.selfBody,
        canMove ? ctl : { ax: 0, az: 0, mag: 0, fart: false },
        DT,
        { canControl: !!canMove },
      );
      if (res.farted) {
        farting = true;
        matchStats.farts++;
        this.localFart(res.tier);
      }
      // boost pads locally so the predicted tub does not fight the server
      this.padCd = Math.max(0, this.padCd - DT);
      if (canMove && this.padCd <= 0 && this.map.boostPads) {
        for (const pad of this.map.boostPads) {
          if (Math.hypot(this.selfBody.x - pad.x, this.selfBody.z - pad.z) < pad.r + 0.5) {
            this.selfBody.vx += Math.cos(pad.f) * pad.strength;
            this.selfBody.vz += Math.sin(pad.f) * pad.strength;
            this.padCd = 0.85;
            break;
          }
        }
      }
    }
    if (farting) this.finishLocalFart();

    // crew: follow the authoritative shared hull
    if (this.crewMode) {
      const hull = this.samplePlayers().find((p) => p.id === this.myId);
      if (hull) {
        const k = 1 - Math.exp(-16 * dt);
        this.selfBody.x += (hull.x - this.selfBody.x) * k;
        this.selfBody.z += (hull.z - this.selfBody.z) * k;
        this.selfBody.vx += (hull.vx - this.selfBody.vx) * k;
        this.selfBody.vz += (hull.vz - this.selfBody.vz) * k;
        this.selfBody.heading = hull.f;
        this.selfBody.y = hull.y;
      }
    }

    const speed = Math.hypot(this.selfBody.vx, this.selfBody.vz);
    matchStats.topSpeed = Math.max(matchStats.topSpeed, speed);
    matchStats.distance += speed * dt;
    if (this.selfBody.y > 0.3) matchStats.airborne += dt;

    // ---- interpolate remote players --------------------------------
    const players = this.samplePlayers();
    const localCharging = false;

    // ---- camera ----------------------------------------------------
    const yawTarget = self?.f ?? this.selfBody.heading;
    const sens = (this.settings.cameraSens - 1) / 9;
    this.camYaw += angleDelta(this.camYaw, yawTarget) * Math.min(1, dt * (2.2 + sens * 7));
    if (this.stage.tubs.has(this.myId)) {
      // nothing; tub position comes from prediction below
    }
    this.intro = Math.max(0, this.intro - dt * 0.55);
    const back = 8.9 + speed * 0.11 + this.intro * 5.5;
    const height = 4.5 + speed * 0.05 + this.intro * 2.6;
    const desiredX = this.selfBody.x - Math.cos(this.camYaw) * back;
    const desiredZ = this.selfBody.z - Math.sin(this.camYaw) * back;
    const desiredY = Math.max(2.2, this.selfBody.y + height);
    const k = 1 - Math.exp(-7.5 * dt);
    this.camPos.x += (desiredX - this.camPos.x) * k;
    this.camPos.y += (desiredY - this.camPos.y) * k * 0.85;
    this.camPos.z += (desiredZ - this.camPos.z) * k;
    this.stage.camera.position.copy(this.camPos);
    if (this.settings.shake) {
      this.shake *= Math.exp(-6 * dt);
      if (this.shake > 0.01) {
        this.stage.camera.position.x += (Math.random() - 0.5) * this.shake * 0.9;
        this.stage.camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
        this.stage.camera.position.z += (Math.random() - 0.5) * this.shake * 0.9;
      }
    }
    const lookX = this.selfBody.x + this.selfBody.vx * 0.11;
    const lookZ = this.selfBody.z + this.selfBody.vz * 0.11;
    const lookK = 1 - Math.exp(-10 * dt);
    this.lookSmooth.x += (lookX - this.lookSmooth.x) * lookK;
    this.lookSmooth.y += (this.selfBody.y + 1.4 - this.lookSmooth.y) * lookK;
    this.lookSmooth.z += (lookZ - this.lookSmooth.z) * lookK;
    this.stage.camera.lookAt(this.lookSmooth);
    const fovTarget = 61 + Math.min(14, speed * 0.55) + this.intro * 6;
    this.stage.camera.fov += (fovTarget - this.stage.camera.fov) * Math.min(1, dt * 4);
    this.stage.camera.updateProjectionMatrix();

    // ---- world & actors -------------------------------------------
    const nextCp = self ? self.cp : 0;
    this.stage.world?.update(dt, this.elapsed, {
      arenaR: latest?.arenaR ?? 0,
      tiles: latest?.tiles ?? null,
      nextCp,
      myId: this.myId,
    });
    this.stage.updateBall(latest?.ball ?? null, dt);
    this.stage.setStick(stick.x, -stick.y);
    this.stage.syncPlayers(
      players.length ? players : self ? [self] : [],
      this.myId,
      {
        x: this.selfBody.x,
        z: this.selfBody.z,
        y: this.selfBody.y,
        f: self?.f ?? this.selfBody.heading,
        vx: this.selfBody.vx,
        vz: this.selfBody.vz,
        aim: this.selfBody.facing,
      },
      localCharging,
      dt,
      this.elapsed,
      latest?.phase === 'over',
      this.crewMode,
    );
    this.stage.fx.update(dt);

    // ---- trails and charge effects --------------------------------
    const selfView = this.stage.tubs.get(this.myId);
    const myCosmetic = self?.cosmetic;
    if (myCosmetic && speed > 4.5) {
      const trail = findTrail(myCosmetic.trail);
      const shape = trail.kind === 'stars' ? 'star' : trail.kind === 'confetti' ? 'square' : 'soft';
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.045;
        const color = trail.kind === 'rainbow' ? `hsl(${(this.elapsed * 90) % 360} 100% 70%)` : Math.random() > 0.5 ? trail.color : trail.color2;
        this.stage.fx.trail(
          this.selfBody.x - Math.cos(this.selfBody.facing) * 0.9,
          0.15 + Math.random() * 0.2,
          this.selfBody.z - Math.sin(this.selfBody.facing) * 0.9,
          color,
          0.28 + Math.random() * 0.2,
          shape,
        );
      }
    }
    // ball trail
    if (latest?.ball) {
      const bs = Math.hypot(latest.ball.vx, latest.ball.vz);
      this.ballTailTimer -= dt;
      if (bs > 9 && this.ballTailTimer <= 0) {
        this.ballTailTimer = 0.05;
        this.stage.fx.puff({
          x: latest.ball.x,
          y: BALL.RADIUS,
          z: latest.ball.z,
          color: '#ffffff',
          size: 0.6,
          life: 0.35,
          vx: 0,
          vy: 0.4,
          vz: 0,
          grow: 1.4,
          opacity: 0.4,
        });
      }
    }

    // ---- hud (throttled: React does not need 60 updates a second) ----
    this.hudAcc += dt;
    if (latest && this.hudAcc >= 0.06) {
      this.hudAcc = 0;
      this.updateHud(latest, players, speed);
    }
    this.stage.render(dt);
  }

  private localFart(tier: number) {
    const self = this.snapPlayer(this.myId);
    const cosmetic = self?.cosmetic ?? { tub: 'classic', hat: 'none', trail: 'bubbles', fart: 'classic', pose: 'bounce' };
    const fartDef = findFart(cosmetic.fart);
    this.stage.fx.fart(this.selfBody.x, this.selfBody.y + 0.2, this.selfBody.z, this.selfBody.facing, tier, {
      color: fartDef.color,
      color2: fartDef.color2,
      kind: fartDef.kind,
    });
    this.stage.fx.ring(
      this.selfBody.x - Math.cos(this.selfBody.facing) * 1.1,
      0.08,
      this.selfBody.z - Math.sin(this.selfBody.facing) * 1.1,
      fartDef.color2,
      0.7,
      3,
      0.35,
      0.5,
    );
    if (this.settings.shake) this.shake = Math.min(0.7, this.shake + 0.07 + tier * 0.035);
    audio.play('fart', { tier, style: fartDef.kind as never });
  }

  private finishLocalFart() {
    const view = this.stage.tubs.get(this.myId);
    view?.pop(2);
  }

  private samplePlayers(): PlayerSnapshot[] {
    if (!this.snaps.length) return [];
    const renderAt = performance.now() - 80;
    let a = this.snaps[0];
    let b = this.snaps[this.snaps.length - 1];
    for (let i = this.snaps.length - 1; i > 0; i--) {
      if (this.snaps[i - 1].at <= renderAt) {
        a = this.snaps[i - 1];
        b = this.snaps[i];
        break;
      }
    }
    const span = b.at - a.at;
    const k = span > 1 ? clamp((renderAt - a.at) / span, 0, 1) : 1;
    if (a === b) return b.snap.players;
    return b.snap.players.map((pb) => {
      const pa = a.snap.players.find((x) => x.id === pb.id);
      if (!pa) return pb;
      return {
        ...pb,
        x: pa.x + (pb.x - pa.x) * k,
        z: pa.z + (pb.z - pa.z) * k,
        y: pa.y + (pb.y - pa.y) * k,
        f: pa.f + angleDelta(pa.f, pb.f) * k,
      };
    });
  }

  private updateHud(latest: Snapshot, players: PlayerSnapshot[], speed: number) {
    const self = latest.players.find((p) => p.id === this.myId) ?? null;
    const order = latest.standings ?? latest.players.map((p) => p.id);
    const placeOf = (id: string) => order.indexOf(id) + 1;
    const hudPlayers: HudPlayer[] = latest.players.map((p) => ({
      id: p.id,
      name: p.name,
      bot: p.bot,
      team: p.team,
      alive: p.alive,
      finished: p.finished,
      lap: p.lap,
      cp: p.cp,
      score: p.score,
      place: placeOf(p.id),
      self: p.id === this.myId,
      x: p.x,
      z: p.z,
    }));
    const leaderId = order[0];
    const leader = latest.players.find((p) => p.id === leaderId);
    const pos = { x: this.selfBody.x, z: this.selfBody.z };
    const track = this.map.track;
    let nextCpAngle = 0;
    let nextCpDist = 0;
    if (track) {
      const cp = track.checkpoints[(self?.cp ?? 0) % track.checkpoints.length];
      const dx = cp.x - pos.x;
      const dz = cp.z - pos.z;
      nextCpDist = Math.hypot(dx, dz);
      const world = Math.atan2(dz, dx);
      nextCpAngle = Math.atan2(Math.sin(world - this.camYaw), Math.cos(world - this.camYaw));
    }
    const offTrack = !!track && distToTrack(this.map, pos.x, pos.z) > track.width * 0.56 + 1.0;
    this.hud = {
      mode: this.mode,
      mapId: this.map.id,
      phase: latest.phase,
      countdown: latest.countdown,
      timer: latest.timer,
      scores: latest.scores,
      players: hudPlayers,
      self: hudPlayers.find((p) => p.self) ?? null,
      speed,
      fartCd: this.crewMode ? clamp(this.crewCd / PHYS.FART_COOLDOWN, 0, 1) : clamp(this.selfBody.cooldown / PHYS.FART_COOLDOWN, 0, 1),
      fartReady: (this.crewMode ? this.crewCd <= 0.001 : this.selfBody.cooldown <= 0.001) && (self?.alive ?? true),
      alive: self ? self.alive : true,
      totalCp: this.map.track?.checkpoints.length ?? 0,
      nextCp: self?.cp ?? 0,
      arenaR: latest.arenaR ?? 0,
      leaderName: leader?.name ?? '',
      nextCpAngle,
      nextCpDist,
      offTrack,
      crewCp: latest.crew?.cp ?? 0,
      crewTotal: latest.crew?.totalCp ?? 0,
      crewFinished: latest.crew?.finished ?? false,
      crewSync: latest.crew?.sync ?? 0,
      crewMates: Math.max(0, hudPlayers.length - 1),
    };
    void players;
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.unsub();
    this.stage.dispose();
    resetInput();
  }
}
