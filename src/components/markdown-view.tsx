import type { ReactNode } from 'react';
import { parseMarkdown, type Inline } from '@/lib/markdown';
import { cn } from '@/lib/utils';

function Inlines({ inlines }: { inlines: Inline[] }): ReactNode {
  return inlines.map((i, n) =>
    i.bold ? (
      <strong key={n}>{i.text}</strong>
    ) : i.italic ? (
      <em key={n}>{i.text}</em>
    ) : (
      <span key={n}>{i.text}</span>
    ),
  );
}

/**
 * Renders the Markdown subset from lib/markdown.ts. Text only: no raw HTML, links or
 * images, so user and template content can never inject markup.
 */
export function MarkdownView({ source, className }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  if (!blocks.length) return null;
  return (
    <div className={cn('flex flex-col gap-2 text-base text-fg', className)}>
      {blocks.map((b, n) => {
        if (b.type === 'heading') {
          const cls = b.level === 1 ? 'text-md font-semibold' : 'font-semibold';
          return b.level === 1 ? (
            <h3 key={n} className={cls}>
              <Inlines inlines={b.inlines} />
            </h3>
          ) : (
            <h4 key={n} className={cls}>
              <Inlines inlines={b.inlines} />
            </h4>
          );
        }
        if (b.type === 'list') {
          const items = b.items.map((item, k) => (
            <li key={k}>
              <Inlines inlines={item} />
            </li>
          ));
          return b.ordered ? (
            <ol key={n} className="list-decimal pl-5">
              {items}
            </ol>
          ) : (
            <ul key={n} className="list-disc pl-5">
              {items}
            </ul>
          );
        }
        return (
          <p key={n}>
            <Inlines inlines={b.inlines} />
          </p>
        );
      })}
    </div>
  );
}
