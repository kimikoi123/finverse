import type { Account, ExchangeRates } from '../types';
import { convertToBase } from './currencies';

export function isInvestment(account: Pick<Account, 'type'>) {
  return account.type === 'stocks' || account.type === 'crypto';
}

// What an account holds: units at their price for investments, the balance for the rest.
export function accountValue(account: Pick<Account, 'type' | 'balance' | 'units' | 'pricePerUnit'>) {
  return isInvestment(account) ? (account.units ?? 0) * (account.pricePerUnit ?? 0) : account.balance;
}

export function walletTotal(accounts: Account[], currency: string, rates: ExchangeRates, showCreditOwed = false) {
  return accounts.reduce((sum, account) => {
    const value = accountValue(account);
    const converted =
      account.currency === currency ? value : convertToBase(value, account.currency, currency, rates);
    return sum + (account.type === 'credit' && !showCreditOwed ? -converted : converted);
  }, 0);
}
