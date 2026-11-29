import { useEffect, useState } from 'react';
import { MODE_INFO, MODES, type ModeId } from '../../shared/constants';
import { getMap, mapsForMode } from '../../shared/maps';
import { send } from '../net';
import { offlineBuild } from '../platform';
import { startPractice } from '../local';
import { setState, useApp, useAppState, toast } from '../store';
import { BackBar, Btn, ModeBadge, Screen, Toggle } from './Shared';

export function PlayScreen() {
  const { mode, rooms, connected, profile } = useAppState();
  const [tab, setTab] = useState<'public' | 'private'>('public');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    send({ t: 'listRooms' });
    const iv = window.setInterval(() => send({ t: 'listRooms' }), 3000);
    return () => window.clearInterval(iv);
  }, []);

  const pickMode = (m: ModeId) => {
    setState({ mode: m });
  };

  const filtered = rooms.filter((r) => r.mode === mode && !r.inMatch);
  const anyRooms = rooms.filter((r) => !r.inMatch);

  const quick = () => {
    setBusy(true);
    send({ t: 'quickplay', mode });
    window.setTimeout(() => setBusy(false), 2500);
  };

  return (
    <Screen>
      <BackBar title="Play" onBack={() => setState({ screen: 'menu' })} right={<span className="hint">{connected ? '🟢 Online' : offlineBuild ? '📴 Offline build' : '🟠 Connecting…'}</span>} />

      <div className="mode-select">
        {MODES.map((m) => {
          const info = MODE_INFO[m];
          const active = mode === m;
          return (
            <button
              key={m}
              className={`mode-card ${active ? 'active' : ''}`}
              style={{ ['--accent' as string]: info.accent }}
              onClick={() => pickMode(m)}
            >
              <span className="mode-icon">{info.icon}</span>
              <strong>{info.name}</strong>
              <small>{info.tagline}</small>
            </button>
          );
        })}
      </div>

      <div className="mode-detail">
        <div>
          <h3>{MODE_INFO[mode].name}</h3>
          <p>{MODE_INFO[mode].rules}</p>
        </div>
        <div className="map-line">
          {mapsForMode(mode).map((m) => (
            <span key={m.id} className="mini-chip">
              {m.name}
            </span>
          ))}
        </div>
      </div>

      <Btn size="xl" className="quick-btn" onClick={quick} disabled={!connected || busy} icon="⚡">
        Quick Match
      </Btn>

      <div className="practice-card">
        <div>
          <strong>Play vs Bots</strong>
          <small>Works offline — you against five bot tubs, no server needed.</small>
        </div>
        <Btn variant="secondary" onClick={() => startPractice(mode)} icon="🤖">
          Solo
        </Btn>
      </div>

      <div className="tab-row">
        <button className={`tab ${tab === 'public' ? 'active' : ''}`} onClick={() => setTab('public')}>
          Lobbies
        </button>
        <button className={`tab ${tab === 'private' ? 'active' : ''}`} onClick={() => setTab('private')}>
          Private Room
        </button>
      </div>

      {tab === 'public' ? (
        <div className="room-list">
          {filtered.length === 0 && (
            <div className="empty-card">
              <span>🫧</span>
              <p>No {MODE_INFO[mode].name} rooms open right now. Quick Match will make one and fill it with bots.</p>
            </div>
          )}
          {filtered.map((r) => (
            <button
              key={r.id}
              className="room-row"
              onClick={() => {
                send({ t: 'joinRoom', roomId: r.id });
              }}
            >
              <div className="room-avatar">{MODE_INFO[r.mode].icon}</div>
              <div className="room-info">
                <strong>{r.name}</strong>
                <small>
                  {getMap(r.mapId).name} · {r.players}/{r.max} bathers
                </small>
              </div>
              <ModeBadge icon={MODE_INFO[r.mode].icon} name={MODE_INFO[r.mode].name} accent={MODE_INFO[r.mode].accent} />
              <span className="join-arrow">→</span>
            </button>
          ))}
          {anyRooms.length > filtered.length && (
            <p className="hint center">Other modes are looking for bathers too — switch mode above.</p>
          )}
        </div>
      ) : (
        <div className="private-box">
          <label className="field">
            <span>Join with a code</span>
            <div className="inline-field">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                placeholder="ABCDE"
                autoCapitalize="characters"
                inputMode="text"
              />
              <Btn
                onClick={() => {
                  if (code.length < 5) {
                    toast('Codes are 5 characters', 'bad');
                    return;
                  }
                  send({ t: 'joinRoom', code });
                }}
              >
                Join
              </Btn>
            </div>
          </label>
          <div className="divider">
            <span>or host your own</span>
          </div>
          <label className="field">
            <span>Room name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${profile.name}'s tub party`} maxLength={28} />
          </label>
          <Toggle on={isPrivate} onChange={setIsPrivate} label="Private room" hint="Only joinable with the code" />
          <Btn
            variant="secondary"
            size="lg"
            onClick={() => {
              send({
                t: 'createRoom',
                name: name.trim() || `${profile.name}'s tub party`,
                isPrivate,
                mode,
                mapId: mapsForMode(mode)[0].id,
              });
            }}
          >
            Create {isPrivate ? 'Private' : 'Public'} Room
          </Btn>
        </div>
      )}
      <p className="hint center">Fun fact: you can win a race without ever touching the joystick. Good luck with that.</p>
    </Screen>
  );
}
