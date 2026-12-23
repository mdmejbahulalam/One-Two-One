import { describe, expect, it } from 'vitest';
import { nextAttemptAt, renderOutboxEmail } from './templates';

const app = 'https://app.example.test';
const invoice = {
  invoice_id: 'i1',
  number: 'INV-0007',
  total_minor: 120000,
  due_minor: 70000,
  currency: 'USD',
  due_date: '2026-03-14',
  workspace: 'Northwind <SEO>',
  client: 'Acme Bakery',
  link: '/portal/northwind/invoices/i1',
};

describe('renderOutboxEmail', () => {
  it('renders a sent invoice with an absolute link, escaping names', () => {
    const r = renderOutboxEmail(
      { template: 'invoice.sent', subject: 'Invoice INV-0007', data: invoice },
      { appUrl: app, pdfUrl: 'https://files.test/x.pdf?token=1' },
    );
    expect(r.text).toContain('$1,200.00');
    expect(r.text).toContain(`${app}/portal/northwind/invoices/i1`);
    expect(r.text).toContain('https://files.test/x.pdf?token=1');
    expect(r.html).toContain('Northwind &lt;SEO&gt;');
    expect(r.html).not.toContain('<SEO>');
  });
  it('words reminders by offset', () => {
    const at = (offset_days: number) =>
      renderOutboxEmail(
        { template: 'invoice.reminder', subject: 's', data: { ...invoice, offset_days } },
        { appUrl: app },
      ).text;
    expect(at(-3)).toContain('is due on');
    expect(at(0)).toContain('due today');
    expect(at(7)).toContain('was due on');
    expect(at(7)).toContain('$700.00');
  });
  it('renders notifications and digests', () => {
    const n = renderOutboxEmail(
      {
        template: 'notification',
        subject: 'Task',
        data: { title: 'Task assigned', body: null, link: '/app/x/tasks', workspace: 'Northwind' },
      },
      { appUrl: app },
    );
    expect(n.text).toContain(`${app}/app/x/tasks`);
    const d = renderOutboxEmail(
      { template: 'digest.daily', subject: 'Summary', data: { workspace: 'Northwind' } },
      { appUrl: app, digest: [{ title: 'A <b>', link: '/app/x' }] },
    );
    expect(d.html).toContain('A &lt;b&gt;');
  });
  it('refuses unknown templates', () => {
    expect(() =>
      renderOutboxEmail({ template: 'nope', subject: 's', data: {} }, { appUrl: app }),
    ).toThrow();
  });
});

describe('nextAttemptAt', () => {
  it('backs off exponentially up to six hours', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(nextAttemptAt(1, now).toISOString()).toBe('2026-01-01T00:02:00.000Z');
    expect(nextAttemptAt(3, now).toISOString()).toBe('2026-01-01T00:08:00.000Z');
    expect(nextAttemptAt(20, now).toISOString()).toBe('2026-01-01T06:00:00.000Z');
  });
});
