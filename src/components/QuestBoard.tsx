import { useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  Check,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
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
import { companions } from '../utils/companions';
import { goalProgress, levelSize, type Quest } from '../utils/quests';
import { formatCurrency } from '../utils/currencies';
import { parseISODateLocal } from '../utils/dates';
import ConfirmDialog from './ui/ConfirmDialog';

interface Props {
  board: QuestBoardModel;
  onNewGoal: () => void;
  onManageGoals: () => void;
  onSaveMoney: (goal: Goal) => void;
  onSettings: () => void;
}

const icons = {
  review: ClipboardCheck,
  plan: Target,
  audit: ReceiptText,
  calendar: CalendarCheck2,
  goal: Trophy,
  custom: Flag,
};
const filters = ['All', 'Daily', 'Weekly', 'Milestones', 'Completed'] as const;

function Player({ board, onSettings }: Pick<Props, 'board' | 'onSettings'>) {
  const { preferences, xp, level, checkIns, rank } = board;
  const buddy = companions[preferences.companion ?? 'ren'];
  return (
    <section className="player art-panel">
      <button onClick={onSettings} aria-label="Change companion in Settings" title="Change companion in Settings">
        <img className={'buddy ' + buddy.id} src={'/art/' + buddy.id + '.webp'} alt={buddy.name} />
      </button>
      <div className="player-copy">
        <div className="eyebrow">
          <Sparkles size={15} /> Level {level}
        </div>
        <h2 className="truncate">{preferences.displayName}</h2>
        <p className="flex items-center gap-1.5 text-sm text-amber-200">
          <Award size={16} />
          {rank}
        </p>
        <div className="progress-track mt-5 mb-2">
          <div style={{ width: ((xp % levelSize) / levelSize) * 100 + '%' }} />
        </div>
        <p className="text-xs font-semibold">
          {xp % levelSize} / {levelSize} XP to level {level + 1}
        </p>
        <div className="mt-4 flex items-center gap-1.5 text-xs text-slate-200">
          <CalendarCheck2 size={15} />
          {checkIns} check-in{checkIns === 1 ? '' : 's'} · {xp} total XP
        </div>
      </div>
    </section>
  );
}

export function Campaign({ board, onNewGoal, onManageGoals, onSaveMoney }: Omit<Props, 'onSettings'>) {
  const { featured: goal, goals, accounts } = board;
  const stats = goal && goalProgress(goal, accounts);
  const canAdd = goal && stats?.valid && !stats.linked && stats.percent < 100;
  return (
    <section className="campaign art-panel">
      <div className="eyebrow">
        <Flag size={15} /> Main quest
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
              <div className="flex gap-2 items-center my-3">
                <div className="progress-track flex-1">
                  <div style={{ width: stats.percent + '%' }} />
                </div>
                <b className="text-xs">{stats.percent}%</b>
              </div>
              <p className="text-slate-200">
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
            <button className="ghost-btn" onClick={onManageGoals}>
              Manage goals <ChevronRight size={15} />
            </button>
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
  onDelete,
  onGoal,
}: {
  quest: Quest;
  board: QuestBoardModel;
  onDelete?: (id: string) => void;
  onGoal?: () => void;
}) {
  const { id, title, kind, xp, done, hint, manual, customId, icon } = quest;
  const claimed = Boolean(board.state.claims[id]);
  const Icon = icons[icon];
  const interactive = manual && !claimed;
  const goalLink = icon === 'goal' && !done && onGoal;
  const Action = interactive || goalLink ? 'button' : 'div';
  return (
    <div className={'quest-row' + (done ? ' done' : '')}>
      <Action
        className="quest-action"
        onClick={interactive ? () => board.toggle(quest) : goalLink || undefined}
        role={interactive ? 'checkbox' : undefined}
        aria-checked={interactive ? done : undefined}
      >
        {manual && <span className="tick">{done && <Check size={15} strokeWidth={3} />}</span>}
        <span className={'quest-icon ' + icon}>
          <Icon size={21} />
        </span>
        <span className="flex flex-col gap-1 min-w-0 grow">
          <b>{title}</b>
          <span className="quest-hint">{hint}</span>
          <span className="quest-tags">
            <span>{kind}</span>
            <span>
              <Star size={13} fill="currentColor" /> +{xp} XP
            </span>
            {done && (
              <span>
                <CircleCheck size={13} />
                {claimed ? 'Claimed' : 'Ready'}
              </span>
            )}
            {!manual && !done && !goalLink && <span>Auto</span>}
          </span>
        </span>
        {goalLink && <ChevronRight size={17} className="shrink-0 text-text-secondary" />}
      </Action>
      {customId && onDelete && (
        <button
          className="icon-btn hover:text-danger"
          aria-label={'Delete ' + title}
          onClick={() => onDelete(customId)}
        >
          <Trash2 size={17} />
        </button>
      )}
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
      <strong className="ml-auto">+{board.available} XP</strong>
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
      <div className="flex items-center gap-3 text-xs mb-4 font-semibold">
        <span className="text-primary">Lv. {board.level}</span>
        <div className="progress-track grow">
          <div style={{ width: percent + '%' }} />
        </div>
        <span className="text-text-secondary">
          {board.xp % levelSize} / {levelSize} XP
        </span>
      </div>
      <div className="grid gap-2.5">
        {daily.slice(0, 3).map((quest) => (
          <QuestRow key={quest.id} quest={quest} board={board} />
        ))}
        {daily.length > 3 && (
          <button onClick={onOpen} className="text-sm text-primary">
            See all {daily.length} daily quests
          </button>
        )}
        <Rewards board={board} />
      </div>
    </section>
  );
}

export default function QuestBoard(props: Props) {
  const { board, onNewGoal, onManageGoals } = props;
  const [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<QuestProgress['custom'][number]['frequency']>('once');
  const { quests, state } = board;
  const completed = Object.entries({ ...state.claims, ...board.ready }).sort(([, a], [, b]) =>
    b.date.localeCompare(a.date),
  );
  const visible = quests.filter(
    (q) => filter === 'All' || filter === q.kind || (filter === 'Milestones' && q.kind === 'Milestone'),
  );

  return (
    <div className="workspace animate-fade-in">
      <div className="page-title">
        <h1>Quest board</h1>
        <button className="primary-btn" onClick={() => setAdding(!adding)} aria-expanded={adding}>
          {adding ? <X size={17} /> : <Plus size={17} />}
          {adding ? 'Cancel' : 'New quest'}
        </button>
      </div>
      <div className={adding ? 'board-layout adding' : 'board-layout'}>
        <div className="grid gap-5 content-start min-w-0">
          <Player board={board} onSettings={props.onSettings} />
          <Campaign {...props} />
        </div>
        <section className="min-w-0">
          {adding && (
            <form
              className="new-quest animate-slide-up"
              onSubmit={(e) => {
                e.preventDefault();
                if (!title.trim()) return;
                void board.add(title.trim(), frequency);
                setAdding(false);
                setFilter(frequency === 'once' ? 'Milestones' : frequency === 'daily' ? 'Daily' : 'Weekly');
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
          <div className="grid gap-3">
            <Rewards board={board} />
            {filter === 'Completed' ? (
              completed.length === 0 ? (
                <p className="text-sm text-text-secondary py-8 text-center">Check off a quest to see it here.</p>
              ) : (
                completed.map(([id, reward]) => (
                  <div key={id} className="flex gap-3 items-center text-sm border-b border-border py-3">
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
              visible.map((quest) => (
                <QuestRow
                  key={quest.id}
                  quest={quest}
                  board={board}
                  onDelete={setDeleting}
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
