import { describe, expect, it } from 'vitest';
import { contrastRatio, isHexColor, readableTextOn, relativeLuminance } from './color';

describe('color', () => {
  it('validates hex colours', () => {
    expect(isHexColor('#6E56CF')).toBe(true);
    expect(isHexColor('#fff')).toBe(false);
    expect(isHexColor('6e56cf')).toBe(false);
    expect(isHexColor('#6e56cg')).toBe(false);
  });

  it('computes WCAG contrast', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#6e56cf')).toBeCloseTo(5.39, 2);
  });

  it('picks the more readable text colour, always ≥ 4.5:1', () => {
    expect(readableTextOn('#6e56cf').color).toBe('#ffffff');
    expect(readableTextOn('#ffca16').color).toBe('#000000');
    for (const bg of ['#777777', '#808080', '#e54d2e', '#1fd8a4', '#336699', '#ff00ff']) {
      expect(readableTextOn(bg).ratio).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('throws on invalid input', () => {
    expect(() => contrastRatio('red', '#ffffff')).toThrow();
  });
});
