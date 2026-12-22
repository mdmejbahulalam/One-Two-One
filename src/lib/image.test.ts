import { describe, expect, it } from 'vitest';
import { sniffImage, stripImageMetadata } from './image';

const codes = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i));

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

function pngChunk(type: string, data: number[]): number[] {
  const len = [0, 0, 0, data.length];
  return [...len, ...codes(type), ...data, 0, 0, 0, 0];
}

describe('stripImageMetadata', () => {
  it('drops PNG text and EXIF chunks and keeps image data', () => {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const png = new Uint8Array([
      ...sig,
      ...pngChunk('IHDR', [1, 2, 3]),
      ...pngChunk('tEXt', [65, 66]),
      ...pngChunk('eXIf', [9, 9]),
      ...pngChunk('IDAT', [7]),
      ...pngChunk('IEND', []),
    ]);
    const out = stripImageMetadata(png, 'image/png');
    const text = String.fromCharCode(...out);
    expect(text).toContain('IHDR');
    expect(text).toContain('IDAT');
    expect(text).not.toContain('tEXt');
    expect(text).not.toContain('eXIf');
    expect(out.length).toBe(png.length - 14 - 14);
  });

  it('drops WebP EXIF/XMP chunks, clears VP8X flags and fixes the RIFF size', () => {
    const chunk = (cc: string, data: number[]) => {
      const size = data.length;
      return [...codes(cc), size, 0, 0, 0, ...data, ...(size % 2 ? [0] : [])];
    };
    const body = [
      ...chunk('VP8X', [0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ...chunk('VP8 ', [1, 2]),
      ...chunk('EXIF', [5, 5, 5]),
      ...chunk('XMP ', [6, 6]),
    ];
    const riff = [0x52, 0x49, 0x46, 0x46, body.length + 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
    const out = stripImageMetadata(new Uint8Array([...riff, ...body]), 'image/webp');
    const text = String.fromCharCode(...out);
    expect(text).not.toContain('EXIF');
    expect(text).not.toContain('XMP ');
    expect(out[20]).toBe(0);
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
    expect(sniffImage(out)).toBe('image/webp');
  });
});
