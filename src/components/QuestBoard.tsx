import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  Check,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Coins,
  Info,
  ListChecks,
  Map as MapIcon,
  Medal,
  PieChart,
  Shirt,
  ShoppingBag,
  Flag,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type { Goal, QuestProgress } from '../types';
import type { QuestBoardModel } from '../hooks/useQuests';
import AdventureMap from './AdventureMap';
import { CompanionArt } from './CompanionArt';
import { BadgeCollection, BadgeIcon, RewardShop, Wardrobe } from './CompanionRewards';
import { coinsFor } from '../utils/adventure';
import { goalProgress, levelSize, type Quest } from '../utils/quests';
import { formatCurrency } from '../utils/currencies';
import { parseISODateLocal } from '../utils/dates';
import ConfirmDialog from './ui/ConfirmDialog';

interface Props {
  board: QuestBoardModel;
  onNewGoal: () => void;
  onManageGoals: () => void;
  onSaveMoney: (goal: Goal) => void;
  onManageBudgets: () => void;
  onOpenAccount: (id: string) => void;
}

const icons = {
  review: ClipboardCheck,
  plan: Target,
  audit: ReceiptText,
  calendar: CalendarCheck2,
  goal: Trophy,
  custom: Flag,
  budget: PieChart,
};
const filters = ['All', 'Completed'] as const;
const kinds: Quest['kind'][] = ['Daily', 'Weekly', 'Monthly', 'Milestone'];

const sections = [
  { name: 'Board', title: 'Quest board', icon: ListChecks },
  { name: 'Map', title: 'Adventure map', icon: MapIcon },
  { name: 'Badges', title: 'Badges', icon: Medal },
  { name: 'Outfits', title: 'Companion outfits', icon: Shirt },
  { name: 'Shop', title: 'Reward shop', icon: ShoppingBag },
] as const;

function Player({ board, onOutfits }: { board: QuestBoardModel; onOutfits: () => void }) {
  const { preferences, xp, level, checkIns, rank } = board;
  const { pinned, scene } = board.adventure;
  return (
    <section className="player art-panel" data-scene={scene.id}>
      <button onClick={onOutfits} aria-label="Change companion or outfit" title="Change companion or outfit">
        <CompanionArt board={board} />
      </button>
      <div className="player-copy">
        <div className="eyebrow">
          <Sparkles size={15} /> Level {level}
        </div>
        <div className="player-name">
          <h2 className="truncate">{preferences.displayName}</h2>
          <p className="flex items-center gap-1.5 text-sm text-amber-200">
            {pinned ? (
              <>
                <BadgeIcon badge={pinned} size={16} />
                {pinned.title}
              </>
            ) : (
              <>
                <Award size={16} />
                {rank}
              </>
            )}
          </p>
        </div>
        <div className="progress-track mt-5 mb-2">
          <div style={{ width: ((xp % levelSize) / levelSize) * 100 + '%' }} />
        </div>
        <p className="text-xs font-semibold">
          {xp % levelSize} / {levelSize} XP to level {level + 1}
        </p>
        <div className="mt-4 flex items-center gap-1.5 text-xs text-white/85">
          <CalendarCheck2 size={15} />
          {checkIns} check-in{checkIns === 1 ? '' : 's'} · {xp} total XP
        </div>
      </div>
    </section>
  );
}

export function Campaign({
  board,
  onNewGoal,
  onManageGoals,
  onSaveMoney,
  onMap,
  onOpenAccount,
  compact,
}: Pick<Props, 'board' | 'onNewGoal' | 'onManageGoals' | 'onSaveMoney'> & {
  compact?: boolean; // Home: the goal, its progress and one button
  onMap?: () => void;
  onOpenAccount?: Props['onOpenAccount'];
}) {
  const { featured: goal, goals, accounts } = board;
  const stats = goal && goalProgress(goal, accounts);
  const canAdd = goal && stats?.valid && !stats.linked && stats.percent < 100;
  const tipOnly = canAdd && !goal.deadline;
  return (
    <section className="campaign art-panel">
      <div className="flex justify-between items-center">
        <div className="eyebrow">
          <Flag size={15} /> Main quest
        </div>
        {onMap && (
          <button className="map-link" onClick={onMap}>
            <MapIcon size={15} /> View map
          </button>
        )}
      </div>
      {goal && stats ? (
        <>
          {goals.length > 1 ? (
            <select
              aria-label="Main quest"
              className="goal-select"
              value={goal.id}
              onChange={(e) => board.feature(e.target.value)}
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          ) : (
            <h2>{goal.name}</h2>
          )}
          {stats.valid ? (
            <>
              <p>
                {formatCurrency(stats.saved, goal.currency)} of {formatCurrency(goal.targetAmount, goal.currency)}{' '}
                saved
              </p>
              <div className="goal-meter flex gap-2 items-center my-3">
                <div className="progress-track flex-1">
                  <div style={{ width: stats.percent + '%' }} />
                </div>
                <b className="text-xs">{stats.percent}%</b>
              </div>
              {!(compact && tipOnly) && (
                <p className={tipOnly ? 'text-white/85 milestone-tip' : 'text-white/85'}>
                  {stats.percent >= 100
                    ? 'Goal reached!'
                    : stats.linked
                      ? 'Linked to ' + stats.linked.name
                      : 'Up to 500 XP across 4 milestones'}
                  {goal.deadline &&
                    ' · Due ' +
                      parseISODateLocal(goal.deadline).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                </p>
              )}
            </>
          ) : (
            <p>Check your goal’s linked account and currency in Plan.</p>
          )}
          <div className="flex gap-2 flex-wrap mt-4">
            {canAdd && (
              <button className="bright-btn" onClick={() => onSaveMoney(goal)}>
                <Plus size={16} /> Add money
              </button>
            )}
            {stats.valid && stats.linked && onOpenAccount && (
              <button className="bright-btn" onClick={() => onOpenAccount(stats.linked!.id)}>
                View account
              </button>
            )}
            {!(compact && canAdd) && (
              <button className="ghost-btn" onClick={onManageGoals}>
                Manage goals <ChevronRight size={15} />
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <h2>Set your first goal</h2>
          <p>Pick a savings target and earn XP at every milestone.</p>
          <button className="bright-btn mt-5" onClick={onNewGoal}>
            <Plus size={16} /> Create goal
          </button>
        </>
      )}
    </section>
  );
}

function QuestRow({
  quest,
  board,
  compact,
  onDelete,
  onGoal,
  onBudgets,
}: {
  quest: Quest;
  board: QuestBoardModel;
  compact?: boolean; // Home: a plain checklist
  onDelete?: (id: string) => void;
  onGoal?: () => void;
  onBudgets?: () => void;
}) {
  const { id, title, kind, xp, done, hint, manual, customId, icon } = quest;
  const [explained, setExplained] = useState(false);
  const claimed = Boolean(board.state.claims[id]);
  const Icon = icons[icon];
  const interactive = manual && !claimed;
  const goalLink = icon === 'goal' && !done && onGoal;
  const Action = interactive || goalLink ? 'button' : 'div';
  return (
    <div className={'quest-row' + (done ? ' done' : '')} id={customId && 'quest-' + customId}>
      <Action
        className="quest-action"
        onClick={interactive ? () => board.toggle(quest) : goalLink || undefined}
        role={interactive ? 'checkbox' : undefined}
        aria-checked={interactive ? done : undefined}
      >
        {manual && <span className="tick">{done && <Check size={15} strokeWidth={3} />}</span>}
        {!compact && (
          <span className={'quest-icon ' + icon}>
            <Icon size={21} />
          </span>
        )}
        <span className="quest-copy">
          <b>{title}</b>
          {quest.progress && !done && (
            <span className="task-progress">
              <span>
                <span style={{ width: (quest.progress.count / quest.progress.target) * 100 + '%' }} />
              </span>
              {quest.progress.count} of {quest.progress.target}
            </span>
          )}
          <span className="quest-tags">
            {!compact && <span>{kind}</span>}
            <span className="quest-xp">
              <Star size={13} fill="currentColor" /> +{xp} XP
            </span>
            {!compact && (
              <span className="quest-coins">
                <Coins size={13} /> +{coinsFor(xp)} <span className="sr-only">coins</span>
              </span>
            )}
            {done && (
              <span className="quest-state">
                <CircleCheck size={13} />
                {claimed ? 'Claimed' : 'Ready'}
              </span>
            )}
            {!manual && !done && !goalLink && <span>Auto</span>}
          </span>
        </span>
        {goalLink && <ChevronRight size={17} className="shrink-0 text-text-secondary" />}
      </Action>
      {icon === 'budget' && onBudgets && (
        <button className="budget-link" onClick={onBudgets}>
          Open budgets <ChevronRight size={14} />
        </button>
      )}
      {!compact && (
        <button
          className="icon-btn quest-info"
          aria-label={'About ' + title}
          title="What is this?"
          aria-expanded={explained}
          onClick={() => setExplained(!explained)}
        >
          <Info size={17} />
        </button>
      )}
      {customId && onDelete && (
        <button
          className="icon-btn hover:text-danger"
          aria-label={'Delete ' + title}
          onClick={() => onDelete(customId)}
        >
          <Trash2 size={17} />
        </button>
      )}
      {explained && <p className="quest-hint">{hint}</p>}
    </div>
  );
}

function Rewards({ board }: { board: QuestBoardModel }) {
  const count = Object.keys(board.ready).length;
  if (!count) return null;
  return (
    <button className="reward-btn animate-scale-in" onClick={board.claim}>
      <img src="/art/fox.webp" alt="" />
      <span>
        Claim {count} reward{count > 1 ? 's' : ''}
      </span>
      <strong className="ml-auto">
        +{board.available} XP{' '}
        <span>
          <Coins size={14} /> +{board.rewardCoins} <span className="sr-only">coins</span>
        </span>
      </strong>
      <ArrowRight size={17} />
    </button>
  );
}

export function DailyQuests({ board, onOpen }: { board: QuestBoardModel; onOpen: () => void }) {
  const daily = board.quests.filter((q) => q.kind === 'Daily');
  const percent = ((board.xp % levelSize) / levelSize) * 100;
  return (
    <section className="daily-quests">
      <div className="section-title">
        <h2>
          <Sparkles size={20} className="text-primary" />
          Daily quests
        </h2>
        <button onClick={onOpen}>
          Quest board <ArrowRight size={15} />
        </button>
      </div>
      <div className="flex items-center gap-3 text-xs mb-3 font-semibold">
        <span className="text-primary">Lv. {board.level}</span>
        <div className="progress-track grow">
          <div style={{ width: percent + '%' }} />
        </div>
        <span className="text-text-secondary">
          {board.xp % levelSize} / {levelSize} XP
        </span>
      </div>
      {daily.slice(0, 3).map((quest) => (
        <QuestRow compact key={quest.id} quest={quest} board={board} />
      ))}
      {daily.length > 3 && (
        <button onClick={onOpen} className="w-full py-2.5 text-sm text-primary border-t border-border-subtle">
          See all {daily.length} daily quests
        </button>
      )}
      <Rewards board={board} />
    </section>
  );
}

export default function QuestBoard(props: Props) {
  const { board, onNewGoal, onManageGoals } = props;
  const [section, setSection] = useState<(typeof sections)[number]>(sections[0]);
  const open = (name: typeof section.name) => {
    setSection(sections.find((s) => s.name === name) ?? sections[0]);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<QuestProgress['custom'][number]['frequency']>('once');
  const { state } = board;
  const quests = useMemo(
    () => [...board.quests].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind)),
    [board.quests],
  );

  // A new quest lands among the others of its kind, so bring it into view.
  const justAdded = useRef(false);
  const newest = state.custom[state.custom.length - 1]?.id;
  useEffect(() => {
    if (!justAdded.current) return;
    justAdded.current = false;
    document.getElementById('quest-' + newest)?.scrollIntoView({ block: 'center' });
  }, [newest]);

  const completed =
    filter === 'Completed'
      ? Object.entries({ ...state.claims, ...board.ready }).sort(([, a], [, b]) => b.date.localeCompare(a.date))
      : [];

  return (
    <div className="workspace animate-fade-in">
      <div className="page-title quest-heading">
        <h1>{section.title}</h1>
        <button
          className="coin-total"
          onClick={() => open('Shop')}
          aria-label={board.adventure.coins + ' coins, open reward shop'}
        >
          <Coins size={18} /> {board.adventure.coins} <span>coins</span>
        </button>
        {section.name === 'Board' && (
          <button className="primary-btn" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {adding ? <X size={17} /> : <Plus size={17} />}
            {adding ? 'Cancel' : 'New quest'}
          </button>
        )}
      </div>
      <div className="quest-nav" role="group" aria-label="Quest pages">
        {sections.map(({ name, icon: Icon }) => (
          <button key={name} onClick={() => open(name)} aria-pressed={name === section.name}>
            <Icon size={18} /> {name}
          </button>
        ))}
      </div>
      {section.name === 'Map' && (
        <AdventureMap key={board.featured?.id} board={board}>
          <Campaign {...props} />
          <Rewards board={board} />
        </AdventureMap>
      )}
      {section.name === 'Badges' && <BadgeCollection board={board} />}
      {section.name === 'Outfits' && <Wardrobe board={board} />}
      {section.name === 'Shop' && <RewardShop board={board} />}
      {section.name === 'Board' && (
        <div className={adding ? 'board-layout adding' : 'board-layout'}>
          <div className="grid gap-5 content-start min-w-0">
            <Player board={board} onOutfits={() => open('Outfits')} />
            <Campaign {...props} onMap={() => open('Map')} />
          </div>
          <section className="min-w-0">
            {adding && (
              <form
                className="new-quest animate-slide-up"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!title.trim()) return;
                  justAdded.current = true;
                  void board.add(title.trim(), frequency);
                  setAdding(false);
                  setFilter('All');
                  setTitle('');
                }}
              >
                <label className="font-semibold" htmlFor="new-quest">
                  Personal quest
                </label>
                <input
                  id="new-quest"
                  autoFocus
                  required
                  maxLength={90}
                  placeholder="e.g. Pack lunch for work"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <div className="flex gap-2">
                  <select
                    aria-label="Quest frequency"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as typeof frequency)}
                  >
                    <option value="once">One-time milestone</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                  <button disabled={!title.trim()} className="primary-btn">
                    Add quest
                  </button>
                </div>
                <button
                  type="button"
                  className="text-left text-primary font-semibold"
                  onClick={() => {
                    setAdding(false);
                    onNewGoal();
                  }}
                >
                  Track a savings amount instead →
                </button>
              </form>
            )}
            <div className="quest-filters" role="group" aria-label="Filter quests">
              {filters.map((f) => (
                <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
            <div className="quest-list">
              <Rewards board={board} />
              {filter === 'Completed' ? (
                completed.length === 0 ? (
                  <p className="text-sm text-text-secondary py-8 text-center">Check off a quest to see it here.</p>
                ) : (
                  completed.map(([id, reward]) => (
                    <div key={id} className="flex gap-3 items-center text-sm border-t border-border-subtle first:border-0 py-3">
                      <ShieldCheck size={22} className="shrink-0 text-success" />
                      <div className="flex-1 min-w-0 wrap-anywhere">
                        <b>{reward.title}</b>
                        <p className="text-xs text-text-secondary">
                          {reward.date} · {state.claims[id] ? 'Claimed' : 'Ready to claim'}
                        </p>
                      </div>
                      <span className="text-accent font-semibold">+{reward.xp} XP</span>
                    </div>
                  ))
                )
              ) : (
                quests.map((quest) => (
                  <QuestRow
                    key={quest.id}
                    quest={quest}
                    board={board}
                    onDelete={setDeleting}
                    onBudgets={props.onManageBudgets}
                    onGoal={
                      quest.goalId
                        ? onManageGoals
                        : () => {
                            setAdding(false);
                            onNewGoal();
                          }
                    }
                  />
                ))
              )}
            </div>
          </section>
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete personal quest?"
          message="You’ll keep any XP already claimed."
          onConfirm={() => {
            void board.remove(deleting);
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
