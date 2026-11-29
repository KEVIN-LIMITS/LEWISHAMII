import type { ClientMsg, ServerMsg } from '../shared/types';
import { getState, setState, toast } from './store';
import { isNativeApp } from './platform';
import { applyResults } from './rewards';
import { resetMatchStats } from './matchStats';

type Listener = (msg: ServerMsg) => void;

const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let reconnectDelay = 600;
let reconnectTimer: number | undefined;
let pingTimer: number | undefined;
let pending: ClientMsg[] = [];
let manualClose = false;
let localHandler: ((msg: ClientMsg) => boolean) | null = null;

/** Offline matches answer messages themselves; anything else still goes to the server. */
export function setLocalHandler(fn: (msg: ClientMsg) => boolean) {
  localHandler = fn;
}

export function socketOpen() {
  return !!socket && socket.readyState === WebSocket.OPEN;
}

/** Feed a locally simulated match into the same listeners the socket uses. */
export function receiveLocal(msg: ServerMsg) {
  handle(msg);
  for (const l of listeners) l(msg);
}

export function onNet(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function rawSend(msg: ClientMsg) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
  else pending.push(msg);
}

export function send(msg: ClientMsg) {
  if (localHandler && localHandler(msg)) return;
  rawSend(msg);
}

export function hello() {
  const p = getState().profile;
  rawSend({ t: 'hello', name: p.name, cosmetic: p.cosmetic, profileId: p.id });
}

export function connect() {
  // The packaged app has no web server of its own: offline matches only.
  if (isNativeApp()) return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  manualClose = false;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = `${proto}://${location.host}/ws`;
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    scheduleReconnect();
    return;
  }
  socket = ws;
  ws.onopen = () => {
    reconnectDelay = 600;
    setState({ connected: true });
    hello();
    for (const m of pending) ws.send(JSON.stringify(m));
    pending = [];
    if (pingTimer) window.clearInterval(pingTimer);
    pingTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        rawSend({ t: 'ping', at: Date.now() });
      }
    }, 2500);
  };
  ws.onmessage = (ev) => {
    let msg: ServerMsg;
    try {
      msg = JSON.parse(ev.data) as ServerMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    handle(msg);
    for (const l of listeners) l(msg);
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    setState({ connected: false });
    if (pingTimer) window.clearInterval(pingTimer);
    if (!manualClose) scheduleReconnect();
  };
  ws.onerror = () => {
    /* close handler reconnects */
  };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = undefined;
    reconnectDelay = Math.min(6000, reconnectDelay * 1.5);
    connect();
  }, reconnectDelay);
}

function handle(msg: ServerMsg) {
  switch (msg.t) {
    case 'welcome': {
      setState({ myId: msg.id, connected: true });
      hello();
      break;
    }
    case 'rooms': {
      setState({ rooms: msg.rooms });
      break;
    }
    case 'room': {
      const { t, ...room } = msg;
      void t;
      setState({ room, screen: getState().screen === 'game' ? 'lobby' : getState().screen === 'results' ? 'results' : 'lobby' });
      break;
    }
    case 'matchStart': {
      resetMatchStats();
      setState({ match: msg.info, screen: 'game', results: null, room: getState().room });
      break;
    }
    case 'results': {
      applyResults(msg.results);
      setState({ results: msg.results, screen: 'results' });
      break;
    }
    case 'pong': {
      setState({ ping: Date.now() - msg.at });
      break;
    }
    case 'toast': {
      toast(msg.text, msg.tone ?? 'info');
      break;
    }
    case 'left': {
      setState({ room: null, match: null, screen: 'play' });
      break;
    }
    default:
      break;
  }
}

export function joinQuickplay(mode: string) {
  send({ t: 'quickplay', mode: mode as never });
  setState({ screen: 'play' });
}

export function leaveRoom() {
  send({ t: 'leaveRoom' });
  setState({ room: null, screen: 'play', match: null, results: null });
  void manualClose;
}

(window as unknown as { tubNet?: { hello: () => void } }).tubNet = { hello };
