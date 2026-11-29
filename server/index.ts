import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { DT, MODE_PLAYERS, MODES, SNAPSHOT_MS, type ModeId } from '../shared/constants';
import { MAPS, getMap, mapsForMode } from '../shared/maps';
import {
  computeResults,
  createMatch,
  makeSnapshotPayload,
  stepMatch,
  type MatchState,
} from '../shared/match';
import { botControl, BOT_NAMES } from './bots';
import {
  DEFAULT_COSMETIC,
  type ClientMsg,
  type Cosmetic,
  type LobbyPlayer,
  type ResultsPayload,
  type RoomState,
  type RoomSummary,
  type ServerMsg,
} from '../shared/types';
import { findFart, findHat, findPose, findTrail, findTub } from '../shared/cosmetics';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT ?? 3000);

// ---------------------------------------------------------------- models

type Member = {
  id: string;
  name: string;
  ready: boolean;
  bot: boolean;
  cosmetic: Cosmetic;
  host: boolean;
  connId: string | null;
};

type Room = {
  id: string;
  code: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  mode: ModeId;
  mapId: string;
  botFill: boolean;
  members: Member[];
  match: MatchState | null;
  matchTick: number;
  lastSnap: number;
  endedAt: number;
  resultsSent: boolean;
  autoAt: number;
  featured: boolean;
  chat: { id: string; name: string; text: string }[];
};

type Conn = {
  id: string;
  ws: WebSocket;
  name: string;
  cosmetic: Cosmetic;
  roomId: string | null;
  lastInputAt: number;
  msgCount: number;
  msgWindow: number;
};

const conns = new Map<string, Conn>();
const rooms = new Map<string, Room>();

const FILL: Record<ModeId, number> = { race: 6, football: 4, sumo: 6, survival: 5, crew: 4 };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function code() {
  let s = '';
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}
function uid() {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
}
function cleanName(n: unknown) {
  const s = String(n ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 14);
  return s || 'Bather';
}
function cleanCosmetic(c: unknown): Cosmetic {
  const o = (c ?? {}) as Partial<Cosmetic>;
  return {
    tub: findTub(String(o.tub ?? DEFAULT_COSMETIC.tub)).id,
    hat: findHat(String(o.hat ?? DEFAULT_COSMETIC.hat)).id,
    trail: findTrail(String(o.trail ?? DEFAULT_COSMETIC.trail)).id,
    fart: findFart(String(o.fart ?? DEFAULT_COSMETIC.fart)).id,
    pose: findPose(String(o.pose ?? DEFAULT_COSMETIC.pose)).id,
  };
}

// ---------------------------------------------------------------- rooms

function randomRoomNames(mode: ModeId) {
  const map = mapsForMode(mode)[0];
  return `${map.name} Open`;
}

function addBot(room: Room, name?: string): Member {
  const used = new Set(room.members.map((m) => m.name));
  let botName = name ?? '';
  if (!botName) {
    const pool = BOT_NAMES.filter((n) => !used.has(n));
    botName = pool.length ? pool[Math.floor(Math.random() * pool.length)] : `Bot ${room.members.length + 1}`;
  }
  const member: Member = {
    id: 'bot_' + uid(),
    name: botName,
    ready: true,
    bot: true,
    cosmetic: randomBotCosmetic(),
    host: false,
    connId: null,
  };
  room.members.push(member);
  return member;
}

function randomBotCosmetic(): Cosmetic {
  const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    tub: pick(['classic', 'bubblegum', 'copper', 'lava', 'mint', 'goldfish', 'midnight', 'candy', 'royal']),
    hat: pick(['none', 'none', 'duck', 'cap', 'shark', 'tophat', 'antenna']),
    trail: pick(['bubbles', 'smoke', 'sparkle', 'stars', 'confetti']),
    fart: pick(['classic', 'bubbly', 'neon']),
    pose: 'bounce',
  };
}

function createRoom(opts: {
  name: string;
  isPrivate: boolean;
  mode: ModeId;
  mapId: string;
  featured?: boolean;
}): Room {
  const room: Room = {
    id: uid(),
    code: code(),
    name: opts.name.slice(0, 28),
    isPrivate: opts.isPrivate,
    hostId: '',
    mode: opts.mode,
    mapId: mapsForMode(opts.mode).some((m) => m.id === opts.mapId) ? opts.mapId : mapsForMode(opts.mode)[0].id,
    botFill: true,
    members: [],
    match: null,
    matchTick: 0,
    lastSnap: 0,
    endedAt: 0,
    resultsSent: false,
    autoAt: 0,
    featured: !!opts.featured,
    chat: [],
  };
  rooms.set(room.id, room);
  return room;
}

function ensureFeatured() {
  for (const mode of MODES) {
    const existing = [...rooms.values()].find((r) => r.featured && r.mode === mode && !r.match);
    if (!existing) {
      const map = mapsForMode(mode)[0];
      createRoom({
        name: randomRoomNames(mode),
        isPrivate: false,
        mode,
        mapId: map.id,
        featured: true,
      });
    }
  }
}

function toLobby(room: Room): LobbyPlayer[] {
  return room.members.map((m, i) => ({
    id: m.id,
    name: m.name,
    ready: m.ready,
    bot: m.bot,
    host: m.id === room.hostId,
    cosmetic: m.cosmetic,
    team: room.mode === 'football' ? (m.bot ? i % 2 : i % 2) : i % 2,
  }));
}

function roomState(room: Room): RoomState {
  return {
    type: 'room',
    id: room.id,
    code: room.code,
    name: room.name,
    isPrivate: room.isPrivate,
    hostId: room.hostId,
    mode: room.mode,
    mapId: room.mapId,
    botFill: room.botFill,
    players: toLobby(room),
    inMatch: !!room.match,
    chat: room.chat.slice(-12),
  };
}

function send(conn: Conn | undefined, msg: ServerMsg) {
  if (!conn) return;
  if (conn.ws.readyState !== WebSocket.OPEN) return;
  try {
    conn.ws.send(JSON.stringify(msg));
  } catch {
    /* ignore */
  }
}

function broadcastRoom(room: Room) {
  const state = roomState(room);
  for (const m of room.members) {
    if (m.connId) send(conns.get(m.connId), { t: 'room', ...state });
  }
}

function broadcastToast(room: Room, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
  for (const m of room.members) {
    if (m.connId) send(conns.get(m.connId), { t: 'toast', text, tone });
  }
}

function roomSummaries(): RoomSummary[] {
  ensureFeatured();
  return [...rooms.values()]
    .filter((r) => !r.isPrivate)
    .map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      mode: r.mode,
      mapId: r.mapId,
      players: r.members.filter((m) => !m.bot).length,
      max: MODE_PLAYERS[r.mode],
      isPrivate: false,
      inMatch: !!r.match,
    }));
}

function memberOf(room: Room, id: string) {
  return room.members.find((m) => m.id === id);
}

function assignHost(room: Room) {
  const human = room.members.find((m) => !m.bot);
  room.hostId = human ? human.id : '';
  room.members.forEach((m) => (m.host = m.id === room.hostId));
}

function joinRoom(conn: Conn, room: Room): boolean {
  if (conn.roomId === room.id) {
    send(conn, { t: 'room', ...roomState(room) });
    return true;
  }
  if (conn.roomId) leaveRoom(conn, false);
  if (room.match) {
    send(conn, { t: 'toast', text: 'That match is already underway', tone: 'bad' });
    return false;
  }
  if (room.members.length >= MODE_PLAYERS[room.mode]) {
    const botIdx = room.members.findIndex((m) => m.bot);
    if (botIdx >= 0) room.members.splice(botIdx, 1);
    else {
      send(conn, { t: 'toast', text: 'Room is full', tone: 'bad' });
      return false;
    }
  }
  const member: Member = {
    id: conn.id,
    name: conn.name,
    ready: room.featured,
    bot: false,
    cosmetic: conn.cosmetic,
    host: room.members.length === 0,
    connId: conn.id,
  };
  room.members.push(member);
  if (room.members.length === 1 || !room.hostId) assignHost(room);
  conn.roomId = room.id;
  if (room.featured && room.members.some((m) => !m.bot) && !room.autoAt) {
    room.autoAt = Date.now() + 4200;
  }
  broadcastRoom(room);
  return true;
}

function leaveRoom(conn: Conn, notify = true) {
  const roomId = conn.roomId;
  if (!roomId) return;
  const room = rooms.get(roomId);
  conn.roomId = null;
  if (!room) return;
  room.members = room.members.filter((m) => m.connId !== conn.id);
  if (room.match) {
    room.match.players = room.match.players.filter((p) => p.id !== conn.id);
    if (room.match.players.length === 0) room.match = null;
  }
  if (room.members.length === 0) {
    if (!room.featured) rooms.delete(room.id);
    else {
      room.hostId = '';
      room.autoAt = 0;
    }
  } else {
    if (room.hostId === conn.id) assignHost(room);
    broadcastRoom(room);
  }
  if (notify) send(conn, { t: 'left' });
  ensureFeatured();
}

function startMatch(room: Room) {
  if (room.match) return;
  const humans = room.members.filter((m) => !m.bot).length;
  if (humans === 0) return;
  const target = room.botFill ? FILL[room.mode] : Math.max(2, humans);
  let guard = 0;
  while (room.members.length < target && guard++ < 12) addBot(room);
  if (room.mode === 'football' && room.members.length % 2 !== 0 && guard < 12) addBot(room);
  room.members.forEach((m) => (m.ready = true));
  room.autoAt = 0;
  room.match = createMatch(
    room.mode,
    room.mapId,
    room.members.map((m) => ({
      id: m.id,
      name: m.name,
      bot: m.bot,
      team: 0,
      cosmetic: m.cosmetic,
    })),
  );
  room.matchTick = 0;
  room.lastSnap = 0;
  room.endedAt = 0;
  room.resultsSent = false;
  const info = { type: 'match' as const, mode: room.mode, mapId: room.mapId, teamSize: Math.ceil(room.members.length / 2) };
  for (const m of room.members) {
    if (m.connId) {
      send(conns.get(m.connId), {
        t: 'matchStart',
        info,
        players: toLobby(room),
        serverTime: Date.now(),
      });
    }
  }
}

const GOODIE_TAGS = ['win', 'podium', 'finisher', 'goals', 'survivor'];

function sendResults(room: Room) {
  const m = room.match;
  if (!m) return;
  const rows = computeResults(m);
  for (const member of room.members) {
    if (!member.connId) continue;
    const conn = conns.get(member.connId);
    if (!conn) continue;
    const row = rows.find((r) => r.id === member.id);
    const place = row?.place ?? rows.length;
    const n = rows.length;
    const xp = Math.round(24 + Math.max(0, n - place) * 9 + (place === 1 ? 26 : 0));
    const coins = Math.round(10 + Math.max(0, n - place) * 5 + (place === 1 ? 30 : 0));
    const goodies: string[] = [];
    if (place === 1) goodies.push('win');
    if (place <= 3) goodies.push('podium');
    if ((m.mode === 'race' || m.mode === 'crew') && m.players.some((p) => p.id === member.id && p.finished)) goodies.push('finisher');
    if (m.mode === 'football' && (row?.score ?? 0) > 0) goodies.push('goals');
    if ((m.mode === 'sumo' || m.mode === 'survival') && place === 1) goodies.push('survivor');
    const payload: ResultsPayload = {
      type: 'results',
      mode: m.mode,
      mapId: m.map.id,
      rows,
      you: { id: member.id, place, xp, coins, goodies: goodies.filter((g) => GOODIE_TAGS.includes(g)) },
    };
    send(conn, { t: 'results', results: payload });
  }
}

function commenceMatch(room: Room) {
  if (room.match) return;
  startMatch(room);
}

// ---------------------------------------------------------------- messages

function handleMessage(conn: Conn, msg: ClientMsg) {
  switch (msg.t) {
    case 'hello': {
      conn.name = cleanName(msg.name);
      conn.cosmetic = cleanCosmetic(msg.cosmetic);
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (room) {
        const mem = memberOf(room, conn.id);
        if (mem) {
          mem.name = conn.name;
          mem.cosmetic = conn.cosmetic;
          broadcastRoom(room);
        }
      }
      return;
    }
    case 'quickplay': {
      const mode: ModeId = MODES.includes(msg.mode) ? msg.mode : 'race';
      ensureFeatured();
      const candidates = [...rooms.values()].filter(
        (r) => !r.isPrivate && !r.match && r.mode === mode && r.members.length < MODE_PLAYERS[mode],
      );
      candidates.sort((a, b) => {
        const ah = a.members.filter((m) => !m.bot).length;
        const bh = b.members.filter((m) => !m.bot).length;
        return bh - ah;
      });
      const room = candidates[0] ?? createRoom({ name: randomRoomNames(mode), isPrivate: false, mode, mapId: mapsForMode(mode)[0].id });
      joinRoom(conn, room);
      return;
    }
    case 'listRooms': {
      send(conn, { t: 'rooms', rooms: roomSummaries() });
      return;
    }
    case 'createRoom': {
      const mode: ModeId = MODES.includes(msg.mode) ? msg.mode : 'race';
      const room = createRoom({
        name: cleanName(msg.name || 'My Tub Party'),
        isPrivate: !!msg.isPrivate,
        mode,
        mapId: mapsForMode(mode).some((m) => m.id === msg.mapId) ? msg.mapId : mapsForMode(mode)[0].id,
      });
      joinRoom(conn, room);
      return;
    }
    case 'joinRoom': {
      let room: Room | undefined;
      if (msg.code) {
        const c = String(msg.code).toUpperCase().trim();
        room = [...rooms.values()].find((r) => r.code === c);
      } else if (msg.roomId) {
        room = rooms.get(msg.roomId);
      }
      if (!room) {
        send(conn, { t: 'toast', text: 'Room not found — check the code', tone: 'bad' });
        return;
      }
      joinRoom(conn, room);
      return;
    }
    case 'leaveRoom': {
      leaveRoom(conn);
      return;
    }
    case 'setMode': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.hostId !== conn.id || room.match) return;
      if (!MODES.includes(msg.mode)) return;
      room.mode = msg.mode;
      const maps = mapsForMode(msg.mode);
      room.mapId = maps.some((m) => m.id === msg.mapId) ? msg.mapId : maps[0].id;
      room.members.forEach((m) => (m.ready = room.featured));
      broadcastRoom(room);
      return;
    }
    case 'setBotFill': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.hostId !== conn.id) return;
      room.botFill = !!msg.on;
      broadcastRoom(room);
      return;
    }
    case 'addBot': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.hostId !== conn.id || room.match) return;
      if (room.members.length >= MODE_PLAYERS[room.mode]) return;
      addBot(room);
      broadcastRoom(room);
      return;
    }
    case 'kick': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.hostId !== conn.id) return;
      const target = memberOf(room, msg.id);
      if (!target || target.id === conn.id) return;
      if (target.bot) {
        room.members = room.members.filter((m) => m.id !== target.id);
      } else {
        const c = target.connId ? conns.get(target.connId) : null;
        if (c) {
          c.roomId = null;
          send(c, { t: 'left' });
        }
        room.members = room.members.filter((m) => m.id !== target.id);
      }
      broadcastRoom(room);
      return;
    }
    case 'ready': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.match) return;
      const mem = memberOf(room, conn.id);
      if (!mem) return;
      mem.ready = !!msg.ready;
      broadcastRoom(room);
      if (room.members.filter((m) => !m.bot).every((m) => m.ready)) {
        if (!room.featured) commenceMatch(room);
      }
      return;
    }
    case 'start': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || room.hostId !== conn.id || room.match) return;
      startMatch(room);
      return;
    }
    case 'input': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room || !room.match) return;
      const p = room.match.players.find((x) => x.id === conn.id);
      if (!p) return;
      const ax = Number(msg.ax);
      const az = Number(msg.az);
      const mag = Number(msg.mag);
      p.input = {
        ax: Number.isFinite(ax) ? ax : 0,
        az: Number.isFinite(az) ? az : 0,
        mag: Number.isFinite(mag) ? Math.max(0, Math.min(1, mag)) : 0,
        fart: !!msg.fart,
      };
      conn.lastInputAt = Date.now();
      return;
    }
    case 'emote': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room) return;
      for (const m of room.members) {
        if (m.connId) send(conns.get(m.connId), { t: 'emote', id: conn.id, e: String(msg.id).slice(0, 12) });
      }
      return;
    }
    case 'chat': {
      const room = conn.roomId ? rooms.get(conn.roomId) : null;
      if (!room) return;
      const text = String(msg.text ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 90).trim();
      if (!text) return;
      const entry = { id: conn.id, name: conn.name, text };
      room.chat.push(entry);
      if (room.chat.length > 30) room.chat.shift();
      for (const m of room.members) {
        if (m.connId) send(conns.get(m.connId), { t: 'chat', ...entry });
      }
      return;
    }
    case 'ping': {
      send(conn, { t: 'pong', at: msg.at, serverTime: Date.now() });
      return;
    }
    default:
      return;
  }
}

// ---------------------------------------------------------------- server

const app = express();
app.use(express.json());
const dist = path.join(ROOT, 'dist');
const hasDist = fs.existsSync(path.join(dist, 'index.html'));
if (hasDist) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
}
app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, players: conns.size });
});
app.get('/api/rooms', (_req, res) => {
  res.json(roomSummaries());
});
app.get('*', (_req, res) => {
  const index = path.join(dist, 'index.html');
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(503).send('Build the client first: npm run build');
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const id = uid();
  const conn: Conn = {
    id,
    ws,
    name: 'Bather',
    cosmetic: { ...DEFAULT_COSMETIC },
    roomId: null,
    lastInputAt: 0,
    msgCount: 0,
    msgWindow: Date.now(),
  };
  conns.set(id, conn);
  send(conn, { t: 'welcome', id, profileId: id, serverTime: Date.now() });
  send(conn, { t: 'rooms', rooms: roomSummaries() });

  ws.on('message', (raw) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    if (now - conn.msgWindow > 1000) {
      conn.msgWindow = now;
      conn.msgCount = 0;
    }
    conn.msgCount++;
    if (conn.msgCount > 140) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(String(raw)) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') return;
    try {
      handleMessage(conn, msg);
    } catch (err) {
      console.error('message error', err);
    }
  });

  ws.on('close', () => {
    conns.delete(id);
    leaveRoom(conn, false);
  });
  ws.on('error', () => conns.delete(id));
});

// ---- simulation loop -------------------------------------------------

let tick = 0;
const TICK_MS = DT * 1000;
let lastTick = Date.now();
let accumulator = 0;

setInterval(() => {
  const now = Date.now();
  accumulator += now - lastTick;
  lastTick = now;
  let steps = 0;
  while (accumulator >= TICK_MS && steps < 4) {
    accumulator -= TICK_MS;
    steps++;
    tick++;
    for (const room of rooms.values()) {
      const m = room.match;
      if (!m) {
        if (room.autoAt && now >= room.autoAt) {
          room.autoAt = 0;
          startMatch(room);
        }
        continue;
      }
      if (m.ended) {
        if (!room.resultsSent && room.endedAt && now - room.endedAt > 900) {
          sendResults(room);
          room.resultsSent = true;
        }
        if (room.resultsSent && now - room.endedAt > 8000) {
          room.match = null;
          room.resultsSent = false;
          room.endedAt = 0;
          room.members.forEach((mem) => (mem.ready = room.featured));
          broadcastRoom(room);
          ensureFeatured();
        }
        continue;
      }

      // bots think every other tick for perf
      if (tick % 2 === 0) {
        for (const member of room.members) {
          if (!member.bot) continue;
          const p = m.players.find((x) => x.id === member.id);
          if (!p) continue;
          p.input = botControl(m, p, DT * 2);
        }
      }
      // stale humans stop pushing buttons
      for (const member of room.members) {
        if (member.bot) continue;
        const c = member.connId ? conns.get(member.connId) : null;
        const p = m.players.find((x) => x.id === member.id);
        if (!p) continue;
        if (!c || now - c.lastInputAt > 2500) {
          p.input = { ax: 0, az: 0, mag: 0, fart: false };
        }
      }

      stepMatch(m, DT);
      room.matchTick++;
      if (m.ended && !room.endedAt) room.endedAt = now;

      if (now - room.lastSnap >= SNAPSHOT_MS) {
        room.lastSnap = now;
        const snap = makeSnapshotPayload(m, room.matchTick);
        for (const member of room.members) {
          if (!member.connId) continue;
          const c = conns.get(member.connId);
          if (c) send(c, { t: 'snap', snap });
        }
        m.events.length = 0;
      }
    }
  }
  if (accumulator > 500) accumulator = 0;
}, 8);

ensureFeatured();
setInterval(ensureFeatured, 20000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Tub Tussle server on http://0.0.0.0:${PORT} (dist: ${hasDist ? 'yes' : 'no'})`);
  console.log(`Maps: ${MAPS.map((m) => m.id).join(', ')}`);
  console.log(`Featured rooms: ${[...rooms.values()].filter((r) => r.featured).map((r) => getMap(r.mapId).name).join(', ')}`);
});
