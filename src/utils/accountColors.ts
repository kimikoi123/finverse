import type { Account } from '../types';
import { DEFAULT_GRADIENT } from '../hooks/useAccounts';

type Rgb = [number, number, number];

// Parse a 3- or 6-digit hex string into [r, g, b]. Returns null for garbage.
function parseHex(hex: string | undefined): Rgb | null {
  let s = (hex ?? '').trim().replace(/^#/, '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  const n = parseInt(s, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

// How bright a colour looks, from 0 (black) to 1 (white), as WCAG defines it.
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// White or dark words, whichever reads better on a colour. White when the colour is not a hex code.
export function inkOn(color: string): string {
  const rgb = parseHex(color);
  return rgb && luminance(rgb) > 0.18 ? '#1c0f08' : '#fff';
}

// Above this, the small cream words on a card become hard to read.
export const MAX_TINT_LUMINANCE = 0.085;

// The sheen on an account's card: the colour the person chose, deepened until
// cream words stay readable on it. The saved colour itself never changes.
export function cardTint(account: Pick<Account, 'color' | 'gradient'>): string {
  let rgb = parseHex(account.gradient?.to) ?? parseHex(account.color) ?? parseHex(DEFAULT_GRADIENT.to)!;
  const [r, g, b] = rgb;
  // Yellow turns olive when it is darkened. Lean it towards amber first.
  if (r >= g && g > r * 0.6 && b < g * 0.6) rgb = [r, r * 0.6, b];
  while (luminance(rgb) > MAX_TINT_LUMINANCE) rgb = rgb.map((v) => v * 0.96) as Rgb;
  return `rgb(${rgb.map(Math.round).join(' ')})`;
}
