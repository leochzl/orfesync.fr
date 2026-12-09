'use client';
import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { STATUS_LABELS } from '@orfesync/consignment';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import type { Client, ConsignmentRecord, Workshop } from '@orfesync/db-local';
import { termsLabel, type DepositRow } from '@/lib/domain/consignments';

/** Documents PDF des confiés (docs/7_CONFIES.md §6) : bon de dépôt, avenant de réassort, relevé de retour. */

let fontsReady = false;
function registerFonts() {
  if (fontsReady || typeof window === 'undefined') return;
  const base = `${window.location.origin}/fonts/pdf`;
  Font.register({ family: 'Geist', fonts: [{ src: `${base}/Geist-Regular.ttf` }, { src: `${base}/Geist-Medium.ttf`, fontWeight: 500 }, { src: `${base}/Geist-SemiBold.ttf`, fontWeight: 600 }] });
  Font.register({ family: 'GeistMono', fonts: [{ src: `${base}/GeistMono-Regular.ttf` }] });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

const s = StyleSheet.create({
  page: { fontFamily: 'Geist', fontSize: 9, padding: 36, color: '#1f1a1a' },
  row: { flexDirection: 'row' },
  h1: { fontSize: 18, fontWeight: 600, marginBottom: 2 },
  muted: { color: '#6b6262' },
  mono: { fontFamily: 'GeistMono' },
  box: { borderWidth: 0.5, borderColor: '#bbb', padding: 8, flex: 1 },
  th: { fontWeight: 600, backgroundColor: '#f3eeee', paddingVertical: 4, paddingHorizontal: 3, borderBottomWidth: 0.5, borderColor: '#bbb' },
  td: { paddingVertical: 4, paddingHorizontal: 3, borderBottomWidth: 0.5, borderColor: '#e2dcdc' },
  section: { marginTop: 14 },
  label: { fontSize: 8, color: '#6b6262', marginBottom: 2, textTransform: 'uppercase' },
});

const eur = (c: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(c / 100).replace(/ /g, ' ');
const day = (iso?: string) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-FR') : '—');
const addr = (a?: { line1?: string; line2?: string; postalCode?: string; city?: string }) => [a?.line1, a?.line2, [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter(Boolean).join('\n');

const COLS = [
  { key: 'photo', w: 34, label: '' },
  { key: 'ref', w: 70, label: 'Réf.' },
  { key: 'label', w: 0, label: 'Désignation' },
  { key: 'metal', w: 62, label: 'Métal' },
  { key: 'weight', w: 44, label: 'Poids' },
  { key: 'public', w: 58, label: 'Prix public' },
  { key: 'net', w: 58, label: 'Prix net' },
] as const;

interface Common {
  c: ConsignmentRecord;
  shop?: Client;
  workshop?: Partial<Workshop>;
  /** Photos (data URL) par pieceId. */
  photos: Record<string, string | undefined>;
}

function Header({ c, shop, workshop, title }: Common & { title: string }) {
  const w = workshop ?? {};
  return (
    <>
      <View style={[s.row, { justifyContent: 'space-between', marginBottom: 14 }]}>
        <View>
          <Text style={s.h1}>{title}</Text>
          <Text style={s.mono}>N° {c.number}</Text>
        </View>
        <View style={{ textAlign: 'right' }}>
          <Text>Remis le {day(c.signature?.signedAt ?? c.startDate)}</Text>
          <Text>Échéance : {day(c.dueDate)}</Text>
          <Text style={s.muted}>{STATUS_LABELS[c.status]}</Text>
        </View>
      </View>
      <View style={[s.row, { gap: 10 }]}>
        <View style={s.box}>
          <Text style={s.label}>Déposant</Text>
          <Text style={{ fontWeight: 600 }}>{w.nomCommercial || w.raisonSociale || ''}</Text>
          {w.nomCommercial && w.raisonSociale && w.nomCommercial !== w.raisonSociale ? <Text>{w.raisonSociale}</Text> : null}
          <Text>{addr(w.address)}</Text>
          {w.siret ? <Text>SIRET {w.siret}</Text> : null}
          {w.email ? <Text>{w.email}</Text> : null}
        </View>
        <View style={s.box}>
          <Text style={s.label}>Dépositaire</Text>
          <Text style={{ fontWeight: 600 }}>{shop?.name ?? ''}</Text>
          <Text>{addr(shop?.address)}</Text>
          {shop?.siret ? <Text>SIRET {shop.siret}</Text> : null}
          {shop?.tvaIntra ? <Text>TVA {shop.tvaIntra}</Text> : null}
          {shop?.email ? <Text>{shop.email}</Text> : null}
        </View>
      </View>
      <Text style={[s.section, s.muted]}>Rémunération du dépositaire : {termsLabel(c.terms).toLowerCase()}. Les bijoux restent la propriété du déposant jusqu’à leur vente.</Text>
    </>
  );
}

function PieceTable({ rows, photos, showState }: { rows: DepositRow[]; photos: Record<string, string | undefined>; showState?: boolean }) {
  const cell = (k: (typeof COLS)[number]['key'], r: DepositRow) => {
    const p = r.piece;
    switch (k) {
      case 'photo': return photos[r.pieceId] ? <Image src={photos[r.pieceId]!} style={{ width: 26, height: 26, objectFit: 'cover' }} /> : <Text> </Text>;
      case 'ref': return <Text style={s.mono}>{r.ref}</Text>;
      case 'label': return <Text>{p?.label ?? ''}{showState ? `  · ${{ deposit: 'en boutique', sold: 'vendue', returned: 'revenue', missing: 'manquante', draft: '' }[r.state]}` : ''}</Text>;
      case 'metal': return <Text>{p?.metal ? finenessLabel(p.metal, p.fineness) : '—'}</Text>;
      case 'weight': return <Text style={s.mono}>{p?.realWeightMg !== undefined ? formatGrams(p.realWeightMg).replace(/ /g, ' ') : '—'}</Text>;
      case 'public': return <Text style={[s.mono, { textAlign: 'right' }]}>{eur(r.pricePublicCents)}</Text>;
      case 'net': return <Text style={[s.mono, { textAlign: 'right' }]}>{eur(r.netCents)}</Text>;
    }
  };
  return (
    <View style={s.section}>
      <View style={s.row} fixed>
        {COLS.map((col) => <Text key={col.key} style={[s.th, col.w ? { width: col.w } : { flex: 1 }, col.key === 'public' || col.key === 'net' ? { textAlign: 'right' } : {}]}>{col.label}</Text>)}
      </View>
      {rows.map((r) => (
        <View key={r.pieceId} style={s.row} wrap={false}>
          {COLS.map((col) => <View key={col.key} style={[s.td, col.w ? { width: col.w } : { flex: 1 }]}>{cell(col.key, r)}</View>)}
        </View>
      ))}
      <View style={[s.row, { justifyContent: 'flex-end', marginTop: 6, gap: 16 }]}>
        <Text>{rows.length} pièce{rows.length > 1 ? 's' : ''}</Text>
        <Text>Valeur publique : <Text style={s.mono}>{eur(rows.reduce((n, r) => n + r.pricePublicCents, 0))}</Text></Text>
        <Text>Valeur nette : <Text style={s.mono}>{eur(rows.reduce((n, r) => n + r.netCents, 0))}</Text></Text>
      </View>
    </View>
  );
}

function Signatures({ c, signature }: { c: ConsignmentRecord; signature?: string }) {
  return (
    <View style={[s.row, s.section, { gap: 10 }]} wrap={false}>
      <View style={[s.box, { height: 90 }]}>
        <Text style={s.label}>Le déposant</Text>
      </View>
      <View style={[s.box, { height: 90 }]}>
        <Text style={s.label}>Le dépositaire{c.signature?.by ? ` — ${c.signature.by}` : ''}{c.signature?.signedAt ? `, le ${day(c.signature.signedAt)}` : ''}</Text>
        {signature ? <Image src={signature} style={{ height: 60, objectFit: 'contain' }} /> : null}
      </View>
    </View>
  );
}

const Footer = () => (
  <Text style={{ position: 'absolute', bottom: 20, left: 36, right: 36, fontSize: 7, color: '#8a8080', textAlign: 'center' }} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
);

/** Bon de dépôt (avenant 0) ou avenant de réassort n° `addendum`. */
export async function depositPdf(input: Common & { rows: DepositRow[]; addendum?: number; signature?: string }): Promise<Blob> {
  registerFonts();
  const { c, addendum } = input;
  const rows = addendum === undefined ? input.rows : input.rows.filter((r) => r.addendum === addendum);
  const title = addendum ? `Avenant n° ${addendum} au bon de dépôt` : 'Bon de dépôt-vente';
  const doc = (
    <Document title={`${title} ${c.number}`} author={input.workshop?.nomCommercial || input.workshop?.raisonSociale || ''}>
      <Page size="A4" style={s.page}>
        <Header {...input} title={title} />
        <PieceTable rows={rows} photos={input.photos} />
        {c.conditions ? (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Conditions du dépôt</Text>
            <Text>{c.conditions}</Text>
          </View>
        ) : null}
        <Text style={[s.section, s.muted, { fontSize: 7.5 }]}>Modèle de document fourni à titre indicatif ; le contrat de dépôt-vente est à faire relire par un professionnel du droit.</Text>
        <Signatures c={c} signature={addendum ? undefined : input.signature} />
        <Footer />
      </Page>
    </Document>
  );
  return pdf(doc).toBlob();
}

/** Relevé du dépôt : pièces revenues / vendues / manquantes / encore en boutique, montant dû au prix net. */
export async function statementPdf(input: Common & { rows: DepositRow[] }): Promise<Blob> {
  registerFonts();
  const { c, rows } = input;
  const sold = rows.filter((r) => r.state === 'sold');
  const groups: [string, DepositRow[]][] = [
    ['Vendues', sold],
    ['Revenues', rows.filter((r) => r.state === 'returned')],
    ['Manquantes', rows.filter((r) => r.state === 'missing')],
    ['En boutique', rows.filter((r) => r.state === 'deposit')],
  ];
  const due = sold.reduce((n, r) => n + r.netCents, 0);
  const doc = (
    <Document title={`Relevé ${c.number}`}>
      <Page size="A4" style={s.page}>
        <Header {...input} title={c.status === 'closed' ? 'Relevé de retour' : 'Relevé de dépôt'} />
        {groups.filter(([, g]) => g.length).map(([label, g]) => (
          <View key={label} style={s.section}>
            <Text style={{ fontWeight: 600, fontSize: 11 }}>{label} ({g.length})</Text>
            <PieceTable rows={g} photos={input.photos} />
          </View>
        ))}
        <View style={[s.section, s.row, { justifyContent: 'flex-end' }]}>
          <Text style={{ fontSize: 12, fontWeight: 600 }}>Montant dû au déposant (pièces vendues, prix net) : <Text style={s.mono}>{eur(due)}</Text></Text>
        </View>
        <Footer />
      </Page>
    </Document>
  );
  return pdf(doc).toBlob();
}
