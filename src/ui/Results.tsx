import { useEffect } from 'react';
import { MODE_INFO } from '../../shared/constants';
import { getMap } from '../../shared/maps';
import { levelInfo } from '../profile';
import { send, leaveRoom } from '../net';
import { setState, useApp } from '../store';
import { audio } from '../audio';
import { Btn, CoinPill, Screen, TubArt } from './Shared';

export function ResultsScreen() {
  const results = useApp((s) => s.results);
  const room = useApp((s) => s.room);
  const profile = useApp((s) => s.profile);
  const mode = results?.mode ?? 'race';

  useEffect(() => {
    if (!results) return;
    if (results.you.place === 1) audio.play('win');
    else audio.play('lose');
  }, [results]);

  if (!results) {
    return (
      <Screen>
        <div className="empty-card">
          <span>🫧</span>
          <p>No results yet.</p>
          <Btn onClick={() => setState({ screen: 'menu' })}>Back to menu</Btn>
        </div>
      </Screen>
    );
  }

  const place = results.you.place;
  const title = place === 1 ? 'VICTORY!' : place === 2 ? 'SO CLOSE!' : place === 3 ? 'PODIUM!' : 'NICE SOAK';
  const lvl = levelInfo(profile.xp);

  return (
    <Screen className="results-screen">
      <div className="results-head">
        <div className="results-kicker">
          {MODE_INFO[mode].icon} {MODE_INFO[mode].name} · {getMap(results.mapId).name}
        </div>
        <h1 className={`results-title place-${place}`}>{title}</h1>
        <div className="results-place">
          <span>#{place}</span>
          <small>of {results.rows.length}</small>
        </div>
      </div>

      <div className="results-grid">
        <div className="panel result-rows">
          <h4>Final standings</h4>
          {results.rows.map((r) => (
            <div key={r.id} className={`result-row ${r.id === results.you.id ? 'me' : ''}`}>
              <span className="rr-place">{r.place}</span>
              <span className="rr-name">
                {r.name}
                {r.bot && <em> bot</em>}
              </span>
              <span className="rr-detail">{r.detail}</span>
            </div>
          ))}
        </div>
        <div className="panel result-rewards">
          <h4>Your haul</h4>
          <div className="reward-line">
            <span>XP</span>
            <strong className="xp-gain">+{results.you.xp}</strong>
          </div>
          <div className="reward-line">
            <span>Coins</span>
            <strong className="coin-gain">
              <CoinPill coins={results.you.coins} />
            </strong>
          </div>
          <div className="level-block">
            <div className="level-row">
              <span>Level {lvl.level}</span>
              <small>
                {Math.round(lvl.into)}/{Math.round(lvl.span)} XP
              </small>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: `${lvl.pct * 100}%`, background: 'var(--mint)' }} />
            </div>
          </div>
          <div className="tub-result">
            <TubArt cosmetic={profile.cosmetic} size={110} />
            <div>
              <strong>{profile.name}</strong>
              <small>{profile.achievements.length} achievements · {profile.coins} coins</small>
            </div>
          </div>
        </div>
      </div>

      <div className="results-actions">
        {room ? (
          <Btn
            size="lg"
            onClick={() => {
              setState({ screen: 'lobby', results: null });
            }}
          >
            Back to Lobby
          </Btn>
        ) : (
          <Btn size="lg" onClick={() => setState({ screen: 'play', results: null })}>
            Play Again
          </Btn>
        )}
        <Btn variant="secondary" onClick={() => send({ t: 'quickplay', mode })}>
          Instant Rematch
        </Btn>
        <Btn
          variant="ghost"
          onClick={() => {
            leaveRoom();
            setState({ screen: 'menu', results: null });
          }}
        >
          Main Menu
        </Btn>
      </div>
      <p className="hint center">Cosmetics are purely cosmetic. Skill is not sold separately.</p>
    </Screen>
  );
}
