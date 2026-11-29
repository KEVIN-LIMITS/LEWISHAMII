import { useEffect, useRef, useState } from 'react';
import { MODE_INFO, MODE_PLAYERS, MODES, type ModeId } from '../../shared/constants';
import { getMap, mapsForMode } from '../../shared/maps';
import { send, leaveRoom } from '../net';
import { setState, useApp, useAppState, toast } from '../store';
import { Btn, Screen, Toggle, TubArt } from './Shared';
import { audio } from '../audio';

export function LobbyScreen() {
  const room = useApp((s) => s.room);
  const myId = useApp((s) => s.myId);
  const profile = useApp((s) => s.profile);
  const [chat, setChat] = useState('');
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room?.chat.length]);

  if (!room) {
    return (
      <Screen>
        <div className="empty-card">
          <span>🛁</span>
          <p>You are not in a room.</p>
          <Btn onClick={() => setState({ screen: 'play' })}>Find a match</Btn>
        </div>
      </Screen>
    );
  }

  const me = room.players.find((p) => p.id === myId);
  const isHost = room.hostId === myId;
  const humans = room.players.filter((p) => !p.bot);
  const ready = humans.filter((p) => p.ready).length;
  const maps = mapsForMode(room.mode);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      toast('Room code copied', 'good');
    } catch {
      toast(`Code: ${room.code}`, 'info');
    }
    audio.play('click');
  };

  const setMode = (m: ModeId) => {
    if (!isHost) return;
    send({ t: 'setMode', mode: m, mapId: mapsForMode(m)[0].id });
  };

  return (
    <Screen className="lobby-screen">
      <div className="lobby-head">
        <button className="round back" onClick={() => leaveRoom()} aria-label="Leave">
          ←
        </button>
        <div className="lobby-title">
          <h2 className="room-title-input">{room.name}</h2>
          <div className="lobby-sub">
            <span>{MODE_INFO[room.mode].name}</span>
            <span>·</span>
            <span>{getMap(room.mapId).name}</span>
            <span>·</span>
            <span>{humans.length} human{humans.length === 1 ? '' : 's'}</span>
          </div>
        </div>
        <button className="code-chip" onClick={copyCode}>
          <span>CODE</span>
          <strong>{room.code}</strong>
        </button>
      </div>

      <div className="lobby-body">
        <div className="lobby-players">
          {room.players.map((p, i) => (
            <div key={p.id} className={`lobby-player ${p.id === myId ? 'me' : ''} ${p.bot ? 'bot' : ''}`}>
              <TubArt cosmetic={p.cosmetic} size={54} />
              <div className="lp-info">
                <strong>
                  {p.name}
                  {p.id === room.hostId && <span className="crown">👑</span>}
                </strong>
                <small>
                  {p.bot ? 'Companion bot' : p.id === myId ? 'You' : room.mode === 'football' ? (i % 2 === 0 ? 'Team Suds' : 'Team Scum') : 'Bather'}
                </small>
              </div>
              <span className={`ready-dot ${p.bot || p.ready ? 'on' : ''}`}>{p.bot ? 'AUTO' : p.ready ? 'READY' : 'WAIT'}</span>
              {isHost && p.id !== myId && (
                <button
                  className="kick"
                  aria-label="Remove"
                  onClick={() => {
                    audio.play('click');
                    send({ t: 'kick', id: p.id });
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {Array.from({ length: Math.max(0, MODE_PLAYERS[room.mode] - room.players.length) }).map((_, i) => (
            <div className="lobby-player empty" key={'e' + i}>
              <div className="empty-slot">+</div>
              <div className="lp-info">
                <strong>Open tub</strong>
                <small>Waiting for a bather</small>
              </div>
            </div>
          ))}
        </div>

        <div className="lobby-side">
          <div className="panel">
            <h4>Mode</h4>
            <div className="chip-row">
              {MODES.map((m) => (
                <button
                  key={m}
                  className={`chip ${room.mode === m ? 'on' : ''}`}
                  disabled={!isHost}
                  onClick={() => setMode(m)}
                >
                  {MODE_INFO[m].icon} {MODE_INFO[m].name}
                </button>
              ))}
            </div>
            <h4>Map</h4>
            <div className="chip-row">
              {maps.map((m) => (
                <button
                  key={m.id}
                  className={`chip ${room.mapId === m.id ? 'on' : ''}`}
                  disabled={!isHost}
                  onClick={() => send({ t: 'setMode', mode: room.mode, mapId: m.id })}
                >
                  {m.name}
                </button>
              ))}
            </div>
            {isHost && (
              <>
                <Toggle on={room.botFill} onChange={(v) => send({ t: 'setBotFill', on: v })} label="Fill with bots" hint="A full tub is a happy tub" />
                <div className="two-btns">
                  <Btn variant="ghost" size="sm" onClick={() => send({ t: 'addBot' })}>
                    + Add Bot
                  </Btn>
                  <Btn variant="ghost" size="sm" onClick={copyCode}>
                    🔗 Invite
                  </Btn>
                </div>
              </>
            )}
          </div>

          <div className="panel chat-panel">
            <h4>Lobby chat</h4>
            <div className="chat-log">
              {room.chat.length === 0 && <p className="hint">Say hi. Or don't.</p>}
              {room.chat.map((c, i) => (
                <div className="chat-line" key={i}>
                  <strong>{c.name}</strong> {c.text}
                </div>
              ))}
              <div ref={chatEnd} />
            </div>
            <form
              className="chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!chat.trim()) return;
                send({ t: 'chat', text: chat.trim() });
                setChat('');
              }}
            >
              <input value={chat} onChange={(e) => setChat(e.target.value)} placeholder="Message…" maxLength={80} />
              <Btn size="sm" onClick={() => {}}>Send</Btn>
            </form>
          </div>
        </div>
      </div>

      <div className="lobby-actions">
        <div className="lobby-status">
          {humans.length < 1 ? 'Waiting for bathers…' : `${ready}/${humans.length} ready`}
          {isHost ? ' · You are the host' : ''}
        </div>
        {isHost ? (
          <Btn size="lg" onClick={() => send({ t: 'start' })} icon="🏁">
            Start Match
          </Btn>
        ) : (
          <Btn size="lg" variant={me?.ready ? 'ghost' : 'primary'} onClick={() => send({ t: 'ready', ready: !me?.ready })}>
            {me?.ready ? 'Not Ready' : "I'm Ready"}
          </Btn>
        )}
      </div>
      <p className="hint center">Matches start automatically when everyone is ready — or when the host gets impatient.</p>
    </Screen>
  );
}
