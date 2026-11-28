import { MODE_INFO, MODES } from '../../shared/constants';
import { formatTime } from '../../shared/match';
import { ACHIEVEMENTS, ownCount } from '../profile';
import { setState, useApp } from '../store';
import { BackBar, Screen } from './Shared';

export function StatsScreen() {
  const profile = useApp((s) => s.profile);
  const s = profile.stats;
  const winRate = s.games ? Math.round((s.wins / s.games) * 100) : 0;
  const rows: { label: string; value: string; icon: string }[] = [
    { label: 'Matches played', value: String(s.games), icon: '🎮' },
    { label: 'Victories', value: String(s.wins), icon: '🏆' },
    { label: 'Win rate', value: `${winRate}%`, icon: '📈' },
    { label: 'Podium finishes', value: String(s.podiums), icon: '🥉' },
    { label: 'Farts fired', value: s.farts.toLocaleString(), icon: '💨' },
    { label: 'Distance soaked', value: `${Math.round(s.distance).toLocaleString()} m`, icon: '🛁' },
    { label: 'Top speed', value: `${Math.round(s.topSpeed * 2.2)} km/h`, icon: '⚡' },
    { label: 'Goals scored', value: String(s.goals), icon: '⚽' },
    { label: 'Races finished', value: String(s.racesFinished), icon: '🏁' },
    { label: 'Best race time', value: s.bestRaceTime ? formatTime(s.bestRaceTime) : '—', icon: '⏱️' },
    { label: 'Achievements', value: `${profile.achievements.length}/${ACHIEVEMENTS.length}`, icon: '🏅' },
    { label: 'Cosmetics owned', value: String(ownCount(profile)), icon: '🎨' },
  ];

  return (
    <Screen>
      <BackBar title="Career Stats" onBack={() => setState({ screen: 'menu' })} />
      <div className="stat-grid">
        {rows.map((r) => (
          <div className="stat-card" key={r.label}>
            <span className="stat-icon">{r.icon}</span>
            <strong>{r.value}</strong>
            <small>{r.label}</small>
          </div>
        ))}
      </div>
      <h3 className="section-title">Mode breakdown</h3>
      <div className="mode-bars">
        {MODES.map((m) => {
          const n = s.modes[m] ?? 0;
          const max = Math.max(1, ...MODES.map((x) => s.modes[x] ?? 0));
          return (
            <div className="mode-bar" key={m}>
              <span>
                {MODE_INFO[m].icon} {MODE_INFO[m].name}
              </span>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${(n / max) * 100}%`, background: MODE_INFO[m].accent }} />
              </div>
              <strong>{n}</strong>
            </div>
          );
        })}
      </div>
      <div className="panel">
        <h4>Spa regular</h4>
        <p className="hint">
          You've bathers from all over the bathhouse. Keep an eye on the daily challenges — they're the fastest way to
          build coins for a fancy new tub.
        </p>
      </div>
    </Screen>
  );
}
