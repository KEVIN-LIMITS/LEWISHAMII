import { FARTS, HATS, POSES, RARITY_COLORS, TRAILS, TUBS } from '../../shared/cosmetics';
import type { Cosmetic } from '../../shared/types';
import { evaluateAchievements, ownCount } from '../profile';
import { setCosmetic } from '../store';
import { useApp, updateProfile, toast, setState } from '../store';
import { audio } from '../audio';
import { BackBar, Btn, CoinPill, LevelPill, Screen, TubArt } from './Shared';

type Tab = 'tub' | 'hat' | 'trail' | 'fart' | 'pose';

type ShopItem = {
  id: string;
  name: string;
  cost: number;
  rarity: string;
  blurb?: string;
};

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'tub', label: 'Bathtubs', icon: '🛁' },
  { id: 'hat', label: 'Hats', icon: '🎩' },
  { id: 'trail', label: 'Trails', icon: '✨' },
  { id: 'fart', label: 'Farts', icon: '💨' },
  { id: 'pose', label: 'Poses', icon: '🕺' },
];

const LISTS: Record<Tab, ShopItem[]> = {
  tub: TUBS.map((t) => ({ id: t.id, name: t.name, cost: t.cost, rarity: t.rarity, blurb: t.blurb })),
  hat: HATS.map((t) => ({ id: t.id, name: t.name, cost: t.cost, rarity: t.rarity })),
  trail: TRAILS.map((t) => ({ id: t.id, name: t.name, cost: t.cost, rarity: t.rarity })),
  fart: FARTS.map((t) => ({ id: t.id, name: t.name, cost: t.cost, rarity: t.rarity })),
  pose: POSES.map((t) => ({ id: t.id, name: t.name, cost: t.cost, rarity: t.rarity })),
};

export function ShopScreen() {
  const profile = useApp((s) => s.profile);
  const tab = useApp((s) => s.shopTab);
  const items = LISTS[tab];
  const owned = profile.owned[tab];
  const equipped = profile.cosmetic[tab as keyof Cosmetic];

  const buy = (item: ShopItem) => {
    if (owned.includes(item.id)) {
      setCosmetic({ [tab]: item.id } as Partial<Cosmetic>);
      audio.play('click');
      toast(`${item.name} equipped`, 'good');
      return;
    }
    if (profile.coins < item.cost) {
      toast('Not enough coins — win some matches!', 'bad');
      audio.play('bump');
      return;
    }
    let unlocked: string[] = [];
    updateProfile((p) => {
      p.coins -= item.cost;
      p.owned[tab].push(item.id);
      p.cosmetic = { ...p.cosmetic, [tab]: item.id };
      unlocked = evaluateAchievements(p);
    });
    setCosmetic({ [tab]: item.id } as Partial<Cosmetic>);
    audio.play('unlock');
    toast(`${item.name} unlocked and equipped!`, 'good');
    for (const a of unlocked) toast(`Achievement complete! +coins`, 'good');
  };

  const preview = (item: ShopItem): Cosmetic => ({ ...profile.cosmetic, [tab]: item.id });

  return (
    <Screen>
      <BackBar
        title="Customise"
        onBack={() => setState({ screen: 'menu' })}
        right={
          <div className="top-pills">
            <LevelPill xp={profile.xp} />
            <CoinPill coins={profile.coins} />
          </div>
        }
      />

      <div className="shop-hero">
        <TubArt cosmetic={profile.cosmetic} size={132} />
        <div>
          <h3>{profile.name}</h3>
          <p className="hint">
            {ownCount(profile)} cosmetics collected · Level {Math.floor(Math.sqrt(profile.xp / 90)) + 1}
          </p>
          <div className="equip-strip">
            {(['tub', 'hat', 'trail', 'fart', 'pose'] as Tab[]).map((k) => (
              <span key={k} className="equip-chip">
                {TABS.find((t) => t.id === k)?.icon}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="tab-row scroll">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => {
              audio.play('click');
              setState({ shopTab: t.id });
            }}
          >
            <span>{t.icon}</span> {t.label}
          </button>
        ))}
      </div>

      <div className="shop-grid">
        {items.map((item) => {
          const isOwned = owned.includes(item.id);
          const isEquipped = equipped === item.id;
          const affordable = profile.coins >= item.cost;
          return (
            <div
              key={item.id}
              className={`shop-card ${isEquipped ? 'equipped' : ''}`}
              style={{ borderColor: RARITY_COLORS[item.rarity] + (isEquipped ? '' : '55') }}
            >
              <div className="shop-preview">
                {tab === 'tub' || tab === 'hat' ? (
                  <TubArt cosmetic={preview(item)} size={92} />
                ) : tab === 'trail' ? (
                  <div
                    className="swatch"
                    style={{ background: `radial-gradient(circle at 40% 40%, ${TRAILS.find((t) => t.id === item.id)?.color}, ${TRAILS.find((t) => t.id === item.id)?.color2})` }}
                  >
                    ✨
                  </div>
                ) : tab === 'fart' ? (
                  <div
                    className="swatch"
                    style={{
                      background: `radial-gradient(circle at 40% 40%, ${FARTS.find((t) => t.id === item.id)?.color}, ${FARTS.find((t) => t.id === item.id)?.color2})`,
                    }}
                  >
                    💨
                  </div>
                ) : (
                  <div className="swatch pose">{POSES.find((t) => t.id === item.id)?.kind === 'flex' ? '💪' : '🕺'}</div>
                )}
              </div>
              <div className="shop-name">{item.name}</div>
              <div className="shop-rarity" style={{ color: RARITY_COLORS[item.rarity] }}>
                {item.rarity}
              </div>
              {isEquipped ? (
                <div className="equipped-tag">EQUIPPED</div>
              ) : isOwned ? (
                <Btn size="sm" variant="ghost" onClick={() => buy(item)}>
                  Equip
                </Btn>
              ) : (
                <Btn size="sm" variant={affordable ? 'gold' : 'ghost'} onClick={() => buy(item)}>
                  🪙 {item.cost}
                </Btn>
              )}
            </div>
          );
        })}
      </div>
      <p className="hint center">Every cosmetic is earnable just by playing. No wallet-draining nonsense here.</p>
    </Screen>
  );
}
