'use client';
/**
 * PDF d'un devis / facture / avoir / acompte (@react-pdf/renderer, généré sur l'appareil), gabarit commun de l'atelier.
 * Charger ce module par `import()` : la bibliothèque PDF n'entre pas dans le paquet initial.
 */
import { Document, Text, View, pdf } from '@react-pdf/renderer';
import type { DocPrintData } from '@/lib/domain/invoices';
import { BrandPage, Box, DEFAULT_ACCENT, Footer, INK, KeyFigure, LINE, Label, Letterhead, DocTitle, MONO, MUTED, Notice, blobData, clean, dateFr, eur, initialsOf, isHexColor, forPro, registerPdfFonts, type Brand } from '@/features/pdf/kit';

/** Nettoyage des textes pour le PDF (espaces fines absentes de la police). Conservé pour les autres modules. */
export const pdfText = clean;
const qtyFr = (n: number) => String(n).replace('.', ',');

/** Marque du document : identité figée à l'émission (vendeur), visuel actuel de l'atelier. */
function brandOfDoc(d: DocPrintData, logo?: string): Brand {
  const sel = d.seller;
  return {
    name: sel.name,
    address: sel.address ? [sel.address] : [],
    ...(sel.siret ? { siret: sel.siret } : {}),
    ...(sel.tvaIntra ? { tvaIntra: sel.tvaIntra } : {}),
    ...(sel.email ? { email: sel.email } : {}),
    ...(sel.phone ? { phone: sel.phone } : {}),
    ...(sel.footer ? { footer: sel.footer } : {}),
    accent: isHexColor(d.branding?.accent) ? d.branding!.accent! : DEFAULT_ACCENT,
    ...(logo ? { logo } : {}),
    poweredBy: d.branding?.poweredBy !== false,
    initials: initialsOf(sel.name),
  };
}

const W = { nature: 62, qty: 30, unit: 66, vat: 38, total: 72 };

export function InvoiceDocument({ d, brand: b }: { d: DocPrintData; brand?: Brand }) {
  const brand = b ?? brandOfDoc(d);
  const assujetti = d.vatRegime === 'assujetti';
  const totalLabel = d.kind === 'credit_note' ? 'Total de l’avoir' : assujetti ? 'Total TTC' : 'Total';
  const showBalance = d.kind !== 'quote' && (d.deductions.length > 0 || d.paidCents > 0);
  const th = { fontSize: 7.5, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: MUTED, fontWeight: 500 };
  return (
    <Document title={clean(`${d.title} ${d.number}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={d.draft ? 'Brouillon' : d.number} />}>
        <Letterhead brand={brand} identityExtra={[d.hallmark]}>
          <DocTitle
            brand={brand}
            title={d.title}
            number={d.draft ? undefined : d.number}
            badge={d.draft ? 'BROUILLON — sans valeur' : undefined}
            meta={[
              ['Date', dateFr(d.issuedAt)],
              [d.dueLabel, d.dueAt ? dateFr(d.dueAt) : undefined],
              ['Facture d’origine', d.creditForNumber],
            ]}
          />
        </Letterhead>

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 22 }}>
          <Box style={{ width: 250 }}>
            <Label>{d.kind === 'quote' ? 'Devis établi pour' : 'Client'}</Label>
            {d.client ? (
              <>
                <Text style={{ fontWeight: 600, fontSize: 10 }}>{clean(d.client.name)}</Text>
                {d.client.address ? <Text>{clean(d.client.address)}</Text> : null}
                {d.client.siret ? <Text style={{ color: MUTED }}>SIRET {d.client.siret}</Text> : null}
                {d.client.tvaIntra ? <Text style={{ color: MUTED }}>TVA {d.client.tvaIntra}</Text> : null}
              </>
            ) : <Text style={{ color: MUTED }}>—</Text>}
          </Box>
        </View>

        <View fixed style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: brand.accent, paddingBottom: 4, marginTop: 22 }}>
          <Text style={[th, { flex: 1 }]}>Désignation</Text>
          <Text style={[th, { width: W.nature }]}>Nature</Text>
          <Text style={[th, { width: W.qty, textAlign: 'right' }]}>Qté</Text>
          <Text style={[th, { width: W.unit, textAlign: 'right' }]}>{assujetti ? 'PU HT' : 'Prix unit.'}</Text>
          {assujetti ? <Text style={[th, { width: W.vat, textAlign: 'right' }]}>TVA</Text> : null}
          <Text style={[th, { width: W.total, textAlign: 'right' }]}>{assujetti ? 'Total HT' : 'Total'}</Text>
        </View>
        {d.lines.map((l, i) => (
          <View key={i} wrap={false} style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 6 }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontWeight: 500 }}>{clean(l.label)}</Text>
              {l.detail ? <Text style={{ color: MUTED, fontSize: 8 }}>{clean(l.detail)}</Text> : null}
            </View>
            <Text style={{ width: W.nature, color: MUTED }}>{clean(l.nature)}</Text>
            <Text style={{ width: W.qty, textAlign: 'right', fontFamily: MONO }}>{qtyFr(l.qty)}</Text>
            <Text style={{ width: W.unit, textAlign: 'right', fontFamily: MONO }}>{eur(l.unitCents)}</Text>
            {assujetti ? <Text style={{ width: W.vat, textAlign: 'right', fontFamily: MONO }}>{qtyFr(l.vatPct ?? 0)} %</Text> : null}
            <Text style={{ width: W.total, textAlign: 'right', fontFamily: MONO }}>{eur(l.totalCents)}</Text>
          </View>
        ))}

        <View wrap={false} style={{ marginLeft: 'auto', width: 240, marginTop: 12 }}>
          {d.totals.bySale.htCents > 0 && d.totals.byService.htCents > 0 ? (
            <>
              <Line label="Dont ventes de bijoux" value={eur(d.totals.bySale.htCents)} muted />
              <Line label="Dont prestations" value={eur(d.totals.byService.htCents)} muted />
            </>
          ) : null}
          {assujetti ? (
            <>
              <Line label="Total HT" value={eur(d.totals.htCents)} />
              {d.totals.vatByRate.map((v) => <Line key={v.ratePct} label={`TVA ${qtyFr(v.ratePct)} %`} value={eur(v.vatCents)} />)}
            </>
          ) : null}
          <KeyFigure brand={brand} label={totalLabel} value={eur(d.totals.ttcCents)} style={{ marginTop: 6 }} />
          {d.deductions.map((x, i) => <Line key={i} label={x.label} value={`- ${eur(x.cents)}`} muted />)}
          {d.kind !== 'quote' && d.paidCents > 0 ? <Line label={d.kind === 'credit_note' ? 'Déjà remboursé' : 'Déjà réglé'} value={`- ${eur(d.paidCents)}`} muted /> : null}
          {showBalance ? <Line label={d.kind === 'credit_note' ? 'Reste à rembourser' : 'Reste à payer'} value={eur(Math.max(0, d.balanceCents))} strong /> : null}
        </View>

        {d.kind === 'quote' ? (
          <View style={{ marginTop: 26 }} wrap={false}>
            <Label>Bon pour accord — date et signature</Label>
            <View style={{ height: 56, borderWidth: 0.8, borderColor: LINE, width: 240 }} />
          </View>
        ) : null}

        {(d.seller.iban && d.kind !== 'credit_note' && d.kind !== 'quote') || d.note ? (
          <View style={{ marginTop: 18 }} wrap={false}>
            {d.note ? <Text>{clean(d.note)}</Text> : null}
            {d.seller.iban && d.kind !== 'credit_note' && d.kind !== 'quote' ? (
              <Text style={{ color: MUTED, marginTop: 4 }}>Règlement par virement : <Text style={{ fontFamily: MONO, color: INK }}>IBAN {clean(d.seller.iban)}{d.seller.bic ? ` · BIC ${clean(d.seller.bic)}` : ''}</Text></Text>
            ) : null}
          </View>
        ) : null}

        {d.mentions.length ? (
          <View style={{ marginTop: 22, fontSize: 7.5, color: MUTED }}>
            {d.mentions.map((m, i) => <Text key={i}>{clean(m)}</Text>)}
          </View>
        ) : null}
        {d.draft ? <Notice>Brouillon : ce document n’a pas de numéro et n’a pas valeur de {d.title.toLowerCase()}.</Notice> : null}
      </BrandPage>
    </Document>
  );
}

function Line({ label, value, muted, strong }: { label: string; value: string; muted?: boolean; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5, ...(strong ? { borderTopWidth: 0.8, borderTopColor: INK, marginTop: 4, paddingTop: 5 } : {}) }}>
      <Text style={{ color: muted ? MUTED : INK, fontWeight: strong ? 600 : 400 }}>{clean(label)}</Text>
      <Text style={{ fontFamily: MONO, fontWeight: strong ? 500 : 400 }}>{clean(value)}</Text>
    </View>
  );
}

export async function renderInvoicePdf(d: DocPrintData): Promise<Blob> {
  registerPdfFonts();
  const base = brandOfDoc(d, await blobData(d.branding?.logoBlobId));
  const brand = d.pro ? await forPro(base, d.kind === 'quote' ? 'devis-pro' : 'facture-pro') : base;
  return pdf(<InvoiceDocument d={d} brand={brand} />).toBlob();
}
