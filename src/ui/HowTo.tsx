import { MODE_INFO, MODES } from '../../shared/constants';
import { setState, updateProfile, useApp } from '../store';
import { BackBar, Btn, Screen } from './Shared';

export function HowToScreen() {
  const tutorialDone = useApp((s) => s.profile.tutorialDone);

  const finish = () => {
    updateProfile((p) => {
      p.tutorialDone = true;
    });
    setState({ screen: 'menu' });
  };

  return (
    <Screen>
      <BackBar title="How to Play" onBack={finish} />
      <div className="how-hero panel">
        <h2>The tub does not have an engine.</h2>
        <p>
          It has <strong>you</strong>, a belly full of bubbles, and physics. The joystick only walks your bather around the
          rim of the tub so the nozzle points where you want to go — the tub itself never spins with the stick. The
          <strong> fart is the only thing that moves you</strong>. Tap it and the tub is shoved the opposite way, then
          coasts on its own momentum.
        </p>
      </div>

      <div className="how-grid">
        <div className="how-card">
          <span>🕹️</span>
          <h4>Aim</h4>
          <p>Drag the joystick to walk your bather around the tub. That sets the nozzle direction — it does not push the tub.</p>
        </div>
        <div className="how-card">
          <span>💨</span>
          <h4>Propulsion</h4>
          <p>Farting is the only way to move. A tap kicks the tub and burns gas for a moment, then water drag takes over.</p>
        </div>
        <div className="how-card">
          <span>🌊</span>
          <h4>Momentum</h4>
          <p>The hull only swings toward where it is travelling. Aim early, blast, and let the tub carry its speed through the corner.</p>
        </div>
        <div className="how-card">
          <span>🛝</span>
          <h4>Crew slides</h4>
          <p>Up to four bathers share one tub. Every rider has their own nozzle — blast together for a crew boost.</p>
        </div>
      </div>

      <div className="panel">
        <h4>Pro tips</h4>
        <ul className="tips">
          <li>Hold the stick where you want to end up, then tap fire as the tub drifts — the blast bends your path.</li>
          <li>Watch the ring on the fart button: fire the moment it refills, and keep the nozzle pointed at the next gate.</li>
          <li>In Slide Crew, wait for a teammate's puff and fire together: two riders inside half a second is a team boost.</li>
          <li>Spikes and rolling logs scrub most of your speed. Steer the shared tub around them early.</li>
        </ul>
      </div>

      <h3 className="section-title">The five modes</h3>
      <div className="mode-how-list">
        {MODES.map((m) => (
          <div className="mode-how" key={m} style={{ borderColor: MODE_INFO[m].accent + '55' }}>
            <span className="mode-how-icon" style={{ background: MODE_INFO[m].accent + '22' }}>
              {MODE_INFO[m].icon}
            </span>
            <div>
              <strong>{MODE_INFO[m].name}</strong>
              <p>{MODE_INFO[m].rules}</p>
            </div>
          </div>
        ))}
      </div>

      {!tutorialDone ? (
        <Btn size="lg" onClick={finish} icon="🚿">
          Got it — into the tub
        </Btn>
      ) : (
        <Btn size="lg" onClick={() => setState({ screen: 'play' })} icon="🛁">
          Find a match
        </Btn>
      )}
    </Screen>
  );
}
