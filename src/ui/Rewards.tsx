import { ACHIEVEMENTS, challengeDef, levelInfo } from '../profile';
import { setState, updateProfile, useApp, toast } from '../store';
import { audio } from '../audio';
import { BackBar, Bar, CoinPill, LevelPill, Screen } from './Shared';

export function RewardsScreen() {
  const profile = useApp((s) => s.profile);
  const lvl = levelInfo(profile.xp);

  const claim = (id: string) => {
    const def = challengeDef(id);
    if (!def) return;
    let ok = false;
    updateProfile((p) => {
      const st = p.challenges.find((c) => c.id === id);
      if (!st || !st.done || st.claimed) return;
      st.claimed = true;
      p.coins += def.coins;
      p.xp += def.xp;
      ok = true;
    });
    if (ok) {
      audio.play('unlock');
      toast(`Challenge complete! +${def.coins} coins`, 'good');
    }
  };

  return (
    <Screen>
      <BackBar
        title="Rewards"
        onBack={() => setState({ screen: 'menu' })}
        right={
          <div className="top-pills">
            <LevelPill xp={profile.xp} />
            <CoinPill coins={profile.coins} />
          </div>
        }
      />

      <div className="panel level-panel">
        <div className="level-row">
          <div>
            <h3>Level {lvl.level}</h3>
            <p className="hint">Keep playing to unlock more cosmetics in the shop.</p>
          </div>
          <div className="xp-big">
            {Math.round(lvl.into)}
            <small>/ {Math.round(lvl.span)} XP</small>
          </div>
        </div>
        <Bar value={lvl.pct} />
      </div>

      <h3 className="section-title">Daily Challenges</h3>
      <div className="challenge-list">
        {profile.challenges.map((st) => {
          const def = challengeDef(st.id);
          if (!def) return null;
          return (
            <div className={`challenge ${st.claimed ? 'done' : ''}`} key={st.id}>
              <div className="challenge-icon">{st.done ? (st.claimed ? '✅' : '🎁') : '🎯'}</div>
              <div className="challenge-body">
                <strong>{def.name}</strong>
                <small>{def.desc}</small>
                <Bar value={st.progress / def.target} color="var(--yellow)" />
                <span className="challenge-progress">
                  {Math.round(st.progress)}/{def.target}
                </span>
              </div>
              {st.claimed ? (
                <span className="claimed">Claimed</span>
              ) : st.done ? (
                <button
                  className="claim-btn"
                  onClick={() => claim(st.id)}
                >
                  Claim +{def.coins}
                </button>
              ) : (
                <span className="reward-preview">🪙 {def.coins} · {def.xp} XP</span>
              )}
            </div>
          );
        })}
      </div>
      <p className="hint center">New challenges roll in every day at midnight.</p>

      <h3 className="section-title">Achievements</h3>
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const done = profile.achievements.includes(a.id);
          return (
            <div className={`ach-card ${done ? 'done' : ''}`} key={a.id}>
              <span className="ach-icon">{done ? '🏅' : '🔒'}</span>
              <div>
                <strong>{a.name}</strong>
                <small>{a.desc}</small>
                <em>+{a.coins} coins</em>
              </div>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
