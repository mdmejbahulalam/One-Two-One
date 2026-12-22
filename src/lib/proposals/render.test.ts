import { describe, expect, it } from 'vitest';
import { escapeHtml, renderTemplate } from './render';

const vars = { 'client.name': 'Acme Bakery', 'workspace.name': 'Northwind', today: '2027-01-05' };

describe('renderTemplate', () => {
  it('replaces the supported variables', () => {
    expect(renderTemplate('For {{client.name}} by {{ workspace.name }} on {{today}}.', vars)).toBe(
      'For Acme Bakery by Northwind on 2027-01-05.',
    );
  });
  it('escapes HTML in values', () => {
    expect(
      renderTemplate('Hi {{client.name}}', {
        ...vars,
        'client.name': '<img src=x onerror=alert(1)> & "Co"',
      }),
    ).toBe('Hi &lt;img src=x onerror=alert(1)&gt; &amp; &quot;Co&quot;');
  });
  it('leaves unknown variables untouched', () => {
    expect(renderTemplate('{{client.email}} {{nope}}', vars)).toBe('{{client.email}} {{nope}}');
  });
  it('replaces every occurrence', () => {
    expect(renderTemplate('{{today}}/{{today}}', vars)).toBe('2027-01-05/2027-01-05');
  });
});

describe('escapeHtml', () => {
  it('escapes & < > " \'', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});
