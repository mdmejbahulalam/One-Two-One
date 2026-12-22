import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('renders its child element when asChild is set (server render)', () => {
    const html = renderToStaticMarkup(
      createElement(
        Button,
        { asChild: true, variant: 'primary' },
        createElement('a', { href: '/signup' }, 'Create an account'),
      ),
    );
    expect(html).toMatch(/^<a [^>]*href="\/signup"[^>]*>Create an account<\/a>$/);
    expect(html).not.toContain('<button');
  });

  it('is a type=button with a busy spinner when loading', () => {
    const html = renderToStaticMarkup(createElement(Button, { loading: true }, 'Save'));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled');
  });
});
