import 'server-only';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { Markdown, pdfText } from '@/features/contracts/pdf';
import { contrastRatio } from '@/lib/color';
import { formatDueDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { formatPeriod } from '@/lib/reports';
import { formatMinutes } from '@/lib/time/duration';
import type { ReportDetail } from './queries';

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 10, fontFamily: 'Helvetica', lineHeight: 1.45, color: '#111111' },
  band: { height: 6, marginBottom: 24 },
  agency: { fontSize: 12, fontFamily: 'Helvetica-Bold', marginBottom: 6 },
  title: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  meta: { fontSize: 9, color: '#555555', marginBottom: 18 },
  h: { fontSize: 12, fontFamily: 'Helvetica-Bold', marginTop: 14, marginBottom: 4 },
  stats: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  stat: { flex: 1, borderWidth: 0.5, borderColor: '#CCCCCC', padding: 6 },
  statLabel: { fontSize: 8, color: '#555555', textTransform: 'uppercase' },
  statValue: { fontSize: 14, fontFamily: 'Helvetica-Bold' },
  li: { marginBottom: 2 },
  muted: { color: '#555555' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: '#CCCCCC',
    paddingVertical: 2,
  },
  footer: { position: 'absolute', bottom: 24, left: 48, right: 48, fontSize: 8, color: '#777777' },
});

function List({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <Text style={styles.muted}>{pdfText(empty)}</Text>;
  return (
    <View>
      {items.map((t, n) => (
        <Text key={n} style={styles.li}>
          - {pdfText(t)}
        </Text>
      ))}
    </View>
  );
}

function ReportPdf({
  report,
  agency,
  brandColor,
}: {
  report: ReportDetail;
  agency: string;
  brandColor: string | null;
}) {
  const d = report.data;
  const band = brandColor ?? '#111111';
  const nameColor =
    brandColor && contrastRatio(brandColor, '#ffffff') >= 4.5 ? brandColor : '#111111';
  const stats: [string, string][] = [
    ['Tasks completed', String(d.tasks_done.count)],
    ['Deliverables approved', String(d.deliverables.approved.length)],
    ['Hours of work', formatMinutes(d.time.minutes)],
    ['Change requests', String(d.change_requests.opened)],
  ];
  return (
    <Document title={pdfText(`${report.title} - ${report.clientName}`)} author={pdfText(agency)}>
      <Page size="A4" style={styles.page}>
        <View style={[styles.band, { backgroundColor: band }]} />
        <Text style={[styles.agency, { color: nameColor }]}>{pdfText(agency)}</Text>
        <Text style={styles.title}>{pdfText(report.title)}</Text>
        <Text style={styles.meta}>
          {pdfText(`${report.clientName} · ${formatPeriod(report.periodStart, report.periodEnd)}`)}
        </Text>
        {report.summary.trim() ? (
          <View>
            <Text style={styles.h}>Summary</Text>
            <Markdown source={report.summary} />
          </View>
        ) : null}
        <Text style={styles.h}>At a glance</Text>
        <View style={styles.stats}>
          {stats.map(([label, value]) => (
            <View key={label} style={styles.stat}>
              <Text style={styles.statLabel}>{label}</Text>
              <Text style={styles.statValue}>{value}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.h}>Work completed</Text>
        <List
          items={d.tasks_done.items.map(
            (t) => `${t.title} (${t.project}, ${formatDueDate(t.date)})`,
          )}
          empty={
            d.tasks_done.count
              ? `${String(d.tasks_done.count)} tasks completed behind the scenes.`
              : 'No tasks completed in this period.'
          }
        />
        <Text style={styles.h}>Deliverables</Text>
        <Text>
          {`${String(d.deliverables.shared)} shared for review, ${String(d.deliverables.approved.length)} approved.`}
        </Text>
        <List
          items={d.deliverables.approved.map(
            (a) => `${a.title} (approved ${formatDueDate(a.date)})`,
          )}
          empty=""
        />
        <Text style={styles.h}>Scope</Text>
        <Text>
          {`${String(d.change_requests.opened)} change requests opened, ${String(d.change_requests.approved)} approved, ${String(d.change_requests.rejected)} declined.`}
        </Text>
        <Text style={styles.h}>Time</Text>
        {d.time.projects.length ? (
          d.time.projects.map((p, n) => (
            <View key={n} style={styles.row} wrap={false}>
              <Text>{pdfText(p.project)}</Text>
              <Text>{formatMinutes(p.minutes)}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.muted}>No time tracked in this period.</Text>
        )}
        <Text style={styles.h}>Billing</Text>
        <List
          items={d.invoices.issued.map(
            (i) =>
              `${i.number} · ${formatDueDate(i.date)} · ${formatMoney(i.total_minor, i.currency)}`,
          )}
          empty="No invoices issued in this period."
        />
        {d.invoices.paid.length ? (
          <Text>
            {pdfText(
              `Payments received: ${d.invoices.paid.map((p) => formatMoney(p.amount_minor, p.currency)).join(', ')}`,
            )}
          </Text>
        ) : null}
        <Text style={styles.h}>Coming up</Text>
        <List
          items={d.upcoming.map((t) => `${t.title} (${t.project}, due ${formatDueDate(t.due)})`)}
          empty="Nothing scheduled for the next 30 days."
        />
        <Text
          style={styles.footer}
          render={({ pageNumber, totalPages }) =>
            `${pdfText(agency)} · ${pdfText(report.title)} · Page ${String(pageNumber)} of ${String(totalPages)}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}

/** A report as a PDF response, read with the caller's RLS client (team or portal). */
export async function reportPdfResponse(
  report: ReportDetail,
  agency: string,
  brandColor: string | null,
): Promise<Response> {
  const bytes = await renderToBuffer(
    <ReportPdf report={report} agency={agency} brandColor={brandColor} />,
  );
  const name = `${report.clientName}-${report.periodStart}-${report.periodEnd}`.replace(
    /[^\w.-]+/g,
    '-',
  );
  return new Response(Buffer.from(bytes), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="report-${name}.pdf"`,
      'cache-control': 'private, no-store',
    },
  });
}
