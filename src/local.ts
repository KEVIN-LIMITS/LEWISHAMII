/**
 * Offline match: runs the same shared simulation and bot AI the server uses,
 * directly in the client. Used by the packaged mobile app (and by the
 * "Play vs Bots" button anywhere) so the game is playable without a server.
 */
import { DT, SNAPSHOT_MS, type ModeId } from '../shared/constants';
import { mapsForMode } from '../shared/maps';
import {
  computeResults,
  createMatch,
  makeSnapshotPayload,
  stepMatch,
  type Entrant,
  type MatchState,
} from '../shared/match';
import { FARTS, HATS, TRAILS, TUBS } from '../shared/cosmetics';
import type { ClientMsg, Cosmetic, ResultsPayload } from '../shared/types';
import { BOT_NAMES, botControl, resetBrains } from '../server/bots';
import { getState, setState } from './store';
import { receiveLocal, setLocalHandler, socketOpen } from './net';

const FILL: Record<ModeId, number> = { race: 6, football: 4, sumo: 6, survival: 5, crew: 4 };
const MY_ID = 'you';

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function botCosmetic(): Cosmetic {
  return {
    tub: pick(TUBS).id,
    hat: pick(['none', 'none', 'duck', 'cap', 'shark', 'tophat', 'antenna']),
    trail: pick(TRAILS).id,
    fart: pick(FARTS).id,
    pose: 'bounce',
  };
}

type Session = {
  match: MatchState;
  tick: number;
  last: number;
  acc: number;
  snapAt: number;
  endedAt: number;
  resultsSent: boolean;
  timer: number;
};

let session: Session | null = null;

export function practiceActive() {
  return !!session;
}

export function startPractice(mode: ModeId, mapId?: string) {
  stopPractice();
  resetBrains();
  const profile = getState().profile;
  const map = mapsForMode(mode).some((m) => m.id === mapId) ? mapId! : mapsForMode(mode)[0].id;
  const total = FILL[mode];
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);

  const entrants: Entrant[] = [
    { id: MY_ID, name: profile.name, bot: false, team: 0, cosmetic: profile.cosmetic },
  ];
  for (let i = 1; i < total; i++) {
    entrants.push({
      id: `bot_${i}`,
      name: names[i % names.length],
      bot: true,
      team: 0,
      cosmetic: botCosmetic(),
    });
  }

  const match = createMatch(mode, map, entrants);
  const now = performance.now();
  session = {
    match,
    tick: 0,
    last: now,
    acc: 0,
    snapAt: now,
    endedAt: 0,
    resultsSent: false,
    timer: window.setInterval(tickLoop, 33),
  };
  setLocalHandler(handleLocalMessage);
  setState({ myId: MY_ID, connected: true, results: null, room: null });
  receiveLocal({
    t: 'matchStart',
    info: { type: 'match', mode, mapId: map, teamSize: Math.ceil(total / 2) },
    players: entrants.map((e) => ({
      id: e.id,
      name: e.name,
      ready: true,
      bot: e.bot,
      host: e.id === MY_ID,
      cosmetic: e.cosmetic,
      team: e.team,
    })),
    serverTime: Date.now(),
  });
}

export function stopPractice() {
  if (session) {
    window.clearInterval(session.timer);
    session = null;
  }
  if (!socketOpen()) setState({ connected: false });
}

function tickLoop() {
  const s = session;
  if (!s) return;
  const now = performance.now();
  s.acc += Math.min(250, now - s.last);
  s.last = now;
  const stepMs = DT * 1000;
  let steps = 0;
  while (s.acc >= stepMs && steps < 5) {
    s.acc -= stepMs;
    steps++;
    if (!s.match.ended) {
      // bots think every other tick, exactly like the server
      if (s.tick % 2 === 0) {
        for (const p of s.match.players) {
          if (p.bot) p.input = botControl(s.match, p, DT * 2);
        }
      }
      stepMatch(s.match, DT);
      s.tick++;
    }
  }
  if (s.match.ended && !s.endedAt) s.endedAt = now;

  if (now - s.snapAt >= SNAPSHOT_MS) {
    s.snapAt = now;
    receiveLocal({ t: 'snap', snap: makeSnapshotPayload(s.match, s.tick) });
    s.match.events.length = 0;
  }

  if (s.endedAt && !s.resultsSent && now - s.endedAt > 900) {
    s.resultsSent = true;
    sendResults(s);
  }
}

function sendResults(s: Session) {
  const m = s.match;
  const rows = computeResults(m);
  const row = rows.find((r) => r.id === MY_ID);
  const place = row?.place ?? rows.length;
  const n = rows.length;
  const xp = Math.round(24 + Math.max(0, n - place) * 9 + (place === 1 ? 26 : 0));
  const coins = Math.round(10 + Math.max(0, n - place) * 5 + (place === 1 ? 30 : 0));
  const goodies: string[] = [];
  if (place === 1) goodies.push('win');
  if (place <= 3) goodies.push('podium');
  if ((m.mode === 'race' || m.mode === 'crew') && m.players.some((p) => p.id === MY_ID && p.finished)) goodies.push('finisher');
  if (m.mode === 'football' && (row?.score ?? 0) > 0) goodies.push('goals');
  if ((m.mode === 'sumo' || m.mode === 'survival') && place === 1) goodies.push('survivor');

  const payload: ResultsPayload = {
    type: 'results',
    mode: m.mode,
    mapId: m.map.id,
    rows,
    you: { id: MY_ID, place, xp, coins, goodies },
  };
  receiveLocal({ t: 'results', results: payload });
}

/** Returns true when the message belonged to the offline match. */
function handleLocalMessage(msg: ClientMsg): boolean {
  const s = session;
  if (!s) return false;
  switch (msg.t) {
    case 'input': {
      const me = s.match.players.find((p) => p.id === MY_ID);
      if (me) {
        me.input = {
          ax: Number.isFinite(msg.ax) ? msg.ax : 0,
          az: Number.isFinite(msg.az) ? msg.az : 0,
          mag: Math.max(0, Math.min(1, Number(msg.mag) || 0)),
          fart: !!msg.fart,
        };
      }
      return true;
    }
    case 'quickplay': {
      startPractice(msg.mode);
      return true;
    }
    case 'leaveRoom': {
      stopPractice();
      receiveLocal({ t: 'left' });
      return true;
    }
    case 'ping': {
      receiveLocal({ t: 'pong', at: msg.at, serverTime: Date.now() });
      return true;
    }
    default:
      return false;
  }
}
