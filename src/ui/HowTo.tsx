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
          It has <strong>you</strong>, a belly full of bubbles, and physics. Push the joystick to paddle and steer, then tap
          the fart button for an instant burst out of the back. The tub shoots the other way. Momentum does the rest.
        </p>
      </div>

      <div className="how-grid">
        <div className="how-card">
          <span>🕹️</span>
          <h4>Steer</h4>
          <p>Drag anywhere on your joystick side. Paddle in any direction — the tub turns and glides toward your thumb.</p>
        </div>
        <div className="how-card">
          <span>💨</span>
          <h4>Propulsion</h4>
          <p>One tap, one burst, straight away. It fires opposite your facing, then needs a moment to recharge.</p>
        </div>
        <div className="how-card">
          <span>🌊</span>
          <h4>Drift</h4>
          <p>Facing and velocity are different things. Turn late and your momentum keeps sliding — ride it around corners.</p>
        </div>
        <div className="how-card">
          <span>⚡</span>
          <h4>Boost & launch</h4>
          <p>Glowing pads add speed. Ramps launch you airborne, where you keep momentum but lose grip.</p>
        </div>
      </div>

      <div className="panel">
        <h4>Pro tips</h4>
        <ul className="tips">
          <li>Tap as you turn into a corner — the burst plus lateral grip slingshots you out of it.</li>
          <li>Watch the ring on the fart button: fire the moment it refills, and hold the stick into the slide.</li>
          <li>Airborne tubs cannot steer well. Land pointing where you want to go.</li>
          <li>Muddy ground off-track eats your speed. Checkpoints must be taken in order.</li>
        </ul>
      </div>

      <h3 className="section-title">The four modes</h3>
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
