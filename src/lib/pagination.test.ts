import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, pgrstQuote, takePage } from './pagination';

describe('cursors', () => {
  it('round-trips', () => {
    expect(decodeCursor(encodeCursor(['2026-01-02', 'INV-0007']), 2)).toEqual([
      '2026-01-02',
      'INV-0007',
    ]);
  });
  it('rejects tampered or wrong-shaped cursors', () => {
    expect(decodeCursor('not base64 json', 2)).toBeNull();
    expect(decodeCursor(encodeCursor(['a']), 2)).toBeNull();
    expect(decodeCursor(Buffer.from('[{"x":1},2]').toString('base64url'), 2)).toBeNull();
    expect(decodeCursor(undefined, 1)).toBeNull();
  });
  it('quotes PostgREST values', () => {
    expect(pgrstQuote('a"b,c')).toBe('"a\\"b,c"');
  });
  it('splits pages', () => {
    expect(takePage([1, 2, 3], 2)).toEqual({ rows: [1, 2], hasMore: true });
    expect(takePage([1, 2], 2)).toEqual({ rows: [1, 2], hasMore: false });
  });
});
