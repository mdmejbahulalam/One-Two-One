import { describe, expect, it } from 'vitest';
import { escapeHtml, invitationEmail } from './templates';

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
