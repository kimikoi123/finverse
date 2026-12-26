import { describe, expect, it } from 'vitest';
import { ACCOUNT_GRADIENTS } from '../hooks/useAccounts';
import { cardTint, inkOn, luminance, MAX_TINT_LUMINANCE } from './accountColors';

const read = (css: string) => css.match(/\d+/g)!.map(Number) as [number, number, number];

describe('cardTint', () => {
  it('keeps every preset and the brightest colours dark enough for light words', () => {
    const cards = [
      ...ACCOUNT_GRADIENTS.map((gradient) => ({ color: gradient.from, gradient })),
      { color: '#ffffff' },
      { color: '#ffff00' },
      { color: '#0ff' },
    ];
    for (const card of cards) {
      expect(luminance(read(cardTint(card)))).toBeLessThanOrEqual(MAX_TINT_LUMINANCE + 0.002);
    }
  });

  it('leaves a colour that is already deep as it is', () => {
    expect(cardTint({ color: '#0f172a' })).toBe('rgb(15 23 42)');
  });

  it('keeps the hue', () => {
    const [r, g, b] = read(cardTint({ color: '#3b82f6' }));
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
  });

  it('falls back when the saved colour cannot be read', () => {
    expect(cardTint({ color: '' })).toMatch(/^rgb\(/);
    expect(cardTint({ color: 'not a colour' })).toBe(cardTint({ color: '' }));
  });
});

describe('inkOn', () => {
  it('picks white on deep colours and dark on bright ones', () => {
    expect(inkOn('#003d79')).toBe('#fff');
    expect(inkOn('#00c853')).toBe('#1c0f08');
    expect(inkOn('rgb(255 255 255 / 18%)')).toBe('#fff');
  });
});
