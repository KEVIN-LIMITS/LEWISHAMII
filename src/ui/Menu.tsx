import { MODE_INFO } from '../../shared/constants';
import { useApp, setState } from '../store';
import { Btn, CoinPill, LevelPill, Screen, TubArt } from './Shared';
import { send } from '../net';

export function MenuScreen() {
  const profile = useApp((s) => s.profile);
  const connected = useApp((s) => s.connected);

  const open = (screen: 'play' | 'customize' | 'rewards' | 'stats' | 'settings' | 'howto') => {
    if (screen === 'play') send({ t: 'listRooms' });
    setState({ screen });
  };

  return (
    <Screen className="menu-screen">
      <div className="menu-top">
        <LevelPill xp={profile.xp} />
        <div className="menu-top-right">
          <CoinPill coins={profile.coins} />
          <div className={`conn-dot ${connected ? 'on' : ''}`} title={connected ? 'Connected' : 'Connecting'} />
        </div>
      </div>

      <div className="hero">
        <div className="logo-wrap">
          <div className="logo-emoji">💨</div>
          <h1 className="logo">
            TUB<span>TUSSLE</span>
          </h1>
          <p className="tagline">Fart-powered porcelain warfare</p>
        </div>
        <div className="hero-tub">
          <div className="hero-ring" />
          <TubArt cosmetic={profile.cosmetic} size={190} />
          <div className="hero-bubble b1" />
          <div className="hero-bubble b2" />
          <div className="hero-bubble b3" />
        </div>
      </div>

      <div className="menu-actions">
        <Btn size="xl" className="play-btn" onClick={() => open('play')} icon="🛁">
          PLAY
        </Btn>
        <div className="menu-grid">
          <Btn variant="secondary" size="lg" onClick={() => open('customize')} icon="🎨">
            Customise
          </Btn>
          <Btn variant="gold" size="lg" onClick={() => open('rewards')} icon="🏆">
            Rewards
          </Btn>
          <Btn variant="ghost" size="md" onClick={() => open('stats')} icon="📊">
            Stats
          </Btn>
          <Btn variant="ghost" size="md" onClick={() => open('settings')} icon="⚙️">
            Settings
          </Btn>
          <Btn variant="ghost" size="md" onClick={() => open('howto')} icon="❓">
            How to Play
          </Btn>
        </div>
      </div>

      <div className="mode-strip">
        {(['race', 'football', 'sumo', 'survival'] as const).map((m) => (
          <div className="mode-strip-item" key={m}>
            <span>{MODE_INFO[m].icon}</span>
            <div>
              <strong>{MODE_INFO[m].name}</strong>
              <small>{MODE_INFO[m].tagline}</small>
            </div>
          </div>
        ))}
      </div>

      <p className="menu-footer">
        Playing as <strong>{profile.name}</strong> · change it in Settings
      </p>
    </Screen>
  );
}

