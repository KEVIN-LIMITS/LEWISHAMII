import type { ResultsPayload } from '../shared/types';
import { matchStats } from './matchStats';
import {
  bumpChallenge,
  evaluateAchievements,
  levelInfo,
  todayKey,
  rollChallenges,
  type Profile,
} from './profile';
import { getState, setState, toast, updateProfile } from './store';
import { ACHIEVEMENTS } from './profile';

export function applyResults(results: ResultsPayload) {
  const me = results.you;
  const row = results.rows.find((r) => r.id === me.id);
  const newly: string[] = [];
  let leveled = false;

  updateProfile((p) => {
    if (p.challengeDate !== todayKey()) {
      p.challengeDate = todayKey();
      p.challenges = rollChallenges(todayKey());
    }
    p.stats.games++;
    p.stats.modes[results.mode] = (p.stats.modes[results.mode] ?? 0) + 1;
    if (me.place === 1) p.stats.wins++;
    if (me.place <= 3) p.stats.podiums++;
    p.stats.farts += matchStats.farts;
    p.stats.distance += Math.round(matchStats.distance);
    p.stats.topSpeed = Math.max(p.stats.topSpeed, matchStats.topSpeed);
    if (results.mode === 'football') p.stats.goals += matchStats.goalsFor;
    if (results.mode === 'race' && matchStats.finishTime > 0) {
      p.stats.racesFinished++;
      if (!p.stats.bestRaceTime || matchStats.finishTime < p.stats.bestRaceTime) {
        p.stats.bestRaceTime = matchStats.finishTime;
      }
    }
    const before = levelInfo(p.xp).level;
    p.xp += me.xp;
    p.coins += me.coins;
    const after = levelInfo(p.xp).level;
    leveled = after > before;

    bumpChallenge(p, 'games', 1);
    bumpChallenge(p, 'farts', matchStats.farts);
    bumpChallenge(p, 'goals', results.mode === 'football' ? matchStats.goalsFor : 0);
    if (me.place === 1) bumpChallenge(p, 'wins', 1);
    if (me.place <= 3) bumpChallenge(p, 'podiums', 1);

    const unlocked = evaluateAchievements(p);
    newly.push(...unlocked);
    void row;
  });

  setState({ results });
  if (leveled) toast(`Level up! You reached level ${levelInfo(getState().profile.xp).level}`, 'good');
  for (const id of newly) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (a) toast(`Achievement: ${a.name} (+${a.coins} coins)`, 'good');
  }
}

export function profileSummary(p: Profile) {
  const lvl = levelInfo(p.xp);
  return { level: lvl.level, pct: lvl.pct };
}
