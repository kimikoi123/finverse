import type { Account, ExchangeRates } from '../types';
import { convertToBase } from './currencies';

export function walletTotal(accounts: Account[], currency: string, rates: ExchangeRates, showCreditOwed = false) {
  return accounts.reduce((sum, account) => {
    const value =
      account.type === 'stocks' || account.type === 'crypto'
        ? (account.units ?? 0) * (account.pricePerUnit ?? 0)
        : account.balance;
    const converted =
      account.currency === currency ? value : convertToBase(value, account.currency, currency, rates);
    return sum + (account.type === 'credit' && !showCreditOwed ? -converted : converted);
  }, 0);
}
