import type { EmailAdapter, EmailMessage } from './types';

/** Resend over its REST API (no SDK dependency needed for one endpoint). */
export class ResendEmailAdapter implements EmailAdapter {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(msg: EmailMessage): Promise<{ id: string }> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (msg.idempotencyKey) headers['Idempotency-Key'] = msg.idempotencyKey;
    const res = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from: this.from,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        tags: msg.tag ? [{ name: 'category', value: msg.tag }] : undefined,
      }),
    });
    if (!res.ok) {
      // The provider's body may echo addresses; log only the status.
      throw new Error(`Resend responded with ${res.status}`);
    }
    const body = (await res.json()) as { id?: unknown };
    if (typeof body.id !== 'string') throw new Error('Resend returned no message id');
    return { id: body.id };
  }
}
