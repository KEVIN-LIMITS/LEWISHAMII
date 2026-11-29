import type { ModeId } from './constants';

export type Cosmetic = {
  tub: string;
  hat: string;
  trail: string;
  fart: string;
  pose: string;
};

export const DEFAULT_COSMETIC: Cosmetic = {
  tub: 'classic',
  hat: 'none',
  trail: 'bubbles',
  fart: 'classic',
  pose: 'bounce',
};

export type Theme = {
  sky: string;
  fog: string;
  ground: string;
  ground2: string;
  accent: string;
  accent2: string;
  track: string;
  trackEdge: string;
  sun: string;
  ambient: string;
  decor: 'harbor' | 'palace' | 'stadium' | 'void' | 'spa' | 'slide';
};

export type Vec2Lit = { x: number; z: number };

export type MapDef = {
  id: string;
  name: string;
  mode: ModeId;
  blurb: string;
  theme: Theme;
  arena: { type: 'rect'; w: number; h: number } | { type: 'circle'; r: number };
  spawns: { x: number; z: number; f: number }[];
  track?: {
    center: [number, number][];
    width: number;
    laps: number;
    checkpoints: { x: number; z: number; r: number }[];
    startLine: { x: number; z: number; f: number };
  };
  goals?: {
    x: number;
    z: number;
    width: number;
    depth: number;
    team: number;
  }[];
  hazards?: {
    x: number;
    z: number;
    r: number;
    kind: 'bumper' | 'spinner' | 'pillar' | 'spike' | 'spikewall' | 'log';
    speed?: number;
    orbit?: number;
    /** Sliding axis for rolling logs. */
    a?: number;
  }[];
  boostPads?: { x: number; z: number; f: number; strength: number; r: number }[];
  ramps?: { x: number; z: number; f: number; r: number; power: number }[];
  survivalGrid?: { cols: number; rows: number; size: number };
};

export type PlayerSnapshot = {
  id: string;
  name: string;
  team: number;
  bot: boolean;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  f: number;
  charge: number;
  alive: boolean;
  stun: number;
  score: number;
  lap: number;
  cp: number;
  finished: boolean;
  finishTime: number;
  cosmetic: Cosmetic;
  /** Where this rider is aiming their nozzle (crew mode orbits the rim). */
  aim?: number;
};

export type CrewSnapshot = {
  cp: number;
  totalCp: number;
  finished: boolean;
  finishTime: number;
  sync: number;
};

export type BallSnapshot = {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  spin: number;
};

export type GameEvent =
  | { k: 'fart'; id: string; x: number; z: number; f: number; tier: number }
  | { k: 'hit'; x: number; z: number; power: number; a: string; b?: string }
  | { k: 'wall'; id: string; x: number; z: number; power: number }
  | { k: 'launch'; id: string; x: number; z: number }
  | { k: 'land'; id: string; x: number; z: number; power: number }
  | { k: 'boost'; id: string; x: number; z: number }
  | { k: 'goal'; team: number }
  | { k: 'elim'; id: string; x: number; z: number }
  | { k: 'checkpoint'; id: string; n: number; total: number }
  | { k: 'lap'; id: string; lap: number }
  | { k: 'finish'; id: string; place: number }
  | { k: 'countdown'; n: number }
  | { k: 'go' }
  | { k: 'end'; reason: string };

export type Snapshot = {
  type: 'snap';
  t: number;
  tick: number;
  phase: 'countdown' | 'playing' | 'over';
  timer: number;
  countdown: number;
  players: PlayerSnapshot[];
  ball: BallSnapshot | null;
  arenaR: number | null;
  tiles: boolean[] | null;
  scores: [number, number] | null;
  events: GameEvent[];
  standings: string[];
  crew?: CrewSnapshot | null;
};

export type LobbyPlayer = {
  id: string;
  name: string;
  ready: boolean;
  bot: boolean;
  host: boolean;
  cosmetic: Cosmetic;
  team: number;
};

export type RoomSummary = {
  id: string;
  code: string;
  name: string;
  mode: ModeId;
  mapId: string;
  players: number;
  max: number;
  isPrivate: boolean;
  inMatch: boolean;
};

export type RoomState = {
  type: 'room';
  id: string;
  code: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  mode: ModeId;
  mapId: string;
  botFill: boolean;
  players: LobbyPlayer[];
  inMatch: boolean;
  chat: { id: string; name: string; text: string }[];
};

export type MatchInfo = {
  type: 'match';
  mode: ModeId;
  mapId: string;
  teamSize: number;
};

export type ResultsPayload = {
  type: 'results';
  mode: ModeId;
  mapId: string;
  rows: {
    id: string;
    name: string;
    bot: boolean;
    place: number;
    score: number;
    team: number;
    detail: string;
    time: number;
  }[];
  you: {
    id: string;
    place: number;
    xp: number;
    coins: number;
    goodies: string[];
  };
};

export type ClientMsg =
  | { t: 'hello'; name: string; cosmetic: Cosmetic; profileId: string }
  | { t: 'quickplay'; mode: ModeId }
  | { t: 'listRooms' }
  | { t: 'createRoom'; name: string; isPrivate: boolean; mode: ModeId; mapId: string }
  | { t: 'joinRoom'; code?: string; roomId?: string }
  | { t: 'leaveRoom' }
  | { t: 'setMode'; mode: ModeId; mapId: string }
  | { t: 'setBotFill'; on: boolean }
  | { t: 'ready'; ready: boolean }
  | { t: 'start' }
  | { t: 'addBot' }
  | { t: 'kick'; id: string }
  | { t: 'input'; ax: number; az: number; mag: number; fart: boolean; seq: number }
  | { t: 'emote'; id: string }
  | { t: 'chat'; text: string }
  | { t: 'ping'; at: number };

export type ServerMsg =
  | { t: 'welcome'; id: string; profileId: string; serverTime: number }
  | { t: 'rooms'; rooms: RoomSummary[] }
  | ({ t: 'room' } & RoomState)
  | { t: 'matchStart'; info: MatchInfo; players: LobbyPlayer[]; serverTime: number }
  | { t: 'snap'; snap: Snapshot }
  | { t: 'results'; results: ResultsPayload }
  | { t: 'pong'; at: number; serverTime: number }
  | { t: 'emote'; id: string; e: string }
  | { t: 'chat'; id: string; name: string; text: string }
  | { t: 'toast'; text: string; tone?: 'good' | 'bad' | 'info' }
  | { t: 'left' };
