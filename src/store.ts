import { useSyncExternalStore } from 'react';
import type { Cosmetic, MatchInfo, ResultsPayload, RoomState, RoomSummary, Snapshot } from '../shared/types';
import type { ModeId } from '../shared/constants';
import { loadProfile, saveProfile, type Profile } from './profile';

export type Screen = 'menu' | 'play' | 'lobby' | 'game' | 'results' | 'customize' | 'rewards' | 'stats' | 'settings' | 'howto';

export type Toast = { id: number; text: string; tone: 'good' | 'bad' | 'info' };

export type AppState = {
  screen: Screen;
  mode: ModeId;
  rooms: RoomSummary[];
  room: RoomState | null;
  match: MatchInfo | null;
  results: ResultsPayload | null;
  snap: Snapshot | null;
  profile: Profile;
  toasts: Toast[];
  connected: boolean;
  myId: string;
  ping: number;
  matchPlayerName: string;
  shopTab: 'tub' | 'hat' | 'trail' | 'fart' | 'pose';
};

let state: AppState = {
  screen: 'menu',
  mode: 'race',
  rooms: [],
  room: null,
  match: null,
  results: null,
  snap: null,
  profile: loadProfile(),
  toasts: [],
  connected: false,
  myId: '',
  ping: 0,
  matchPlayerName: '',
  shopTab: 'tub',
};

const listeners = new Set<() => void>();

export function getState() {
  return state;
}

export function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => subscribe(cb),
    () => selector(state),
    () => selector(state),
  );
}

export function useAppState(): AppState {
  return useSyncExternalStore(
    (cb) => subscribe(cb),
    () => state,
    () => state,
  );
}

let toastId = 1;
export function toast(text: string, tone: 'good' | 'bad' | 'info' = 'info') {
  const id = toastId++;
  setState({ toasts: [...state.toasts, { id, text, tone }].slice(-4) });
  window.setTimeout(() => {
    setState({ toasts: state.toasts.filter((t) => t.id !== id) });
  }, 3200);
}

export function updateProfile(mutator: (p: Profile) => void) {
  const p = state.profile;
  mutator(p);
  saveProfile(p);
  setState({ profile: { ...p } });
}

export function setCosmetic(c: Partial<Cosmetic>) {
  updateProfile((p) => {
    p.cosmetic = { ...p.cosmetic, ...c };
  });
  const net = (window as unknown as { tubNet?: { hello: () => void } }).tubNet;
  net?.hello();
}
