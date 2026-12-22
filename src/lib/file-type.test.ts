import { describe, expect, it } from 'vitest';
import { detectFileType } from './file-type';
import { stripImageMetadata } from './image';

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === 'string' ? [...new TextEncoder().encode(p)] : p)),
  );

describe('detectFileType', () => {
  it('accepts a PDF named .pdf', () => {
    expect(detectFileType(bytes('%PDF-1.7\n...'), 'Brand Book.PDF')).toBe('application/pdf');
  });
  it('rejects a PDF renamed to .png and an executable renamed to .pdf', () => {
    expect(detectFileType(bytes('%PDF-1.7'), 'logo.png')).toBeNull();
    expect(detectFileType(bytes([0x4d, 0x5a, 0x90, 0x00]), 'invoice.pdf')).toBeNull();
  });
  it('tells zip containers apart by name', () => {
    const zip = bytes([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(detectFileType(zip, 'sheet.xlsx')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(detectFileType(zip, 'assets.zip')).toBe('application/zip');
    expect(detectFileType(zip, 'notes.txt')).toBeNull();
  });
  it('accepts UTF-8 text as csv/txt but not binary', () => {
    expect(detectFileType(bytes('name,website\nAcme,acme.example\n'), 'list.csv')).toBe('text/csv');
    expect(detectFileType(bytes([0x41, 0x00, 0x42]), 'list.csv')).toBeNull();
  });
  it('never accepts SVG or unknown extensions', () => {
    expect(
      detectFileType(bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'logo.svg'),
    ).toBeNull();
    expect(detectFileType(bytes('%PDF-1.7'), 'file.exe')).toBeNull();
  });
});

describe('stripImageMetadata (JPEG)', () => {
  it('drops EXIF and comments but keeps JFIF, tables and image data', () => {
    const soi = [0xff, 0xd8];
    const app0 = [0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]; // JFIF
    const app1 = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // Exif
    const com = [0xff, 0xfe, 0x00, 0x05, 0x47, 0x50, 0x53]; // "GPS"
    const dqt = [0xff, 0xdb, 0x00, 0x04, 0x01, 0x02];
    const sos = [0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9];
    const input = new Uint8Array([...soi, ...app0, ...app1, ...com, ...dqt, ...sos]);
    expect([...stripImageMetadata(input, 'image/jpeg')]).toEqual([...soi, ...app0, ...dqt, ...sos]);
  });
});
