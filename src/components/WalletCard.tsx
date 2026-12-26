import type { CSSProperties } from 'react';
import { ChevronRight, TrendingUp } from 'lucide-react';
import type { Account } from '../types';
import { cardTint } from '../utils/accountColors';
import { formatCurrency } from '../utils/currencies';
import { getInstitution } from '../utils/institutions';
import { accountValue, isInvestment } from '../utils/wallet';
import LogoBadge from './ui/LogoBadge';

const TYPE_LABELS: Record<Account['type'], string> = {
  debit: 'Debit',
  credit: 'Credit',
  ewallet: 'E-wallet',
  stocks: 'Stocks',
  crypto: 'Crypto',
};

interface WalletCardProps {
  account: Omit<Account, 'id' | 'sortOrder' | 'createdAt'>;
  behind?: boolean; // only the top edge shows, with the name and the amount
  onClick?: () => void;
}

function Chip() {
  return (
    <svg className="card-chip" viewBox="0 0 44 34" aria-hidden="true">
      <rect x=".5" y=".5" width="43" height="33" rx="7" fill="#d9b98c" />
      <rect x=".5" y=".5" width="43" height="16" rx="7" fill="#fff3dc" opacity=".45" />
      <g fill="none" stroke="#5b3a1e" strokeOpacity=".62" strokeWidth="1.1">
        <path d="M0 12h13M0 22h13M44 12H31M44 22H31M17 0v7M27 0v7M17 34v-7M27 34v-7" />
        <rect x="13" y="7" width="18" height="20" rx="6" />
      </g>
    </svg>
  );
}

function CardFacts({ account }: Pick<WalletCardProps, 'account'>) {
  const { currency, creditLimit = 0, balance } = account;
  const money = (amount: number) => formatCurrency(amount, currency);
  if (isInvestment(account)) {
    return <span>{account.units ?? 0} units at {money(account.pricePerUnit ?? 0)}</span>;
  }
  if (account.type !== 'credit') {
    return account.interestRate != null ? <span>{account.interestRate}% yearly</span> : null;
  }
  const used = creditLimit > 0 ? Math.max(0, (balance / creditLimit) * 100) : null;
  return (
    <>
      {used != null && (
        <>
          <span>{Math.round(used)}% used · {money(Math.max(creditLimit - balance, 0))} left</span>
          <span className="card-meter"><span style={{ width: Math.min(used, 100) + '%' }} /></span>
        </>
      )}
      {account.dueDay != null && <span>Due day {account.dueDay}</span>}
    </>
  );
}

export default function WalletCard({ account, behind = false, onClick }: WalletCardProps) {
  const institution = account.institution ? getInstitution(account.institution) : null;
  const amount = formatCurrency(accountValue(account), account.currency);
  const Tag = onClick ? 'button' : 'div';
  const logo = institution && (
    <LogoBadge logo={institution.logo} name={institution.name} color="rgb(255 255 255 / 18%)" size="sm" variant="rounded" />
  );

  return (
    <Tag
      {...(onClick && { type: 'button' as const, onClick })}
      className={behind ? 'wallet-card behind' : 'wallet-card'}
      style={{ '--card': cardTint(account), '--length': amount.length } as CSSProperties}
    >
      <span className="card-top">
        {logo}
        <b>{account.name}</b>
        {behind ? (
          <span className="card-amount">{amount}<span className="sr-only">, bring this card forward</span></span>
        ) : (
          <small>{[TYPE_LABELS[account.type], account.ticker, account.currency].filter(Boolean).join(' · ')}</small>
        )}
      </span>
      {!behind && (
        <>
          <span className="card-middle">
            <span className="card-facts"><CardFacts account={account} /></span>
            {isInvestment(account) ? <TrendingUp className="card-trend" aria-hidden="true" /> : <Chip />}
          </span>
          <span className="card-foot">
            <span className="min-w-0">
              <small>{account.type === 'credit' ? 'Used credit' : 'Balance'}</small>
              <strong>{amount}</strong>
            </span>
            {onClick && <span className="card-open">Open <ChevronRight size={13} /></span>}
          </span>
        </>
      )}
    </Tag>
  );
}
