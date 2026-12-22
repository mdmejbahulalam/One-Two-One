/** Colour helpers for workspace branding (WCAG 2.x relative luminance). */

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

function channels(hex: string): [number, number, number] {
  if (!isHexColor(hex)) throw new Error(`Invalid colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Text colour for a button filled with `background`: white or black, whichever
 * contrasts more. One of the two always reaches at least 4.58:1.
 */
export function readableTextOn(background: string): {
  color: '#ffffff' | '#000000';
  ratio: number;
} {
  const white = contrastRatio(background, '#ffffff');
  const dark = contrastRatio(background, '#000000');
  return white >= dark ? { color: '#ffffff', ratio: white } : { color: '#000000', ratio: dark };
}
