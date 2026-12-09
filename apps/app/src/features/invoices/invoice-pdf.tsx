'use client';
/**
 * PDF d'un devis / facture / avoir / acompte (@react-pdf/renderer, généré sur l'appareil).
 * Charger ce module par `import()` : la bibliothèque PDF n'entre pas dans le paquet initial.
 */
import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { formatEuros } from '@orfesync/finance';
import type { DocPrintData } from '@/lib/domain/invoices';

/** Helvetica (police PDF standard) ne connaît pas les espaces fines : on les remplace. */
export const pdfText = (s: string) => s.replace(/[   ]/g, ' ').replace(/[’]/g, "'").replace(/\u2212/g, '-');
const eur = (c: number) => pdfText(formatEuros(c));
const date = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const qtyFr = (n: number) => String(n).replace('.', ',');

const INK = '#1d1a1b';
const MUTED = '#6b6466';
const LINE = '#e4dfdc';
const GRENAT = '#8a2a35';

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 70, fontSize: 9.5, fontFamily: 'Helvetica', color: INK, lineHeight: 1.35 },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  seller: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: GRENAT },
  muted: { color: MUTED },
  title: { fontSize: 20, fontFamily: 'Helvetica-Bold', textAlign: 'right' },
  number: { fontSize: 10.5, textAlign: 'right', marginTop: 2 },
  draft: { fontSize: 10, color: GRENAT, textAlign: 'right', marginTop: 4, fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 1, borderColor: LINE, padding: 10, width: 240 },
  label: { fontSize: 8, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 3 },
  th: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 4, marginTop: 22, fontFamily: 'Helvetica-Bold', fontSize: 8.5 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 6 },
  cLabel: { flex: 1, paddingRight: 8 },
  cNature: { width: 70 },
  cQty: { width: 36, textAlign: 'right' },
  cUnit: { width: 66, textAlign: 'right' },
  cVat: { width: 40, textAlign: 'right' },
  cTotal: { width: 72, textAlign: 'right' },
  totals: { marginLeft: 'auto', width: 230, marginTop: 12 },
  tLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5 },
  tStrong: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, marginTop: 3, borderTopWidth: 1, borderTopColor: INK, fontFamily: 'Helvetica-Bold', fontSize: 11 },
  mentions: { marginTop: 24, fontSize: 8, color: MUTED },
  footer: { position: 'absolute', bottom: 28, left: 40, right: 40, fontSize: 7.5, color: MUTED, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.5, borderTopColor: LINE, paddingTop: 6 },
});

export function InvoiceDocument({ d }: { d: DocPrintData }) {
  const assujetti = d.vatRegime === 'assujetti';
  const totalLabel = d.kind === 'credit_note' ? 'Total de l’avoir' : assujetti ? 'Total TTC' : 'Total';
  return (
    <Document title={pdfText(`${d.title} ${d.number}`)} author={pdfText(d.seller.name)} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.between}>
          <View style={{ maxWidth: 260 }}>
            <Text style={s.seller}>{pdfText(d.seller.name)}</Text>
            {d.seller.address ? <Text>{pdfText(d.seller.address)}</Text> : null}
            {d.seller.email ? <Text style={s.muted}>{pdfText(d.seller.email)}</Text> : null}
            {d.seller.phone ? <Text style={s.muted}>{pdfText(d.seller.phone)}</Text> : null}
            {d.seller.siret ? <Text style={s.muted}>SIRET {pdfText(d.seller.siret)}</Text> : null}
            {d.hallmark ? <Text style={s.muted}>{pdfText(d.hallmark)}</Text> : null}
          </View>
          <View>
            <Text style={s.title}>{pdfText(d.title)}</Text>
            <Text style={s.number}>{d.draft ? '' : `N° ${d.number}`}</Text>
            {d.draft ? <Text style={s.draft}>BROUILLON — sans valeur</Text> : null}
            <Text style={[s.number, s.muted]}>Date : {date(d.issuedAt)}</Text>
            {d.dueAt ? <Text style={[s.number, s.muted]}>{pdfText(d.dueLabel)} : {date(d.dueAt)}</Text> : null}
            {d.creditForNumber ? <Text style={[s.number, s.muted]}>Facture d&apos;origine : {d.creditForNumber}</Text> : null}
          </View>
        </View>

        <View style={[s.row, { marginTop: 26, justifyContent: 'flex-end' }]}>
          <View style={s.box}>
            <Text style={s.label}>Client</Text>
            {d.client ? (
              <>
                <Text style={{ fontFamily: 'Helvetica-Bold' }}>{pdfText(d.client.name)}</Text>
                {d.client.address ? <Text>{pdfText(d.client.address)}</Text> : null}
                {d.client.siret ? <Text style={s.muted}>SIRET {d.client.siret}</Text> : null}
                {d.client.tvaIntra ? <Text style={s.muted}>TVA {d.client.tvaIntra}</Text> : null}
              </>
            ) : (
              <Text style={s.muted}>—</Text>
            )}
          </View>
        </View>

        <View style={s.th}>
          <Text style={s.cLabel}>Désignation</Text>
          <Text style={s.cNature}>Nature</Text>
          <Text style={s.cQty}>Qté</Text>
          <Text style={s.cUnit}>{assujetti ? 'PU HT' : 'Prix unitaire'}</Text>
          {assujetti ? <Text style={s.cVat}>TVA</Text> : null}
          <Text style={s.cTotal}>{assujetti ? 'Total HT' : 'Total'}</Text>
        </View>
        {d.lines.map((l, i) => (
          <View key={i} style={s.tr} wrap={false}>
            <View style={s.cLabel}>
              <Text>{pdfText(l.label)}</Text>
              {l.detail ? <Text style={[s.muted, { fontSize: 8 }]}>{pdfText(l.detail)}</Text> : null}
            </View>
            <Text style={s.cNature}>{pdfText(l.nature)}</Text>
            <Text style={s.cQty}>{qtyFr(l.qty)}</Text>
            <Text style={s.cUnit}>{eur(l.unitCents)}</Text>
            {assujetti ? <Text style={s.cVat}>{qtyFr(l.vatPct ?? 0)} %</Text> : null}
            <Text style={s.cTotal}>{eur(l.totalCents)}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          {d.totals.bySale.htCents > 0 && d.totals.byService.htCents > 0 ? (
            <>
              <View style={s.tLine}><Text style={s.muted}>Dont ventes de bijoux</Text><Text>{eur(d.totals.bySale.htCents)}</Text></View>
              <View style={s.tLine}><Text style={s.muted}>Dont prestations</Text><Text>{eur(d.totals.byService.htCents)}</Text></View>
            </>
          ) : null}
          {assujetti ? (
            <>
              <View style={s.tLine}><Text>Total HT</Text><Text>{eur(d.totals.htCents)}</Text></View>
              {d.totals.vatByRate.map((v) => (
                <View key={v.ratePct} style={s.tLine}><Text>TVA {qtyFr(v.ratePct)} %</Text><Text>{eur(v.vatCents)}</Text></View>
              ))}
            </>
          ) : null}
          <View style={s.tStrong}><Text>{totalLabel}</Text><Text>{eur(d.totals.ttcCents)}</Text></View>
          {d.deductions.map((x, i) => (
            <View key={i} style={s.tLine}><Text style={s.muted}>{pdfText(x.label)}</Text><Text>- {eur(x.cents)}</Text></View>
          ))}
          {d.kind !== 'quote' && d.paidCents > 0 ? (
            <View style={s.tLine}><Text style={s.muted}>{d.kind === 'credit_note' ? 'Déjà remboursé' : 'Déjà réglé'}</Text><Text>- {eur(d.paidCents)}</Text></View>
          ) : null}
          {d.kind !== 'quote' && (d.deductions.length > 0 || d.paidCents > 0) ? (
            <View style={[s.tLine, { fontFamily: 'Helvetica-Bold' }]}><Text>{d.kind === 'credit_note' ? 'Reste à rembourser' : 'Reste à payer'}</Text><Text>{eur(Math.max(0, d.balanceCents))}</Text></View>
          ) : null}
        </View>

        {d.kind === 'quote' ? (
          <View style={{ marginTop: 26 }} wrap={false}>
            <Text style={s.muted}>Bon pour accord — date et signature :</Text>
            <View style={{ height: 50, borderWidth: 0.5, borderColor: LINE, marginTop: 4, width: 220 }} />
          </View>
        ) : null}

        {(d.seller.iban && d.kind !== 'credit_note' && d.kind !== 'quote') || d.note ? (
          <View style={{ marginTop: 18 }} wrap={false}>
            {d.note ? <Text>{pdfText(d.note)}</Text> : null}
            {d.seller.iban && d.kind !== 'credit_note' && d.kind !== 'quote' ? (
              <Text style={s.muted}>Règlement par virement : IBAN {pdfText(d.seller.iban)}{d.seller.bic ? ` · BIC ${pdfText(d.seller.bic)}` : ''}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={s.mentions}>
          {d.mentions.map((m, i) => (
            <Text key={i}>{pdfText(m)}</Text>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>{pdfText(d.seller.footer ?? d.seller.name)}</Text>
          <Text render={({ pageNumber, totalPages }) => `${d.draft ? 'Brouillon' : d.number} — ${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(d: DocPrintData): Promise<Blob> {
  return pdf(<InvoiceDocument d={d} />).toBlob();
}
