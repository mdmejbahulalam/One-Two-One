import { describe, expect, it } from 'vitest';
import { sniffImage } from './image';

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array<number>(16).fill(0)]);

describe('sniffImage', () => {
  it('recognises image signatures', () => {
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImage(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).toBe(
      'image/webp',
    );
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(bytes(0x47, 0x49, 0x46, 0x38))).toBe('image/gif');
    expect(
      sniffImage(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="x"></svg>')),
    ).toBe('image/svg+xml');
  });

  it('ignores names and rejects unknown content', () => {
    expect(sniffImage(new TextEncoder().encode('<html><script></script></html>'))).toBeNull();
    expect(sniffImage(bytes(0x25, 0x50, 0x44, 0x46))).toBeNull(); // %PDF
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});
