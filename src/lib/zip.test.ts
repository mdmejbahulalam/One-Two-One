import { describe, expect, it } from 'vitest';
import { crc32, createZip, toCsv } from './zip';

describe('crc32', () => {
  it('matches the reference value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});

describe('createZip', () => {
  it('writes local headers, a central directory and an end record', () => {
    const zip = createZip([
      { name: 'a.txt', data: 'hello' },
      { name: 'dir/b.json', data: '{}' },
    ]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    const centralOffset = view.getUint32(end + 16, true);
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
    expect(new TextDecoder().decode(zip.slice(30, 35))).toBe('a.txt');
    expect(new TextDecoder().decode(zip.slice(35, 40))).toBe('hello');
  });
});

describe('toCsv', () => {
  it('quotes, serialises JSON and neutralises formulas', () => {
    const csv = toCsv([{ a: 'x,y', b: { k: 1 }, c: '=SUM(A1)', d: null, e: 'say "hi"' }]);
    expect(csv).toBe('a,b,c,d,e\r\n"x,y","{""k"":1}",\'=SUM(A1),,"say ""hi"""');
  });
  it('is empty without rows', () => {
    expect(toCsv([])).toBe('');
  });
});
