import { vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { describe, expect, it } from 'vitest';
import { renderContractPdf } from './pdf';

describe('renderContractPdf', () => {
  it('renders the contract and certificate as a PDF', async () => {
    const bytes = await renderContractPdf(
      {
        id: 'c1',
        number: 'CON-0007',
        status: 'signed',
        clientId: 'x',
        clientName: 'Lumen Dental',
        proposalId: null,
        snapshot: {
          title: 'Local SEO — “retainer”',
          client: { id: 'x', name: 'Lumen Dental' },
          workspace: { id: 'w', name: 'Northwind' },
          currency: 'USD',
          scope_md: '# Scope\n- **GBP** setup\n- Citations 日本',
          revision_limit: 2,
          items: [
            {
              kind: 'recurring',
              interval: 'monthly',
              description: 'Retainer',
              quantity: 1,
              unit_price_minor: 180000,
              amount_minor: 180000,
            },
          ],
          subtotal_minor: 180000,
        },
        bodySha256: 'a'.repeat(64),
        lockedAt: '2027-01-10T03:04:05Z',
        signedPdfFileId: null,
        createdAt: '2027-01-10T03:00:00Z',
        signatures: [
          {
            id: 's1',
            signer_kind: 'client',
            signer_name: 'Lena Ortiz',
            signer_email: 'portal@lumendental.test',
            signed_at: '2027-01-10T03:04:05Z',
            ip: '203.0.113.7',
            user_agent: 'Mozilla/5.0',
            consent_text: 'I agree.',
            body_sha256: 'a'.repeat(64),
          },
        ],
      },
      'America/New_York',
    );
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(1500);
  }, 30_000);
});
