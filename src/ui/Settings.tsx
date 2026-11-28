import { useState } from 'react';
import { hello } from '../net';
import { audio } from '../audio';
import { updateProfile, useApp, setState, toast } from '../store';
import { DEFAULT_HUD, type HudLayout, type Profile } from '../profile';
import { BackBar, Btn, Screen, Toggle } from './Shared';

function SettingSlider({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
  icon,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  icon?: string;
}) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <span>
          {icon} {label}
        </span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="setting-control">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="setting-value">{format ? format(value) : Math.round(value * 100) + '%'}</span>
      </div>
    </div>
  );
}

function Choice<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="seg compact">
        {options.map((o) => (
          <button key={o.value} className={`seg-btn ${value === o.value ? 'active' : ''}`} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const profile = useApp((s) => s.profile);
  const [name, setName] = useState(profile.name);
  const s = profile.settings;

  const set = (patch: Partial<Profile['settings']>) => {
    updateProfile((p) => {
      p.settings = { ...p.settings, ...patch };
    });
  };

  const saveName = () => {
    const clean = name.trim().slice(0, 14);
    if (!clean) {
      toast('Pick a name with at least one letter', 'bad');
      return;
    }
    updateProfile((p) => {
      p.name = clean;
    });
    hello();
    audio.play('unlock');
    toast('Name updated', 'good');
  };

  return (
    <Screen>
      <BackBar title="Settings" onBack={() => setState({ screen: 'menu' })} />
      <div className="panel">
        <h4>Bather name</h4>
        <div className="inline-field">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={14} placeholder="Your name" />
          <Btn onClick={saveName}>Save</Btn>
        </div>
        <p className="hint">This is what other bathers see above your tub.</p>
      </div>

      <div className="panel">
        <h4>Camera & controls</h4>
        <SettingSlider
          label="Camera follow speed"
          icon="🎥"
          value={s.cameraSens}
          min={1}
          max={10}
          step={0.1}
          format={(v) => `${v.toFixed(1)}`}
          onChange={(v) => set({ cameraSens: v })}
        />
        <SettingSlider
          label="Joystick size"
          icon="🕹️"
          value={s.joystick}
          min={0.7}
          max={1.5}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => set({ joystick: v })}
        />
        <SettingSlider
          label="Fart button size"
          icon="💨"
          value={s.fartButton}
          min={0.75}
          max={1.35}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => set({ fartButton: v })}
        />
        <Toggle on={s.shake} onChange={(v) => set({ shake: v })} label="Screen shake" hint="Impact feedback. Turn off if it bothers you." />
      </div>

      <div className="panel">
        <h4>HUD layout</h4>
        <p className="hint">Put every control and panel where your thumbs want them. Applies to your next match.</p>
        <Choice<HudLayout['joystick']>
          label="🕹️ Joystick"
          value={s.hud.joystick}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => set({ hud: { ...s.hud, joystick: v } })}
        />
        <Choice<HudLayout['fart']>
          label="💨 Fart button"
          value={s.hud.fart}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => set({ hud: { ...s.hud, fart: v } })}
        />
        <Choice<HudLayout['panels']>
          label="🗺️ Info panels"
          hint="Minimap, standings and compass"
          value={s.hud.panels}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => set({ hud: { ...s.hud, panels: v } })}
        />
        <Choice<HudLayout['pause']>
          label="⏸️ Pause button"
          value={s.hud.pause}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => set({ hud: { ...s.hud, pause: v } })}
        />
        <Choice<HudLayout['speed']>
          label="⏱️ Speedometer"
          value={s.hud.speed}
          options={[
            { value: 'bottom', label: 'Bottom' },
            { value: 'top', label: 'Top' },
            { value: 'hidden', label: 'Hidden' },
          ]}
          onChange={(v) => set({ hud: { ...s.hud, speed: v } })}
        />
        <Btn variant="ghost" size="sm" onClick={() => set({ hud: { ...DEFAULT_HUD } })}>
          Reset layout
        </Btn>
      </div>

      <div className="panel">
        <h4>Audio</h4>
        <SettingSlider
          label="Sound effects"
          icon="🔊"
          value={s.sfx}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => {
            set({ sfx: v });
            audio.setVolumes(v, s.music);
          }}
        />
        <SettingSlider
          label="Music"
          icon="🎵"
          value={s.music}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => {
            set({ music: v });
            audio.setVolumes(s.sfx, v);
            if (v > 0) audio.startMusic();
            else audio.stopMusic();
          }}
        />
      </div>

      <div className="panel">
        <h4>Graphics</h4>
        <div className="seg">
          {(['low', 'medium', 'high'] as const).map((g) => (
            <button
              key={g}
              className={`seg-btn ${s.graphics === g ? 'active' : ''}`}
              onClick={() => {
                audio.play('click');
                set({ graphics: g });
              }}
            >
              {g}
            </button>
          ))}
        </div>
        <p className="hint">
          Applies to your next match. Low drops shadows, antialiasing and particles for older phones. All presets scale
          the render resolution automatically if the frame rate drops.
        </p>
      </div>

      <div className="panel">
        <h4>How to play</h4>
        <p className="hint">New to the tub? The controls are simple, the physics are not.</p>
        <Btn variant="ghost" onClick={() => setState({ screen: 'howto' })}>
          Open the guide
        </Btn>
      </div>

      <div className="panel danger-zone">
        <h4>Danger zone</h4>
        <p className="hint">Wipe your local profile: level, coins, cosmetics, stats and challenges.</p>
        <Btn
          variant="danger"
          onClick={() => {
            if (window.confirm('Delete your local progress? This cannot be undone.')) {
              localStorage.removeItem('tubtussle.profile.v2');
              location.reload();
            }
          }}
        >
          Reset progress
        </Btn>
      </div>
      <p className="hint center">Tub Tussle · built for bathtubs with attitude</p>
    </Screen>
  );
}
