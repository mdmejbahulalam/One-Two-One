export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  tag?: string;
  idempotencyKey?: string;
}

export interface EmailAdapter {
  send(msg: EmailMessage): Promise<{ id: string }>;
}
