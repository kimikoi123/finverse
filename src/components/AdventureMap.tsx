import { useRef, useState, type ReactNode } from 'react';
import { Anchor, Check, Compass, Flag, Trophy } from 'lucide-react';
import type { QuestBoardModel } from '../hooks/useQuests';
import { goalProgress, milestoneId, milestones } from '../utils/quests';
import { formatSavingsGap } from '../utils/currencies';

const ports = [
  { name: 'Haven Harbor', x: 15, y: 77 },
  { name: 'Blossom Shrine', x: 24, y: 41 },
  { name: 'Shell Beach', x: 49, y: 62 },
  { name: 'Harbor Wheel', x: 66, y: 37 },
  { name: 'Sunset Lighthouse', x: 85, y: 54 },
];

const route = [{ percent: 0, xp: 0 }, ...milestones].map((m, i) => ({ ...m, ...ports[i]! }));

function Route({ percent }: { percent: number }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {route.slice(1).map((stop, i) => {
        const from = route[i]!;
        const covered = Math.max(
          0,
          Math.min(100, (100 * (percent - from.percent)) / (stop.percent - from.percent)),
        );
        const d =
          'M' +
          from.x +
          ' ' +
          from.y +
          ' Q' +
          (from.x + stop.x) / 2 +
          ' ' +
          (Math.min(from.y, stop.y) - 4) +
          ' ' +
          stop.x +
          ' ' +
          stop.y;
        return (
          <g key={stop.percent} fill="none">
            <path d={d} stroke="#2b160cb3" strokeWidth="7" vectorEffect="non-scaling-stroke" />
            <path d={d} stroke="#fff" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeDasharray="5 5" />
            {covered > 0 && (
              <path
                d={d}
                pathLength="100"
                stroke="var(--copper)"
                strokeWidth="0.65"
                strokeDasharray={covered + ' 100'}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function AdventureMap({ board, children }: { board: QuestBoardModel; children: ReactNode }) {
  const information = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const { featured: goal, accounts } = board;
  const stats = goal && goalProgress(goal, accounts);
  const percent = stats?.percent ?? 0;
  const next = !stats?.valid ? route[0]! : (route.find((s) => s.percent > percent) ?? route[route.length - 1]!);
  const current = route.find((s) => s.percent === selected) ?? next;
  const claimed = (threshold: number) => goal && board.state.claims[milestoneId(goal.id, threshold)];
  const remaining =
    goal && stats?.valid && current.percent > percent
      ? formatSavingsGap((goal.targetAmount * current.percent) / 100 - stats.saved, goal.currency)
      : null;
  return (
    <div className="route-layout">
      <section className="route-panel">
        <div className="island-map" role="group" aria-label="Savings milestones">
          <img
            src="/art/islands.webp"
            alt="A seaside village, cherry trees, beach, and Ferris wheel on the way to Sunset Lighthouse"
          />
          <Route percent={percent} />
          {route.map((stop, i) => {
            const reached = stop.percent <= percent;
            return (
              <button
                key={stop.percent}
                style={{ left: stop.x + '%', top: stop.y + '%' }}
                className={reached ? 'reached' : ''}
                aria-pressed={current === stop}
                aria-label={stop.name + ', ' + stop.percent + '%' + (reached ? ', reached' : '')}
                onClick={() => setSelected(stop.percent)}
              >
                <span>
                  {!i ? (
                    <Anchor size={17} />
                  ) : reached ? (
                    <Check size={19} />
                  ) : stop.percent === 100 ? (
                    <Trophy size={16} />
                  ) : (
                    i
                  )}
                </span>
                <b>{i ? stop.percent + '%' : 'Start'}</b>
              </button>
            );
          })}
        </div>
        <div ref={information} className="route-info" aria-live="polite">
          <div className="eyebrow">
            <Compass size={16} />{' '}
            {current.percent === 0
              ? 'Starting point'
              : current.percent <= percent
                ? 'Destination reached'
                : current === next
                  ? 'Next stop'
                  : 'On the horizon'}
          </div>
          <h2>{current.name}</h2>
          <p>
            {!goal
              ? 'Create a savings goal to start exploring the islands.'
              : !stats?.valid
                ? 'Review your goal in Plan to resume this journey.'
                : current.percent === 0
                  ? 'Each savings goal has its own journey. Tap an island to explore.'
                  : remaining
                    ? remaining + ' to go until you reach ' + current.percent + '% of your goal.'
                    : 'You’ve reached the ' + current.percent + '% milestone for ' + goal.name + '.'}
          </p>
          {current.xp > 0 && (
            <strong>
              <Flag size={15} />{' '}
              {claimed(current.percent)
                ? current.xp + ' XP claimed'
                : '+' +
                  current.xp +
                  ' XP' +
                  (current.percent <= percent ? ' ready to claim' : ' at ' + current.percent + '%')}
            </strong>
          )}
        </div>
      </section>
      <div className="route-actions">
        {children}
        <div className="stop-list">
          {route.slice(1).map((stop) => (
            <button
              key={stop.percent}
              aria-pressed={current === stop}
              onClick={() => {
                setSelected(stop.percent);
                information.current?.scrollIntoView({ block: 'nearest' });
              }}
            >
              <span>{stop.percent <= percent ? <Check size={16} /> : stop.percent + '%'}</span>
              <b>{stop.name}</b>
              <small>
                {claimed(stop.percent) ? 'Claimed' : stop.percent <= percent ? 'Ready' : '+' + stop.xp + ' XP'}
              </small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
