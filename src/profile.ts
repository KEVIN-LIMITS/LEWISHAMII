import { DEFAULT_COSMETIC, type Cosmetic } from '../shared/types';
import { FARTS, HATS, POSES, TRAILS, TUBS } from '../shared/cosmetics';
import type { ModeId } from '../shared/constants';

export type Stats = {
  games: number;
  wins: number;
  podiums: number;
  farts: number;
  distance: number;
  topSpeed: number;
  goals: number;
  racesFinished: number;
  eliminations: number;
  bestRaceTime: number;
  playSeconds: number;
  modes: Record<ModeId, number>;
};

export type ChallengeState = { id: string; progress: number; done: boolean; claimed: boolean };

export type HudSide = 'left' | 'right';
export type HudLayout = {
  joystick: HudSide;
  fart: HudSide;
  pause: HudSide;
  panels: HudSide;
  speed: 'bottom' | 'top' | 'hidden';
};

export const DEFAULT_HUD: HudLayout = {
  joystick: 'left',
  fart: 'right',
  pause: 'left',
  panels: 'right',
  speed: 'bottom',
};

export type Profile = {
  id: string;
  name: string;
  cosmetic: Cosmetic;
  owned: { tub: string[]; hat: string[]; trail: string[]; fart: string[]; pose: string[] };
  xp: number;
  coins: number;
  stats: Stats;
  achievements: string[];
  challengeDate: string;
  challenges: ChallengeState[];
  tutorialDone: boolean;
  settings: {
    cameraSens: number;
    graphics: 'low' | 'medium' | 'high';
    sfx: number;
    music: number;
    joystick: number;
    fartButton: number;
    shake: boolean;
    hud: HudLayout;
  };
};

export const ACHIEVEMENTS: {
  id: string;
  name: string;
  desc: string;
  coins: number;
  test: (p: Profile) => boolean;
}[] = [
  { id: 'first-toot', name: 'First Toot', desc: 'Fire your very first propulsion burst.', coins: 25, test: (p) => p.stats.farts >= 1 },
  { id: 'wind-bag', name: 'Certified Windbag', desc: 'Release 100 propulsion bursts.', coins: 60, test: (p) => p.stats.farts >= 100 },
  { id: 'gas-giant', name: 'Gas Giant', desc: 'Release 1,000 propulsion bursts.', coins: 180, test: (p) => p.stats.farts >= 1000 },
  { id: 'debut', name: 'Fresh Towel', desc: 'Finish your first match.', coins: 25, test: (p) => p.stats.games >= 1 },
  { id: 'winner', name: 'Tub Champion', desc: 'Win a match.', coins: 80, test: (p) => p.stats.wins >= 1 },
  { id: 'champ5', name: 'Porcelain Legend', desc: 'Win 5 matches.', coins: 150, test: (p) => p.stats.wins >= 5 },
  { id: 'podium', name: 'On The Podium', desc: 'Place top 3 five times.', coins: 90, test: (p) => p.stats.podiums >= 5 },
  { id: 'speedster', name: 'Sudsy Speedster', desc: 'Reach 18 m/s.', coins: 70, test: (p) => p.stats.topSpeed >= 18 },
  { id: 'marathon', name: 'Long Soak', desc: 'Travel 5,000 metres in tubs.', coins: 120, test: (p) => p.stats.distance >= 5000 },
  { id: 'goal-machine', name: 'Goal Machine', desc: 'Score 10 football goals.', coins: 120, test: (p) => p.stats.goals >= 10 },
  { id: 'race-ace', name: 'Race Ace', desc: 'Finish a race in under 75 seconds.', coins: 130, test: (p) => p.stats.bestRaceTime > 0 && p.stats.bestRaceTime < 75 },
  { id: 'all-modes', name: 'Variety Bather', desc: 'Play all five game modes.', coins: 100, test: (p) => (['race', 'football', 'sumo', 'survival', 'crew'] as ModeId[]).every((m) => p.stats.modes[m] > 0) },
  { id: 'collector', name: 'Cosmetic Collector', desc: 'Own 6 bathtubs.', coins: 150, test: (p) => p.owned.tub.length >= 6 },
  { id: 'level5', name: 'Soap Star', desc: 'Reach level 5.', coins: 100, test: (p) => levelInfo(p.xp).level >= 5 },
];

export type ChallengeDef = {
  id: string;
  name: string;
  desc: string;
  target: number;
  stat: 'farts' | 'games' | 'wins' | 'goals' | 'podiums';
  coins: number;
  xp: number;
};

const CHALLENGE_POOL: ChallengeDef[] = [
  { id: 'fart25', name: 'Windy Workout', desc: 'Fire 25 propulsion bursts', target: 25, stat: 'farts', coins: 40, xp: 30 },
  { id: 'fart60', name: 'Gale Force', desc: 'Fire 60 propulsion bursts', target: 60, stat: 'farts', coins: 70, xp: 50 },
  { id: 'play2', name: 'Spa Day', desc: 'Play 2 matches', target: 2, stat: 'games', coins: 45, xp: 35 },
  { id: 'play4', name: 'Bathhouse Regular', desc: 'Play 4 matches', target: 4, stat: 'games', coins: 80, xp: 60 },
  { id: 'win1', name: 'Bring Home The Bubbles', desc: 'Win a match', target: 1, stat: 'wins', coins: 90, xp: 70 },
  { id: 'score3', name: 'Tub Striker', desc: 'Score 3 football goals', target: 3, stat: 'goals', coins: 70, xp: 50 },
  { id: 'top2', name: 'Podium Dash', desc: 'Finish top 3 twice', target: 2, stat: 'podiums', coins: 60, xp: 45 },
];

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function hashStr(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function rollChallenges(date: string): ChallengeState[] {
  const h = hashStr(date);
  const picks: ChallengeDef[] = [];
  const pool = [...CHALLENGE_POOL];
  for (let i = 0; i < 3 && pool.length; i++) {
    const idx = (h >>> (i * 5)) % pool.length;
    picks.push(pool.splice(idx, 1)[0]);
  }
  return picks.map((c) => ({ id: c.id, progress: 0, done: false, claimed: false }));
}

export function challengeDef(id: string) {
  return CHALLENGE_POOL.find((c) => c.id === id);
}

const KEY = 'tubtussle.profile.v2';
const migKey = 'tubtussle.profile.v1';

export function defaultProfile(): Profile {
  const id = 'p_' + Math.random().toString(36).slice(2, 10);
  const name = pickName();
  return {
    id,
    name,
    cosmetic: { ...DEFAULT_COSMETIC },
    owned: { tub: ['classic', 'bubblegum'], hat: ['none'], trail: ['bubbles'], fart: ['classic'], pose: ['bounce'] },
    xp: 0,
    coins: 120,
    stats: {
      games: 0,
      wins: 0,
      podiums: 0,
      farts: 0,
      distance: 0,
      topSpeed: 0,
      goals: 0,
      racesFinished: 0,
      eliminations: 0,
      bestRaceTime: 0,
      playSeconds: 0,
      modes: { race: 0, football: 0, sumo: 0, survival: 0, crew: 0 },
    },
    achievements: [],
    challengeDate: todayKey(),
    challenges: rollChallenges(todayKey()),
    tutorialDone: false,
    settings: {
      cameraSens: 3.4,
      // phones start on the medium preset; the renderer still scales resolution live
      graphics:
        typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'medium' : 'high',
      sfx: 0.85,
      music: 0.35,
      joystick: 1,
      fartButton: 1,
      shake: true,
      hud: { ...DEFAULT_HUD },
    },
  };
}

function pickName() {
  const a = ['Bubbly', 'Sudsy', 'Soggy', 'Fizzy', 'Steamy', 'Breezy', 'Foamy', 'Gassy', 'Salty'];
  const b = ['Tubber', 'Bather', 'Soaker', 'Drainer', 'Splasher', 'Paddler', 'Rinser', 'Popper'];
  return `${a[Math.floor(Math.random() * a.length)]}${b[Math.floor(Math.random() * b.length)]}${Math.floor(Math.random() * 90 + 10)}`;
}

export function loadProfile(): Profile {
  try {
    localStorage.removeItem(migKey);
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Profile>;
      const base = defaultProfile();
      const savedSettings = (parsed.settings ?? {}) as Partial<Profile['settings']> & { lefty?: boolean };
      const savedHud = savedSettings.hud as Partial<HudLayout> | undefined;
      // older profiles only had a left-handed toggle: turn it into a full HUD layout
      const legacyHud: Partial<HudLayout> = savedHud
        ? savedHud
        : savedSettings.lefty
          ? { joystick: 'right', fart: 'left', pause: 'right', panels: 'left' }
          : {};
      const merged: Profile = {
        ...base,
        ...parsed,
        cosmetic: { ...base.cosmetic, ...(parsed.cosmetic ?? {}) },
        owned: { ...base.owned, ...(parsed.owned ?? {}) },
        stats: { ...base.stats, ...(parsed.stats ?? {}), modes: { ...base.stats.modes, ...(parsed.stats?.modes ?? {}) } },
        settings: { ...base.settings, ...savedSettings, hud: { ...DEFAULT_HUD, ...legacyHud } },
        challenges: parsed.challengeDate === todayKey() ? parsed.challenges ?? base.challenges : rollChallenges(todayKey()),
        challengeDate: todayKey(),
      };
      if (parsed.challengeDate !== todayKey()) merged.challenges = rollChallenges(todayKey());
      return merged;
    }
  } catch {
    /* corrupted storage -> fresh profile */
  }
  const p = defaultProfile();
  saveProfile(p);
  return p;
}

let saveTimer: number | undefined;
export function saveProfile(p: Profile) {
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* ignore quota */
    }
  }, 120);
}

export function levelInfo(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 90)) + 1;
  const curBase = 90 * (level - 1) ** 2;
  const nextBase = 90 * level ** 2;
  const into = xp - curBase;
  const span = Math.max(1, nextBase - curBase);
  return { level, pct: Math.min(1, into / span), into, span };
}

export function addXpCoins(p: Profile, xp: number, coins: number) {
  const before = levelInfo(p.xp).level;
  p.xp += xp;
  p.coins += coins;
  const after = levelInfo(p.xp).level;
  return { levelUp: after > before, level: after };
}

export const SHOP = { tubs: TUBS, hats: HATS, trails: TRAILS, farts: FARTS, poses: POSES };

export function ownCount(p: Profile) {
  return p.owned.tub.length + p.owned.hat.length + p.owned.trail.length + p.owned.fart.length + p.owned.pose.length;
}

export function evaluateAchievements(p: Profile): string[] {
  const unlocked: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.achievements.includes(a.id)) continue;
    if (a.test(p)) {
      p.achievements.push(a.id);
      p.coins += a.coins;
      unlocked.push(a.id);
    }
  }
  return unlocked;
}

export function bumpChallenge(p: Profile, stat: ChallengeDef['stat'], amount: number) {
  if (p.challengeDate !== todayKey()) {
    p.challengeDate = todayKey();
    p.challenges = rollChallenges(todayKey());
    return;
  }
  for (const c of p.challenges) {
    const def = challengeDef(c.id);
    if (!def || def.stat !== stat || c.done) continue;
    c.progress = Math.min(def.target, c.progress + amount);
    if (c.progress >= def.target) c.done = true;
  }
}
