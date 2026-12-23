import 'server-only';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { pdfText } from '@/features/contracts/pdf';
import type { InvoiceDetail } from '@/features/invoices/queries';
import { contrastRatio } from '@/lib/color';
import { bpsToPercent, INVOICE_STATUS_LABELS } from '@/lib/invoices/rules';
import { formatMoney } from '@/lib/money';
import { PAYMENT_METHOD_LABELS } from '@/lib/validation/invoices';

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 10, fontFamily: 'Helvetica', lineHeight: 1.45, color: '#111111' },
  band: { height: 6, marginBottom: 24 },
  head: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 },
  agency: { fontSize: 16, fontFamily: 'Helvetica-Bold' },
  title: { fontSize: 20, fontFamily: 'Helvetica-Bold', textAlign: 'right' },
  meta: { fontSize: 9, color: '#555555', textAlign: 'right' },
  label: { fontSize: 8, color: '#555555', textTransform: 'uppercase', marginBottom: 2 },
  billTo: { marginBottom: 20 },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#CCCCCC',
    paddingVertical: 4,
  },
  headRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#111111',
    paddingBottom: 4,
  },
  desc: { flex: 1 },
  qty: { width: 50, textAlign: 'right' },
  num: { width: 90, textAlign: 'right' },
  totals: { marginTop: 10, alignSelf: 'flex-end', width: 230 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  grand: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 12,
    borderTopWidth: 1,
    borderTopColor: '#111111',
    paddingTop: 4,
  },
  notes: { marginTop: 24 },
  stamp: { marginTop: 16, fontSize: 12, fontFamily: 'Helvetica-Bold' },
  footer: { position: 'absolute', bottom: 24, left: 48, right: 48, fontSize: 8, color: '#777777' },
});

function InvoicePdf({
  invoice,
  agency,
  brandColor,
}: {
  invoice: InvoiceDetail;
  agency: string;
  brandColor: string | null;
}) {
  const money = (v: number) => formatMoney(v, invoice.currency);
  const band = brandColor ?? '#111111';
  // The agency name uses the brand colour only where it stays readable on white.
  const nameColor =
    brandColor && contrastRatio(brandColor, '#ffffff') >= 4.5 ? brandColor : '#111111';
  const due = invoice.totalMinor - invoice.paidMinor;
  return (
    <Document title={`${invoice.number} ${agency}`} author={pdfText(agency)}>
      <Page size="A4" style={styles.page}>
        <View style={[styles.band, { backgroundColor: band }]} />
        <View style={styles.head}>
          <Text style={[styles.agency, { color: nameColor }]}>{pdfText(agency)}</Text>
          <View>
            <Text style={styles.title}>Invoice {invoice.number}</Text>
            <Text style={styles.meta}>Issued {invoice.issueDate}</Text>
            <Text style={styles.meta}>Due {invoice.dueDate}</Text>
          </View>
        </View>
        <View style={styles.billTo}>
          <Text style={styles.label}>Bill to</Text>
          <Text>{pdfText(invoice.clientName)}</Text>
        </View>
        <View style={styles.headRow}>
          <Text style={styles.desc}>Description</Text>
          <Text style={styles.qty}>Qty</Text>
          <Text style={styles.num}>Unit price</Text>
          <Text style={styles.num}>Amount</Text>
        </View>
        {invoice.items.map((i) => (
          <View key={i.id} style={styles.row} wrap={false}>
            <Text style={styles.desc}>{pdfText(i.description)}</Text>
            <Text style={styles.qty}>{String(i.quantity)}</Text>
            <Text style={styles.num}>{money(i.unitPriceMinor)}</Text>
            <Text style={styles.num}>{money(i.amountMinor)}</Text>
          </View>
        ))}
        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Subtotal</Text>
            <Text>{money(invoice.subtotalMinor)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>Tax ({bpsToPercent(invoice.taxRateBps)}%)</Text>
            <Text>{money(invoice.taxMinor)}</Text>
          </View>
          <View style={[styles.totalRow, styles.grand]}>
            <Text>Total</Text>
            <Text>{money(invoice.totalMinor)}</Text>
          </View>
          {invoice.payments.map((p) => (
            <View key={p.id} style={styles.totalRow}>
              <Text>
                Paid {p.paidAt.slice(0, 10)} ({PAYMENT_METHOD_LABELS[p.method]})
              </Text>
              <Text>-{money(p.amountMinor)}</Text>
            </View>
          ))}
          {invoice.payments.length ? (
            <View style={[styles.totalRow, styles.grand]}>
              <Text>Amount due</Text>
              <Text>{money(due)}</Text>
            </View>
          ) : null}
        </View>
        {invoice.status === 'paid' || invoice.status === 'void' ? (
          <Text style={styles.stamp}>{INVOICE_STATUS_LABELS[invoice.status].toUpperCase()}</Text>
        ) : null}
        {invoice.notes ? (
          <View style={styles.notes}>
            <Text style={styles.label}>Notes</Text>
            <Text>{pdfText(invoice.notes)}</Text>
          </View>
        ) : null}
        <Text
          style={styles.footer}
          render={({ pageNumber, totalPages }) =>
            `${pdfText(agency)} · ${invoice.number} · Page ${String(pageNumber)} of ${String(totalPages)}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(
  invoice: InvoiceDetail,
  agency: string,
  brandColor: string | null,
): Promise<Uint8Array> {
  return renderToBuffer(<InvoicePdf invoice={invoice} agency={agency} brandColor={brandColor} />);
}
