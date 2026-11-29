import { useEffect, useRef, useState } from 'react';
import { MODE_INFO } from '../../shared/constants';
import { formatTime } from '../../shared/match';
import { getMap } from '../../shared/maps';
import { GameController, type Hud } from '../game';
import { leaveRoom } from '../net';
import { setState, useApp } from '../store';
import { setFart, setStick } from '../input';
import { audio } from '../audio';
import { Btn } from './Shared';

function Joystick({ scale, lefty }: { scale: number; lefty: boolean }) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [delta, setDelta] = useState({ x: 0, y: 0 });
  const pid = useRef<number | null>(null);
  const R = 58 * scale;

  const down = (e: React.PointerEvent) => {
    if (pid.current !== null) return;
    pid.current = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const rect = zoneRef.current!.getBoundingClientRect();
    setOrigin({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    setDelta({ x: 0, y: 0 });
    setStick(0, 0, true);
  };
  const move = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId || !origin) return;
    const rect = zoneRef.current!.getBoundingClientRect();
    let dx = e.clientX - rect.left - origin.x;
    let dy = e.clientY - rect.top - origin.y;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    setDelta({ x: dx, y: dy });
    setStick(dx / R, dy / R, true);
  };
  const up = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId) return;
    pid.current = null;
    setOrigin(null);
    setDelta({ x: 0, y: 0 });
    setStick(0, 0, false);
  };

  return (
    <div
      ref={zoneRef}
      className={`joy-zone ${lefty ? 'right' : 'left'}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div
        className={`joy-base ${origin ? 'active' : ''}`}
        style={
          origin
            ? { left: origin.x, top: origin.y, width: R * 2.3, height: R * 2.3 }
            : { width: R * 2.3, height: R * 2.3 }
        }
      >
        <div className="joy-cross" />
        <div className="joy-knob" style={{ transform: `translate(${delta.x}px, ${delta.y}px)` }} />
      </div>
    </div>
  );
}

function FartButton({ cooldown, scale, lefty }: { cooldown: number; scale: number; lefty: boolean }) {
  const [pressed, setPressed] = useState(false);
  const size = 104 * scale;
  const ready = cooldown <= 0.02;
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setPressed(true);
    setFart(true);
    audio.init();
  };
  const up = () => {
    setPressed(false);
    setFart(false);
  };
  return (
    <div className={`fart-wrap ${lefty ? 'left' : 'right'}`}>
      <button
        className={`fart-btn ${pressed ? 'pressed' : ''} ${ready ? 'ready' : 'cooling'}`}
        style={{ width: size, height: size }}
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => pressed && up()}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Fart"
      >
        <span className="fart-glow" style={{ opacity: ready ? 0.28 : 0.06 }} />
        <span className="fart-emoji">💨</span>
        <span className="fart-label">FART</span>
        <span
          className="charge-ring"
          style={{
            background: `conic-gradient(#ffcf3f ${Math.round((1 - cooldown) * 360)}deg, rgba(255,255,255,0.14) 0deg)`,
          }}
        />
      </button>
      <div className="fart-caption">{ready ? 'tap to blast' : 'recharging…'}</div>
    </div>
  );
}

function Minimap({ hud }: { hud: Hud }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width;
    const h = canvas.height;
    const map = getMap(hud.mapId);
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(14,9,30,0.55)';
    g.beginPath();
    g.roundRect(0, 0, w, h, 14);
    g.fill();
    const extent = map.arena.type === 'circle' ? map.arena.r * 2.3 : Math.max(map.arena.w, map.arena.h) * 1.05;
    const s = (Math.min(w, h) - 16) / extent;
    const cx = w / 2;
    const cy = h / 2;
    const px = (x: number) => cx + x * s;
    const py = (z: number) => cy + z * s;
    if (map.arena.type === 'circle') {
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, map.arena.r * s, 0, Math.PI * 2);
      g.stroke();
      if (hud.mode === 'sumo' && hud.arenaR) {
        g.strokeStyle = MODE_INFO.sumo.accent;
        g.beginPath();
        g.arc(cx, cy, hud.arenaR * s, 0, Math.PI * 2);
        g.stroke();
      }
    } else if (map.mode === 'football') {
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 2;
      const a = map.arena;
      g.strokeRect(px(-a.w / 2), py(-a.h / 2), a.w * s, a.h * s);
      g.beginPath();
      g.moveTo(cx, py(-a.h / 2));
      g.lineTo(cx, py(a.h / 2));
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 5.4 * s, 0, Math.PI * 2);
      g.stroke();
      for (const goal of map.goals ?? []) {
        g.fillStyle = goal.team === 0 ? '#5b9bff' : '#ff6b8a';
        g.fillRect(px(goal.x) - 1.5, py(-goal.width / 2), 3, goal.width * s);
      }
    }
    if (map.track) {
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = Math.max(4, map.track.width * s);
      g.lineJoin = 'round';
      g.beginPath();
      map.track.center.forEach((p, i) => {
        if (i === 0) g.moveTo(px(p[0]), py(p[1]));
        else g.lineTo(px(p[0]), py(p[1]));
      });
      g.closePath();
      g.stroke();
      g.fillStyle = 'rgba(255,207,63,0.9)';
      const cp = map.track.checkpoints[hud.nextCp % map.track.checkpoints.length];
      if (cp) {
        g.beginPath();
        g.arc(px(cp.x), py(cp.z), 3.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (map.mode === 'survival' && hud.mode === 'survival') {
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      const a = map.arena;
      if (a.type === 'rect') g.strokeRect(px(-a.w / 2), py(-a.h / 2), a.w * s, a.h * s);
    }
    for (const p of hud.players) {
      if (!p.alive) continue;
      if (hud.mode === 'crew' && !p.self) continue;
      g.beginPath();
      g.arc(px(p.x), py(p.z), p.self ? 4.2 : 3, 0, Math.PI * 2);
      if (p.self) {
        g.fillStyle = '#ffffff';
        g.fill();
        g.strokeStyle = '#ffcf3f';
        g.lineWidth = 2;
        g.stroke();
      } else {
        g.fillStyle = hud.mode === 'football' ? (p.team === 0 ? '#5b9bff' : '#ff6b8a') : 'rgba(255,255,255,0.7)';
        g.fill();
      }
    }
  }, [hud]);
  return <canvas ref={ref} width={150} height={150} className="minimap" />;
}

export function GameView() {
  const match = useApp((s) => s.match);
  const myId = useApp((s) => s.myId);
  const settings = useApp((s) => s.profile.settings);
  const profile = useApp((s) => s.profile);
  const room = useApp((s) => s.room);
  const ping = useApp((s) => s.ping);
  const containerRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [intro, setIntro] = useState(true);
  const [paused, setPaused] = useState(false);
  const [goFlash, setGoFlash] = useState(false);

  useEffect(() => {
    if (!containerRef.current || !match || !myId) return;
    const c = new GameController(containerRef.current, match.mode, match.mapId, myId, settings);
    controllerRef.current = c;
    const iv = window.setInterval(() => setHud({ ...c.hud }), 110);
    const t = window.setTimeout(() => setIntro(false), 1400);
    audio.setVolumes(settings.sfx, settings.music);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(t);
      c.destroy();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.mode, match?.mapId, myId]);

  const phase = hud?.phase ?? 'countdown';
  useEffect(() => {
    if (phase === 'playing') {
      setGoFlash(true);
      const t = window.setTimeout(() => setGoFlash(false), 900);
      return () => window.clearTimeout(t);
    }
  }, [phase]);

  const self = hud?.self ?? null;
  const controllable = phase === 'playing' && !!self?.alive && !self?.finished && !paused;
  const map = hud ? getMap(hud.mapId) : null;
  const modeInfo = hud ? MODE_INFO[hud.mode] : MODE_INFO.race;
  const sorted = hud ? [...hud.players].sort((a, b) => a.place - b.place) : [];
  const hudCfg = settings.hud;

  return (
    <div
      className={`game-root joy-${hudCfg.joystick} fart-${hudCfg.fart} pause-${hudCfg.pause} panels-${hudCfg.panels} speed-${hudCfg.speed} perf-${settings.graphics}`}
    >
      <div className="game-canvas" ref={containerRef} />
      <div className="vignette" />

      {intro && (
        <div className="intro-banner">
          <span>{modeInfo.icon}</span>
          <strong>{modeInfo.name}</strong>
          <small>{map?.name}</small>
        </div>
      )}

      <div className="hud-top">
        <button className="round pause-btn" onClick={() => setPaused(true)} aria-label="Pause">
          ❚❚
        </button>
        <div className="hud-center">
          <div className="hud-mode">
            <span>{modeInfo.icon}</span> {modeInfo.name}
            <small>{map?.name}</small>
          </div>
          <div className="hud-timer">{hud ? formatTime(hud.timer) : '—'}</div>
        </div>
        <div className="hud-right">
          <span className={`ping ${ping > 120 ? 'bad' : ping > 60 ? 'mid' : ''}`}>{ping ? `${ping}ms` : '··'}</span>
        </div>
      </div>

      {hud && (
        <div className="hud-mode-panel">
          {hud.mode === 'race' && (
            <div className="race-panel">
              <div className="lap-pill">LAP {Math.min(2, self ? self.lap + 1 : 1)} / 2</div>
              <div className="cp-pill">
                CP {(self?.cp ?? 0) + 1}/{hud.totalCp}
              </div>
              {self?.finished && <div className="finish-pill">FINISHED #{self.place}</div>}
            </div>
          )}
          {hud.mode === 'football' && hud.scores && (
            <div className="score-panel">
              <span className="team-a">SUDS</span>
              <strong>
                {hud.scores[0]} <em>–</em> {hud.scores[1]}
              </strong>
              <span className="team-b">SCUM</span>
            </div>
          )}
          {(hud.mode === 'sumo' || hud.mode === 'survival') && (
            <div className="alive-panel">
              <span>🫧</span> {hud.players.filter((p) => p.alive).length} remaining
            </div>
          )}
          {hud.mode === 'crew' && (
            <div className="crew-panel">
              <div className="crew-crew">
                <span>🛝</span> CREW ×{hud.players.length}
              </div>
              <div className="crew-progress">
                <div className="crew-bar">
                  <div style={{ width: `${hud.crewTotal ? (hud.crewCp / hud.crewTotal) * 100 : 0}%` }} />
                </div>
                <small>
                  GATE {Math.min(hud.crewCp + 1, hud.crewTotal || 1)}/{hud.crewTotal}
                </small>
              </div>
              {hud.crewFinished ? (
                <div className="crew-sync on">FINISHED!</div>
              ) : (
                <div className={`crew-sync ${hud.crewSync > 0 ? 'on' : ''}`}>
                  {hud.crewSync > 0 ? 'CREW BOOST!' : 'fart together'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {hud && (hud.mode === 'race' || hud.mode === 'crew') && !self?.finished && (
        <div className={`compass ${hud.offTrack ? 'off' : ''}`}>
          <div className="compass-ring">
            <span className="compass-arrow" style={{ transform: `rotate(${hud.nextCpAngle}rad)` }}>
              ▲
            </span>
          </div>
          <div className="compass-info">
            <strong>{Math.round(hud.nextCpDist)}m</strong>
            <small>{hud.offTrack ? 'back to track' : 'next gate'}</small>
          </div>
        </div>
      )}

      {hud && (hud.mode === 'race' || hud.mode === 'crew') && <Minimap hud={hud} />}

      {hud && hud.mode !== 'race' && hud.mode !== 'crew' && (
        <div className="standings">
          {sorted.slice(0, 5).map((p) => (
            <div key={p.id} className={`stand-row ${p.self ? 'me' : ''} ${!p.alive ? 'out' : ''}`}>
              <span className="stand-place">{p.place}</span>
              <span className="stand-name">{p.name}</span>
              <span className="stand-value">
                {hud.mode === 'football' ? (p.team === 0 ? 'SUDS' : 'SCUM') : !p.alive ? '💀' : `${Math.round(p.score)}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {hud && hud.mode === 'race' && (
        <div className="standings race-standings">
          {sorted.slice(0, 4).map((p) => (
            <div key={p.id} className={`stand-row ${p.self ? 'me' : ''}`}>
              <span className="stand-place">{p.place}</span>
              <span className="stand-name">{p.name}</span>
              <span className="stand-value">{p.finished ? '🏁' : `L${p.lap + 1}`}</span>
            </div>
          ))}
        </div>
      )}

      {hud && hudCfg.speed !== 'hidden' && (
        <div className="speed-hud">
          <div className="speed-num">
            {Math.round((hud.speed ?? 0) * 3.6)}
            <small>km/h</small>
          </div>
          <div className="speed-bar">
            <div style={{ width: `${Math.min(100, ((hud.speed ?? 0) / 24) * 100)}%` }} />
          </div>
        </div>
      )}

      {hud && self && !self.alive && (
        <div className="elim-overlay">
          <strong>{phase === 'over' ? 'MATCH OVER' : 'SPLASHDOWN!'}</strong>
          <p>{phase === 'over' ? 'Waiting for the results…' : 'You are spectating. Watch the chaos unfold.'}</p>
        </div>
      )}

      {phase === 'countdown' && hud && (
        <div className="countdown">
          <div className="cd-number" key={Math.ceil(hud.countdown)}>
            {Math.ceil(hud.countdown) > 0 ? Math.ceil(hud.countdown) : 'GO!'}
          </div>
          <p>Stick moves your bather around the tub · FART is the only engine</p>
        </div>
      )}
      {goFlash && phase === 'playing' && <div className="go-flash">GO!</div>}

      <div className={`controls ${controllable ? '' : 'disabled'}`}>
        <Joystick scale={settings.joystick} lefty={hudCfg.joystick === 'right'} />
        <FartButton cooldown={hud?.fartCd ?? 0} scale={settings.fartButton} lefty={hudCfg.fart === 'left'} />
      </div>

      <div className="desktop-hint">WASD / arrows aim the rider · SPACE to fart</div>

      {paused && (
        <div className="pause-overlay">
          <div className="pause-card">
            <h3>Paused</h3>
            <p className="hint">The bubbles keep moving — you are still in the match.</p>
            <label className="field">
              <span>Sound effects</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.settings.sfx}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setState({ profile: { ...profile, settings: { ...profile.settings, sfx: v } } });
                  audio.setVolumes(v, profile.settings.music);
                }}
              />
            </label>
            <label className="field">
              <span>Music</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.settings.music}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setState({ profile: { ...profile, settings: { ...profile.settings, music: v } } });
                  audio.setVolumes(profile.settings.sfx, v);
                  if (v > 0) audio.startMusic();
                  else audio.stopMusic();
                }}
              />
            </label>
            <div className="pause-actions">
              <Btn variant="ghost" onClick={() => setPaused(false)}>
                Resume
              </Btn>
              <Btn
                variant="danger"
                onClick={() => {
                  audio.play('click');
                  setPaused(false);
                  leaveRoom();
                }}
              >
                Leave Match
              </Btn>
            </div>
            {room && <p className="hint center">Room {room.code}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
