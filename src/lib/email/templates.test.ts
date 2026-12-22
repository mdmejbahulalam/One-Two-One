import { describe, expect, it } from 'vitest';
import { escapeHtml, intakeEmail, invitationEmail } from './templates';

describe('email templates', () => {
  it('escapes HTML', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });

  it('builds an invitation without injecting markup', () => {
    const msg = invitationEmail({
      to: 'new@example.test',
      workspaceName: '<script>x</script> Agency',
      inviterName: 'Mia',
      role: 'admin',
      url: 'http://localhost:3000/invite/abc',
      expiresDays: 7,
    });
    expect(msg.html).not.toContain('<script>');
    expect(msg.text).toContain('http://localhost:3000/invite/abc');
    expect(msg.subject).toBe('Mia invited you to <script>x</script> Agency');
  });
});

describe('intakeEmail', () => {
  it('escapes names and keeps the link', () => {
    const m = intakeEmail({
      to: 'a@b.test',
      contactName: '<b>Ava</b>',
      workspaceName: 'North & Co',
      formName: 'Intake',
      url: 'http://localhost:3000/auth/confirm?token_hash=x',
    });
    expect(m.html).toContain('&lt;b&gt;Ava&lt;/b&gt;');
    expect(m.html).toContain('North &amp; Co');
    expect(m.text).toContain('http://localhost:3000/auth/confirm?token_hash=x');
  });
});
