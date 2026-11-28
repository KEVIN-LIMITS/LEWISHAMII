import type { CSSProperties, ReactNode } from 'react';
import { findHat, findTub } from '../../shared/cosmetics';
import type { Cosmetic } from '../../shared/types';
import { levelInfo } from '../profile';
import { audio } from '../audio';

export function tap(fn: () => void) {
  return () => {
    audio.init();
    audio.play('click');
    fn();
  };
}

export function Btn({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  disabled,
  icon,
  className = '',
  style,
}: {
  children?: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'gold' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${className}`}
      onClick={onClick ? tap(onClick) : undefined}
      disabled={disabled}
      style={style}
    >
      {icon && <span className="btn-icon">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}

export function BackBar({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  return (
    <div className="backbar">
      <button className="round back" onClick={tap(onBack)} aria-label="Back">
        ←
      </button>
      <h2 className="backbar-title">{title}</h2>
      <div className="backbar-right">{right}</div>
    </div>
  );
}

export function TubArt({ cosmetic, size = 78, className = '' }: { cosmetic: Cosmetic; size?: number; className?: string }) {
  const tub = findTub(cosmetic.tub);
  const hat = findHat(cosmetic.hat);
  return (
    <div
      className={`tub-art ${className}`}
      style={
        {
          width: size,
          height: size * 0.86,
          '--body': tub.body,
          '--trim': tub.trim,
          '--water': tub.water,
          '--feet': tub.feet,
        } as CSSProperties
      }
    >
      <div className="ta-glow" />
      <div className="ta-head">
        <div className="ta-eye left" />
        <div className="ta-eye right" />
        <div className="ta-cheek left" />
        <div className="ta-cheek right" />
        {hat.kind !== 'none' && <div className={`ta-hat hat-${hat.kind}`} style={{ background: hat.color }} />}
      </div>
      <div className="ta-water" />
      <div className="ta-shell" />
      <div className="ta-rim" />
      <div className="ta-foot f1" />
      <div className="ta-foot f2" />
    </div>
  );
}

export function LevelPill({ xp }: { xp: number }) {
  const lvl = levelInfo(xp);
  return (
    <div className="pill level-pill">
      <span className="lvl-badge">{lvl.level}</span>
      <div className="lvl-meter">
        <div className="lvl-fill" style={{ width: `${Math.round(lvl.pct * 100)}%` }} />
      </div>
    </div>
  );
}

export function CoinPill({ coins }: { coins: number }) {
  return (
    <div className="pill coin-pill">
      <span className="coin-icon">🪙</span>
      <span>{coins.toLocaleString()}</span>
    </div>
  );
}

export function Bar({ value, color = 'var(--mint)', className = '' }: { value: number; color?: string; className?: string }) {
  return (
    <div className={`bar ${className}`}>
      <div className="bar-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}

export function Toggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button className="toggle-row" onClick={tap(() => onChange(!on))}>
      <div className="toggle-copy">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className={`toggle ${on ? 'on' : ''}`}>
        <div className="knob" />
      </div>
    </button>
  );
}

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`screen ${className}`}>
      <div className="screen-inner">{children}</div>
    </div>
  );
}

export function ModeBadge({ icon, name, accent }: { icon: string; name: string; accent: string }) {
  return (
    <span className="mode-badge" style={{ background: accent + '22', color: accent, borderColor: accent + '55' }}>
      <span>{icon}</span>
      {name}
    </span>
  );
}
