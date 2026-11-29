import { useEffect } from 'react';
import { connect } from './net';
import { offlineBuild } from './platform';
import { setState, useAppState } from './store';
import { audio } from './audio';
import { MenuScreen } from './ui/Menu';
import { PlayScreen } from './ui/Play';
import { LobbyScreen } from './ui/Lobby';
import { GameView } from './ui/GameView';
import { ResultsScreen } from './ui/Results';
import { ShopScreen } from './ui/Shop';
import { RewardsScreen } from './ui/Rewards';
import { StatsScreen } from './ui/Stats';
import { SettingsScreen } from './ui/Settings';
import { HowToScreen } from './ui/HowTo';

function Toasts() {
  const toasts = useAppState().toasts;
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

function ScreenRouter() {
  const s = useAppState();
  switch (s.screen) {
    case 'play':
      return <PlayScreen />;
    case 'lobby':
      return <LobbyScreen />;
    case 'results':
      return <ResultsScreen />;
    case 'customize':
      return <ShopScreen />;
    case 'rewards':
      return <RewardsScreen />;
    case 'stats':
      return <StatsScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'howto':
      return <HowToScreen />;
    case 'menu':
    default:
      return <MenuScreen />;
  }
}

export function App() {
  const s = useAppState();
  const inGame = s.screen === 'game' && !!s.match;

  useEffect(() => {
    connect();
    const first = () => {
      audio.init();
      audio.setVolumes(s.profile.settings.sfx, s.profile.settings.music);
      if (s.profile.settings.music > 0) audio.startMusic();
      window.removeEventListener('pointerdown', first);
    };
    window.addEventListener('pointerdown', first);
    return () => window.removeEventListener('pointerdown', first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!s.profile.tutorialDone && s.screen === 'menu') {
      const t = window.setTimeout(() => setState({ screen: 'howto' }), 550);
      return () => window.clearTimeout(t);
    }
  }, [s.profile.tutorialDone, s.screen]);

  return (
    <div className="app">
      <div className="bg-decor" aria-hidden>
        <div className="blob b1" />
        <div className="blob b2" />
        <div className="blob b3" />
        <div className="grain" />
      </div>

      {inGame ? <GameView /> : <ScreenRouter />}
      <Toasts />
      {!inGame && !s.connected && !offlineBuild && s.screen !== 'menu' && (
        <div className="offline-banner">Reconnecting to the bathhouse…</div>
      )}
    </div>
  );
}
