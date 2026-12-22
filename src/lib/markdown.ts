/**
 * A deliberately small Markdown subset for proposals and contracts: headings (#, ##, ###),
 * paragraphs, bullet and numbered lists, **bold** and *italic*. No raw HTML, links or
 * images, so the same tree renders safely in React (preview) and in the PDF.
 */

export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
  | { type: 'paragraph'; inlines: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] };

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

/** Template values are HTML-escaped (render.ts); show them as the characters they stand for. */
function decodeEntities(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e);
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: decodeEntities(text.slice(last, m.index)) });
    if (m[1] !== undefined) out.push({ text: decodeEntities(m[1]), bold: true });
    else if (m[2] !== undefined) out.push({ text: decodeEntities(m[2]), italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: decodeEntities(text.slice(last)) });
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: Inline[][] } | null = null;

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', inlines: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
    if (list) {
      blocks.push({ type: 'list', ...list });
      list = null;
    }
  };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: (heading[1]?.length ?? 1) as 1 | 2 | 3,
        inlines: parseInline(heading[2] ?? ''),
      });
    } else if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (paragraph.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(parseInline((bullet ?? numbered)?.[1] ?? ''));
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** Plain text of a block tree (search, emails). */
export function markdownToText(source: string): string {
  return parseMarkdown(source)
    .map((b) =>
      b.type === 'list'
        ? b.items.map((i) => `• ${i.map((x) => x.text).join('')}`).join('\n')
        : b.inlines.map((x) => x.text).join(''),
    )
    .join('\n\n');
}
