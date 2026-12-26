import { useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  TouchSensor,
  MouseSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragStartEvent, DragOverEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';
import type { Account, ExchangeRates, RateSource } from '../types';
import { walletTotal } from '../utils/wallet';
import { formatCurrency } from '../utils/currencies';
import WalletCard from './WalletCard';

interface WalletTabProps {
  accounts: Account[];
  exchangeRates: ExchangeRates;
  rateSource: RateSource;
  defaultCurrency: string;
  frontId: string | null; // the card last brought forward; the first one otherwise
  onBringForward: (id: string | null) => void;
  onAddAccount: () => void;
  onSelectAccount: (id: string) => void;
  onReorderAccounts: (ids: string[]) => void;
}

type FilterType = 'all' | 'debit' | 'credit' | 'investments';

const FILTERS: Record<FilterType, { label: string; total: string; description: string; types?: Account['type'][] }> = {
  all: { label: 'All', total: 'Net worth', description: 'Assets minus credit-card debt' },
  debit: { label: 'Debit', total: 'Debit total', description: 'Debit and e-wallet balances', types: ['debit', 'ewallet'] },
  credit: { label: 'Credit', total: 'Credit total', description: 'Total owed across credit cards', types: ['credit'] },
  investments: { label: 'Investments', total: 'Investments total', description: 'Stock and crypto holdings', types: ['stocks', 'crypto'] },
};

// More cards than this fold behind "Show all".
const STACK_SIZE = 6;

function StackedCard({ account, depth, sortable, onClick }: {
  account: Account;
  depth: number; // 0 is the front card
  sortable: boolean;
  onClick: () => void;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: account.id, disabled: !sortable });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className="card-slot"
      style={{ '--depth': depth, transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : undefined } as CSSProperties}
    >
      <WalletCard account={account} behind={depth > 0} onClick={onClick} />
    </div>
  );
}

export default function WalletTab({
  accounts,
  exchangeRates,
  rateSource,
  defaultCurrency,
  frontId,
  onBringForward,
  onAddAccount,
  onSelectAccount,
  onReorderAccounts,
}: WalletTabProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [showAll, setShowAll] = useState(false);
  const [motion, setMotion] = useState('dealing'); // the cards slide in when the tab opens, and one at a time when picked
  const [dragged, setDragged] = useState<{ id: string; ids: string[] } | null>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  const { total, description, types } = FILTERS[filter];
  const filtered = types ? accounts.filter((a) => types.includes(a.type)) : accounts;
  const filteredTotal = formatCurrency(walletTotal(filtered, defaultCurrency, exchangeRates, filter === 'credit'), defaultCurrency);
  const converted = filtered.some((a) => a.currency !== defaultCurrency);

  // Front card first.
  const front = filtered.find((a) => a.id === frontId) ?? filtered[0];
  const ordered = front ? [front, ...filtered.filter((a) => a !== front)] : [];
  const foldable = ordered.length > STACK_SIZE;
  const visible = foldable && !showAll ? ordered.slice(0, STACK_SIZE) : ordered;
  const shown = dragged ? dragged.ids.flatMap((id) => ordered.find((a) => a.id === id) ?? []) : visible;
  const sortable = filter === 'all' && accounts.length > 1;

  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: 500, tolerance: 5 } }),
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
  );

  const bringForward = (id: string) => {
    flushSync(() => {
      setMotion('picked');
      setShowAll(false);
      onBringForward(id);
    });
    // The card moved to the end of the stack. Keep the keyboard on it, and keep it in view.
    const card = stackRef.current?.querySelector<HTMLElement>('.wallet-card:not(.behind)');
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest' });
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    setMotion('');
    setDragged({ id: String(active.id), ids: visible.map((a) => a.id) });
  };

  // The places in the stack never move, only the cards in them, so the order can follow the pointer.
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDragged((d) => {
      const to = d ? d.ids.indexOf(String(over.id)) : -1;
      return d && to !== -1 ? { ...d, ids: arrayMove(d.ids, d.ids.indexOf(String(active.id)), to) } : d;
    });
  };

  const handleDragEnd = () => {
    if (dragged && dragged.ids.some((id, i) => id !== visible[i]?.id)) {
      onReorderAccounts([...dragged.ids, ...ordered.slice(visible.length).map((a) => a.id)]);
      onBringForward(null);
    }
    setDragged(null);
  };

  const draggedAccount = dragged && ordered.find((a) => a.id === dragged.id);

  return (
    <div className="workspace wallet animate-fade-in">
      <div className="page-title">
        <h1>Wallet</h1>
      </div>
      <div className="wallet-side">
        <div className="wallet-summary art-panel">
          <img src="/art/fox.webp" alt="" />
          <p className="eyebrow">{total} · {defaultCurrency}</p>
          <h2 style={{ '--length': filteredTotal.length } as CSSProperties}>{filteredTotal}</h2>
          <p className="text-sm">{description}</p>
          {converted && <p className="text-xs mt-2">Estimate using {rateSource === 'fallback' ? 'fallback' : rateSource === 'cache' ? 'cached' : 'current'} exchange rates</p>}
        </div>
        {accounts.length > 1 && (
          <div className="quest-filters" role="group" aria-label="Account type">
            {(Object.keys(FILTERS) as FilterType[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => { setFilter(key); setShowAll(false); setMotion('dealing'); }}
                aria-pressed={filter === key}
              >
                {FILTERS[key].label}
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="my-cards" aria-labelledby="my-cards">
        <div className="my-cards-head">
          <h2 id="my-cards">My cards</h2>
          <button type="button" onClick={onAddAccount}><Plus size={15} /> Add account</button>
        </div>
        {!front && (
          <div className="no-cards">
            <b>{accounts.length === 0 ? 'No accounts yet' : 'No accounts in this category'}</b>
            <p>Add a bank account, cash wallet, credit card or investment.</p>
          </div>
        )}
        {foldable && (
          <button type="button" className="my-cards-more" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
            {showAll ? 'Show fewer' : `Show all ${ordered.length} cards`}
          </button>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDragged(null)}
        >
          <SortableContext items={shown.map((a) => a.id)} strategy={() => null}>
            {/* The front card is the lowest on screen, so the stack is drawn from the back. */}
            <div key={filter} ref={stackRef} className={'card-stack ' + motion}>
              {shown.map((account, depth) => (
                <StackedCard
                  key={account.id}
                  account={account}
                  depth={depth}
                  sortable={sortable}
                  onClick={() => (depth === 0 ? onSelectAccount(account.id) : bringForward(account.id))}
                />
              )).reverse()}
            </div>
          </SortableContext>
          <DragOverlay>
            {draggedAccount && <div className="card-lifted"><WalletCard account={draggedAccount} behind={dragged.ids[0] !== dragged.id} /></div>}
          </DragOverlay>
        </DndContext>
        {ordered.length > 1 && (
          <p className="my-cards-note">
            Tap a card to bring it forward.{sortable && ' Hold and drag to rearrange.'}
          </p>
        )}
      </section>
    </div>
  );
}
