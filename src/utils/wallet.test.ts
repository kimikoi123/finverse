import { expect, it } from 'vitest';
import type { Account } from '../types';
import { walletTotal } from './wallet';

const rates = { PHP: 50, USD: 1 };
const credit = { type: 'credit', currency: 'USD', balance: 20 } as Account;

it('values mixed-currency holdings before totaling assets and subtracting credit', () => {
  const accounts = [
    credit,
    { type: 'debit', currency: 'PHP', balance: 5000 },
    { type: 'stocks', currency: 'USD', balance: 0, units: 3, pricePerUnit: 20 },
    { type: 'crypto', currency: 'USD', balance: 0, units: 1, pricePerUnit: 40 },
  ] as Account[];
  expect(walletTotal(accounts, 'USD', rates)).toBe(180);
  expect(walletTotal(accounts, 'PHP', rates)).toBe(9000);
});

it('shows credit as a positive amount owed only in the credit filter', () => {
  expect(walletTotal([credit], 'PHP', rates, true)).toBe(1000);
  expect(walletTotal([credit], 'PHP', rates)).toBe(-1000);
});
