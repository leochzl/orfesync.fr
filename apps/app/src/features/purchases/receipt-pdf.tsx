'use client';
/**
 * Reçu d'achat (particulier), bon de réception de matière (cliente) ou fiche d'achat fournisseur en PDF,
 * remis au vendeur / à la cliente (docs/6_REGISTRES_LEGAUX.md §3). Gabarit commun. Charger par `import()`.
 */
import { Document, Image, Text, View, pdf } from '@react-pdf/renderer';
import { fineWeightMg, finenessLabel, formatGrams } from '@orfesync/metals';
import { PAYMENT_LABELS, entryNumber } from '@orfesync/registry';
import type { Counterparty, Material, Purchase, RegistryRecord, Workshop } from '@orfesync/db-local';
import { formatQty } from '@/features/materials/labels';
import { Box, BrandPage, DocTitle, Footer, KeyFigure, LINE, Label, Letterhead, MONO, MUTED, Notice, Table, addressLines, blobData, clean, dateFr, dateTimeFr, eur, loadBrand, registerPdfFonts, type Brand, type Col } from '@/features/pdf/kit';

const TITLE: Record<Purchase['kind'], string> = { individual: 'Reçu d’achat de métaux précieux', supplier: 'Achat fournisseur', client_material: 'Bon de réception de matière' };
const ID_LABEL: Record<string, string> = { cni: 'Carte d’identité', passport: 'Passeport', titre_sejour: 'Titre de séjour', permis: 'Permis de conduire', other: 'Pièce' };

export interface ReceiptPdfInput {
  purchase: Purchase;
  counterparty?: Counterparty;
  workshop: Partial<Workshop>;
  materials: Map<string, Material>;
  entries: Pick<RegistryRecord, 'series' | 'seq'>[];
}

type Line = Purchase['lines'][number];

export function ReceiptDocument({ purchase: p, counterparty: c, workshop: w, materials, entries, brand, signature }: ReceiptPdfInput & { brand: Brand; signature?: string }) {
  const isClient = p.kind === 'client_material';
  const isSupplier = p.kind === 'supplier';
  const weight = p.lines.reduce((s, l) => s + (l.weightMg ?? 0), 0);
  const fine = p.lines.reduce((s, l) => s + (l.weightMg && l.fineness ? fineWeightMg(l.weightMg, l.fineness) : 0), 0);
  const who = p.kind === 'supplier' ? 'Fournisseur' : isClient ? 'Cliente' : 'Vendeur';
  const cols: Col<Line>[] = [
    {
      key: 'd', label: 'Désignation', cell: (l) => (
        <View>
          <Text style={{ fontWeight: 500 }}>{clean(l.designation)}</Text>
          {l.hallmarks ? <Text style={{ color: MUTED, fontSize: 8 }}>Poinçons : {clean(l.hallmarks)}</Text> : null}
        </View>
      ),
    },
    { key: 'm', label: 'Métal et titre', w: 96, cell: (l) => (l.metal ? finenessLabel(l.metal, l.fineness) : '—') },
    { key: 'w', label: isSupplier ? 'Quantité' : 'Pesée', w: 62, align: 'right', mono: true, cell: (l) => (isSupplier ? formatQty(materials.get(l.materialId)?.unit, l.qty) : formatGrams(l.weightMg ?? 0)) },
    ...(!isSupplier ? [{ key: 'f', label: 'Poids fin', w: 62, align: 'right', mono: true, cell: (l: Line) => (l.weightMg && l.fineness ? formatGrams(fineWeightMg(l.weightMg, l.fineness)) : '—') } as Col<Line>] : []),
    ...(!isClient ? [{ key: 'p', label: 'Prix', w: 72, align: 'right', mono: true, cell: (l: Line) => eur(l.priceCents) } as Col<Line>] : []),
  ];
  return (
    <Document title={clean(`${TITLE[p.kind]} ${p.number}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={p.number} />}>
        <Letterhead brand={brand} identityExtra={[w.declarationExistence?.number ? `Déclaration d’existence n° ${w.declarationExistence.number}` : '']}>
          <DocTitle
            brand={brand}
            title={TITLE[p.kind]}
            number={p.number}
            badge={p.cancelledAt ? `ANNULÉ le ${dateFr(p.cancelledAt.slice(0, 10))}` : undefined}
            meta={[['Date', dateTimeFr(p.at)], ['Facture fournisseur', p.supplierRef]]}
          />
        </Letterhead>

        <Box style={{ marginTop: 20 }}>
          <Label>{who}</Label>
          <Text style={{ fontWeight: 600, fontSize: 10 }}>{clean([c?.firstName, c?.name].filter(Boolean).join(' ') || '—')}</Text>
          {addressLines(c?.address).length ? <Text>{clean(addressLines(c?.address).join(', '))}</Text> : null}
          {c?.idDocument?.number ? (
            <Text style={{ color: MUTED }}>
              {ID_LABEL[c.idDocument.type] ?? 'Pièce'} n° <Text style={{ fontFamily: MONO }}>{clean(c.idDocument.number)}</Text>
              {c.idDocument.issuedBy ? `, délivrée par ${clean(c.idDocument.issuedBy)}` : ''}{c.idDocument.issuedAt ? ` le ${dateFr(c.idDocument.issuedAt)}` : ''}
            </Text>
          ) : null}
          {c?.email || c?.phone ? <Text style={{ color: MUTED }}>{clean([c.email, c.phone].filter(Boolean).join(' · '))}</Text> : null}
        </Box>

        <Table brand={brand} cols={cols} rows={p.lines} rowKey={(_, i) => String(i)} style={{ marginTop: 18 }} />

        <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {weight ? <Stat label="Pesée totale" value={formatGrams(weight)} /> : null}
          {fine ? <Stat label="Poids fin" value={formatGrams(fine)} /> : null}
          {!isClient ? <KeyFigure brand={brand} label={p.kind === 'individual' ? 'Montant payé au vendeur' : 'Total'} value={eur(p.totalCents)} sub={p.payment ? `${PAYMENT_LABELS[p.payment.method]}${p.payment.ref ? ` — réf. ${p.payment.ref}` : ''}` : undefined} style={{ flex: 1.4 }} /> : null}
        </View>

        {entries.length ? <Text style={{ marginTop: 10, color: MUTED, fontSize: 8 }}>Inscrit au livre de police : <Text style={{ fontFamily: MONO }}>{entries.map((e) => entryNumber(e)).join(', ')}</Text></Text> : null}
        {p.note ? <Text style={{ marginTop: 8 }}>{clean(p.note)}</Text> : null}

        {p.kind === 'individual' ? <Text style={{ marginTop: 16 }}>Le vendeur certifie être propriétaire des objets cédés, en avoir la libre disposition, et avoir reçu le paiement indiqué.</Text> : null}
        {isClient ? <Text style={{ marginTop: 16 }}>Matière reçue pour travail, restant la propriété de la cliente. Le poids restitué ou intégré à la pièce sera indiqué à la livraison.</Text> : null}

        {!isSupplier ? (
          <View wrap={false} style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Box style={{ flex: 1, height: 92 }}>
              <Label>Pour l’atelier</Label>
            </Box>
            <Box style={{ flex: 1, height: 92 }}>
              <Label>Signature {p.kind === 'individual' ? 'du vendeur' : 'de la cliente'}</Label>
              {signature ? <Image src={signature} style={{ height: 60, objectFit: 'contain' }} /> : null}
            </Box>
          </View>
        ) : null}
        {p.kind === 'individual' ? <Notice>Document remis au vendeur. Mentions et conservation à faire valider par le bureau de garantie.</Notice> : null}
      </BrandPage>
    </Document>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flex: 1, borderWidth: 0.8, borderColor: LINE, paddingVertical: 8, paddingHorizontal: 12 }}>
    <Label>{label}</Label>
    <Text style={{ fontFamily: MONO, fontSize: 13, lineHeight: 1.25 }}>{clean(value)}</Text>
  </View>
);

export async function renderReceiptPdf(input: ReceiptPdfInput): Promise<Blob> {
  registerPdfFonts();
  const brand = await loadBrand(input.workshop);
  const signature = await blobData(input.purchase.signatureBlobId);
  return pdf(<ReceiptDocument {...input} brand={brand} signature={signature} />).toBlob();
}
