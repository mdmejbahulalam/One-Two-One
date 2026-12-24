import 'server-only';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import type { ContractDetail } from '@/features/sales/queries';
import { certificateRows } from '@/lib/contracts/evidence';
import { parseMarkdown, type Inline } from '@/lib/markdown';
import { formatMoney } from '@/lib/money';
import { INTERVAL_LABELS, SECTIONS } from '@/lib/validation/sales';

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 10, fontFamily: 'Helvetica', lineHeight: 1.45, color: '#111111' },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 4 },
  meta: { fontSize: 9, color: '#555555', marginBottom: 16 },
  section: { fontSize: 12, fontFamily: 'Helvetica-Bold', marginTop: 14, marginBottom: 4 },
  h: { fontFamily: 'Helvetica-Bold', marginTop: 6, marginBottom: 2 },
  p: { marginBottom: 4 },
  li: { flexDirection: 'row', marginBottom: 2 },
  bullet: { width: 14 },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#CCCCCC',
    paddingVertical: 3,
  },
  cellDesc: { flex: 1 },
  cellNum: { width: 90, textAlign: 'right' },
  total: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
    fontFamily: 'Helvetica-Bold',
  },
  certRow: { flexDirection: 'row', marginBottom: 6 },
  certLabel: { width: 150, color: '#555555' },
  certValue: { flex: 1 },
  footer: { position: 'absolute', bottom: 24, left: 48, right: 48, fontSize: 8, color: '#777777' },
});

/** The built-in PDF fonts cover Latin-1 only; other characters would vanish silently. */
export function pdfText(value: string): string {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\n\r\t\x20-\x7e\xa0-\xff]/g, '?');
}

function Inlines({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((i, n) => (
        <Text
          key={n}
          style={
            i.bold
              ? { fontFamily: 'Helvetica-Bold' }
              : i.italic
                ? { fontFamily: 'Helvetica-Oblique' }
                : {}
          }
        >
          {pdfText(i.text)}
        </Text>
      ))}
    </>
  );
}

/** Markdown rendered for PDFs (shared with client reports). */
export function Markdown({ source }: { source: string }) {
  return (
    <View>
      {parseMarkdown(source).map((b, n) =>
        b.type === 'list' ? (
          <View key={n}>
            {b.items.map((item, k) => (
              <View key={k} style={styles.li}>
                <Text style={styles.bullet}>{b.ordered ? `${String(k + 1)}.` : '-'}</Text>
                <Text style={{ flex: 1 }}>
                  <Inlines inlines={item} />
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text key={n} style={b.type === 'heading' ? styles.h : styles.p}>
            <Inlines inlines={b.inlines} />
          </Text>
        ),
      )}
    </View>
  );
}

function ContractPdf({ contract, timeZone }: { contract: ContractDetail; timeZone: string }) {
  const s = contract.snapshot;
  const currency = s.currency ?? 'USD';
  const items = s.items ?? [];
  return (
    <Document
      title={pdfText(`${contract.number} ${s.title}`)}
      author={pdfText(s.workspace?.name ?? '')}
    >
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{pdfText(s.title)}</Text>
        <Text style={styles.meta}>
          {pdfText(
            `Contract ${contract.number} between ${s.workspace?.name ?? 'the agency'} and ${s.client?.name ?? contract.clientName}` +
              (s.proposal_number ? ` (from proposal ${s.proposal_number})` : ''),
          )}
        </Text>
        {SECTIONS.map(({ key, label }) =>
          s[key] ? (
            <View key={key}>
              <Text style={styles.section}>{label}</Text>
              <Markdown source={s[key]} />
            </View>
          ) : null,
        )}
        <Text style={styles.section}>Revisions</Text>
        <Text
          style={styles.p}
        >{`Up to ${String(s.revision_limit ?? 0)} revision rounds per deliverable.`}</Text>
        <Text style={styles.section}>Fees</Text>
        {items.map((i, n) => (
          <View key={n} style={styles.row}>
            <Text style={styles.cellDesc}>
              {pdfText(`${i.description} x ${String(i.quantity)}`)}
              {i.kind === 'recurring' && i.interval ? ` (${INTERVAL_LABELS[i.interval]})` : ''}
            </Text>
            <Text style={styles.cellNum}>{pdfText(formatMoney(i.amount_minor, currency))}</Text>
          </View>
        ))}
        <View style={styles.total}>
          <Text>{pdfText(`Total ${formatMoney(s.subtotal_minor ?? 0, currency)}`)}</Text>
        </View>
        <Text style={styles.footer} fixed>
          {`SHA-256 of this contract's body: ${contract.bodySha256}`}
        </Text>
      </Page>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>Signature certificate</Text>
        <Text style={styles.meta}>
          {pdfText(
            `Contract ${contract.number}. Times are server times. Workspace time zone: ${timeZone}.`,
          )}
        </Text>
        {contract.signatures.map((sig) => (
          <View key={sig.id} style={{ marginBottom: 18 }}>
            {certificateRows(sig, timeZone, contract.bodySha256).map(([label, value]) => (
              <View key={label} style={styles.certRow}>
                <Text style={styles.certLabel}>{pdfText(label)}</Text>
                <Text style={styles.certValue}>{pdfText(value)}</Text>
              </View>
            ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}

export async function renderContractPdf(
  contract: ContractDetail,
  timeZone: string,
): Promise<Uint8Array> {
  return new Uint8Array(
    await renderToBuffer(<ContractPdf contract={contract} timeZone={timeZone} />),
  );
}
