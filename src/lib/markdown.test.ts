import { describe, expect, it } from 'vitest';
import { markdownToText, parseInline, parseMarkdown } from './markdown';

describe('parseMarkdown', () => {
  it('parses headings, paragraphs and lists', () => {
    expect(parseMarkdown('# Scope\n\nWe will:\n- audit\n- fix\n\n1. one\n2. two')).toEqual([
      { type: 'heading', level: 1, inlines: [{ text: 'Scope' }] },
      { type: 'paragraph', inlines: [{ text: 'We will:' }] },
      { type: 'list', ordered: false, items: [[{ text: 'audit' }], [{ text: 'fix' }]] },
      { type: 'list', ordered: true, items: [[{ text: 'one' }], [{ text: 'two' }]] },
    ]);
  });
  it('joins wrapped paragraph lines', () => {
    expect(parseMarkdown('a\nb')).toEqual([{ type: 'paragraph', inlines: [{ text: 'a b' }] }]);
  });
  it('keeps HTML as text and decodes escaped template values', () => {
    expect(parseMarkdown('<script>x</script> &lt;b&gt;')).toEqual([
      { type: 'paragraph', inlines: [{ text: '<script>x</script> <b>' }] },
    ]);
  });
});

describe('parseInline', () => {
  it('handles bold and italic', () => {
    expect(parseInline('a **b** *c* d')).toEqual([
      { text: 'a ' },
      { text: 'b', bold: true },
      { text: ' ' },
      { text: 'c', italic: true },
      { text: ' d' },
    ]);
  });
});

describe('markdownToText', () => {
  it('flattens to text', () => {
    expect(markdownToText('# A\n- b\n- c')).toBe('A\n\n• b\n• c');
  });
});
