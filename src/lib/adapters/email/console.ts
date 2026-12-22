import { randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import type { EmailAdapter, EmailMessage } from './types';

/**
 * Development adapter: logs the message instead of sending it. With a capture file
 * (EMAIL_CAPTURE_FILE, dev/E2E only) each message is also appended as one JSON line so
 * end-to-end tests can follow invitation links.
 */
export class ConsoleEmailAdapter implements EmailAdapter {
  constructor(private readonly captureFile?: string) {}

  async send(msg: EmailMessage): Promise<{ id: string }> {
    const id = randomUUID();
    console.info(
      `[email:console] to=${msg.to} subject="${msg.subject}" tag=${msg.tag ?? '-'}\n${msg.text}`,
    );
    if (this.captureFile) {
      await appendFile(
        this.captureFile,
        JSON.stringify({ id, at: new Date().toISOString(), ...msg }) + '\n',
      );
    }
    return { id };
  }
}
