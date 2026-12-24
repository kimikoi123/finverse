import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  Award,
  CalendarDays,
  Check,
  Coins,
  Compass,
  Crown,
  Eye,
  Flame,
  Gem,
  LockKeyhole,
  MoonStar,
  MountainSnow,
  Pin,
  Shirt,
  ShoppingBag,
  Sparkles,
  Sprout,
  Sun,
  Telescope,
  Trophy,
} from 'lucide-react';
import type { QuestBoardModel } from '../hooks/useQuests';
import type { Outfit } from '../types';
import { companions } from '../utils/companions';
import { type Badge, type ShopItem, outfits, owns, portraitPath, shop, xpPerCoin } from '../utils/adventure';
import CompanionPicker from './CompanionPicker';
import { Aura, CompanionArt } from './CompanionArt';

type Props = { board: QuestBoardModel };

const medals = {
  start: [Sparkles, '#ffbd56'],
  check: [Flame, '#ff8858'],
  audit: [Telescope, '#87d6ff'],
  saver: [Sprout, '#a6ef74'],
  half: [MountainSnow, '#73ebe0'],
  peak: [Trophy, '#ffd652'],
  month: [MoonStar, '#b198ff'],
  custom: [Compass, '#78c6ff'],
  shop: [Gem, '#fb97d9'],
  plan: [CalendarDays, '#91ebc2'],
  sun: [Sun, '#ff9d5f'],
  legend: [Crown, '#e49cff'],
} as const satisfies Record<Badge['id'], readonly [typeof Award, string]>;

export function BadgeIcon({ badge, size = 20 }: { badge: Badge; size?: number }) {
  const Icon = medals[badge.id][0];
  return <Icon size={size} aria-hidden="true" />;
}

export function BadgeCollection({ board }: Props) {
  const { badges, earned, pinned } = board.adventure;
  return (
    <section>
      <div className="collection-heading">
        <div>
          <h2>
            {earned.length} of {badges.length} unlocked
          </h2>
          <p>Claim quest rewards to collect badges. Pin a favorite to your quest board.</p>
        </div>
        <div className="progress-track">
          <div style={{ width: (earned.length / badges.length) * 100 + '%' }} />
        </div>
      </div>
      <div className="badge-grid">
        {badges.map((badge) => {
          const isPinned = pinned?.id === badge.id;
          return (
            <article
              key={badge.id}
              className={'badge-card' + (badge.earned ? ' earned' : '')}
              style={{ '--metal': medals[badge.id][1] } as CSSProperties}
            >
              <div className="medal">
                <BadgeIcon badge={badge} size={34} />
              </div>
              <h3>{badge.title}</h3>
              <p>{badge.hint}</p>
              {badge.earned ? (
                <button
                  className="pin-badge"
                  aria-label={'Pin ' + badge.title}
                  aria-pressed={isPinned}
                  onClick={() => board.pin(badge.id)}
                >
                  <Pin size={14} fill={isPinned ? 'currentColor' : 'none'} /> {isPinned ? 'Pinned' : 'Pin badge'}
                </button>
              ) : (
                <div className="badge-progress">
                  <LockKeyhole size={13} />
                  <div className="progress-track">
                    <div style={{ width: (badge.value / badge.target) * 100 + '%' }} />
                  </div>
                  {badge.value} / {badge.target}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Preview({
  board,
  outfit,
  item,
  title,
  children,
}: Props & {
  outfit?: Outfit;
  item?: ShopItem;
  title: string;
  children: ReactNode;
}) {
  const { scene, companion } = board.adventure;
  return (
    <section className="art-panel outfit-preview" data-scene={item?.slot === 'scene' ? item.id : scene.id}>
      <CompanionArt board={board} outfit={outfit} aura={item?.slot === 'aura' ? item.id : undefined} />
      <div className="preview-info" aria-live="polite">
        <div className="eyebrow">
          <Sparkles size={14} /> {companions[companion].name} · Lv. {board.level}
        </div>
        <h2>{title}</h2>
        {children}
      </div>
    </section>
  );
}

function OutfitPicker({ board }: Props) {
  const { companion, outfit } = board.adventure;
  const [preview, setPreview] = useState<Outfit | null>(null);
  const selected = outfits.find((o) => o.id === preview) ?? outfit;
  const locked = selected.level > board.level;
  const auto = !board.state.outfits?.[companion];
  return (
    <div className="customize-layout">
      <Preview board={board} outfit={selected.id} title={selected.name}>
        {locked ? (
          <p>
            <LockKeyhole size={15} /> Unlocks at level {selected.level}
          </p>
        ) : selected.id === outfit.id ? (
          <p>
            <Check size={16} /> Equipped
          </p>
        ) : (
          <button className="bright-btn" onClick={() => board.wear(selected.id)}>
            <Shirt size={17} /> Equip outfit
          </button>
        )}
      </Preview>
      <div className="customize-options">
        <section>
          <h2>Choose your companion</h2>
          <CompanionPicker selected={companion} onSelect={board.selectCompanion} />
        </section>
        <section>
          <h2>Outfit collection</h2>
          <div className="outfit-list">
            {outfits.map((o) => (
              <button key={o.id} aria-pressed={selected.id === o.id} onClick={() => setPreview(o.id)}>
                <span className={'costume-thumb ' + o.id}>
                  <img src={portraitPath(companion, o.id)} alt="" />
                </span>
                <b>{o.name}</b>
                <span>
                  {o.level > board.level ? (
                    <>
                      <LockKeyhole size={13} /> Lv. {o.level}
                    </>
                  ) : o.id === outfit.id ? (
                    <>
                      <Check size={14} /> Equipped
                    </>
                  ) : (
                    <>
                      <Eye size={14} /> Preview
                    </>
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
        <label className="evolve-option">
          <input
            type="checkbox"
            checked={auto}
            onChange={() => {
              setPreview(null);
              void board.wear(auto ? outfit.id : undefined);
            }}
          />
          <span>
            Auto-evolve {companions[companion].name}
            <small>Equip the newest outfit as you level up. Choosing an outfit turns this off.</small>
          </span>
        </label>
      </div>
    </div>
  );
}

export function Wardrobe({ board }: Props) {
  return <OutfitPicker key={board.adventure.companion} board={board} />;
}

export function RewardShop({ board }: Props) {
  const { scene, aura, coins } = board.adventure;
  const [selection, setSelection] = useState<ShopItem | null>(null);
  const item = selection ?? scene;
  const equipped = (i: ShopItem) => i.id === scene.id || i.id === aura.id;
  const owned = owns(board.state, item);
  const cost = owned ? 0 : item.price;
  return (
    <div className="customize-layout">
      <div className="shop-preview">
        <Preview board={board} item={item} title={item.name}>
          {equipped(item) ? (
            <p>
              <Check size={16} /> Equipped
            </p>
          ) : cost > coins ? (
            <p>
              <Coins size={16} /> Need {cost - coins} more coin{cost - coins === 1 ? '' : 's'}
            </p>
          ) : (
            <button className="bright-btn" onClick={() => board.equip(item.id, !owned)}>
              <ShoppingBag size={16} /> {owned ? 'Equip' : 'Buy & equip · ' + cost + ' coins'}
            </button>
          )}
        </Preview>
        <p className="coin-note">
          <Coins size={19} /> Earn 1 coin per {xpPerCoin} XP claimed. Select a cosmetic to preview it. Coins have no
          cash value.
        </p>
      </div>
      <div className="customize-options">
        {(['scene', 'aura'] as const).map((slot) => (
          <section key={slot}>
            <h2>{slot === 'scene' ? 'Backgrounds' : 'Companion auras'}</h2>
            <div className="shop-list">
              {shop
                .filter((i) => i.slot === slot)
                .map((i) => (
                  <button key={i.id} aria-pressed={item.id === i.id} onClick={() => setSelection(i)}>
                    <span className="shop-image">
                      {i.slot === 'scene' ? <img alt="" src={'/art/' + i.id + '.webp'} /> : <Aura id={i.id} />}
                    </span>
                    <b>{i.name}</b>
                    <span>
                      {equipped(i) ? (
                        <>
                          <Check size={14} /> Equipped
                        </>
                      ) : owns(board.state, i) ? (
                        'Owned'
                      ) : (
                        <>
                          <Coins size={14} /> {i.price} coins
                        </>
                      )}
                    </span>
                  </button>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
