'use client';
import { Document, Image, Text, View, pdf } from '@react-pdf/renderer';
import { STATUS_LABELS } from '@orfesync/consignment';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import type { Client, ConsignmentRecord, Workshop } from '@orfesync/db-local';
import { termsLabel, type DepositRow } from '@/lib/domain/consignments';
import { BrandPage, Box, DocTitle, Footer, KeyFigure, LINE, Label, Letterhead, MONO, MUTED, Notice, Table, addressLines, clean, dateFr, eur, forPro, loadBrand, qrDataUrl, registerPdfFonts, tint, type Brand, type Col } from '@/features/pdf/kit';

/** Documents PDF des confiés (docs/7_CONFIES.md §6) : bon de dépôt, avenant de réassort, relevé de retour. Gabarit commun. */

interface Common {
  c: ConsignmentRecord;
  shop?: Client;
  workshop?: Partial<Workshop>;
  /** Photos (data URL) par pieceId. */
  photos: Record<string, string | undefined>;
}

const STATE_LABEL: Record<DepositRow['state'], string> = { deposit: 'en boutique', sold: 'vendue', returned: 'revenue', missing: 'manquante', draft: '' };

function Header({ c, shop, brand, title }: Common & { brand: Brand; title: string }) {
  return (
    <>
      <Letterhead brand={brand} compact>
        <DocTitle
          brand={brand}
          title={title}
          number={c.number}
          meta={[
            ['Remis le', dateFr((c.signature?.signedAt ?? c.startDate).slice(0, 10))],
            ['Échéance', dateFr(c.dueDate)],
            ['Statut', STATUS_LABELS[c.status]],
          ]}
        />
      </Letterhead>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
        <Box style={{ flex: 1 }}>
          <Label>Déposant</Label>
          <Text style={{ fontWeight: 600, fontSize: 10 }}>{clean(brand.name)}</Text>
          {brand.legalName ? <Text>{clean(brand.legalName)}</Text> : null}
          {brand.address.map((l) => <Text key={l}>{clean(l)}</Text>)}
          {brand.siret ? <Text style={{ color: MUTED }}>SIRET {brand.siret}</Text> : null}
          {brand.email ? <Text style={{ color: MUTED }}>{clean(brand.email)}</Text> : null}
        </Box>
        <Box style={{ flex: 1 }}>
          <Label>Dépositaire</Label>
          <Text style={{ fontWeight: 600, fontSize: 10 }}>{clean(shop?.name ?? '')}</Text>
          {addressLines(shop?.address).map((l) => <Text key={l}>{clean(l)}</Text>)}
          {shop?.siret ? <Text style={{ color: MUTED }}>SIRET {shop.siret}</Text> : null}
          {shop?.tvaIntra ? <Text style={{ color: MUTED }}>TVA {shop.tvaIntra}</Text> : null}
          {shop?.email ? <Text style={{ color: MUTED }}>{clean(shop.email)}</Text> : null}
        </Box>
      </View>
      <Text style={{ marginTop: 12, color: MUTED }}>Rémunération du dépositaire : {clean(termsLabel(c.terms).toLowerCase())}. Les bijoux restent la propriété du déposant jusqu’à leur vente.</Text>
    </>
  );
}

function PieceTable({ brand, rows, photos, showState }: { brand: Brand; rows: DepositRow[]; photos: Record<string, string | undefined>; showState?: boolean }) {
  const cols: Col<DepositRow>[] = [
    { key: 'photo', label: '', w: 32, cell: (r) => (photos[r.pieceId] ? <Image src={photos[r.pieceId]!} style={{ width: 26, height: 26, objectFit: 'cover' }} /> : <View style={{ width: 26, height: 26, backgroundColor: tint(brand.accent, 0.06) }} />) },
    { key: 'ref', label: 'Réf.', w: 66, mono: true, cell: (r) => r.ref },
    { key: 'label', label: 'Désignation', cell: (r) => <Text>{clean(r.piece?.label ?? '')}{showState && STATE_LABEL[r.state] ? <Text style={{ color: MUTED }}>{`  · ${STATE_LABEL[r.state]}`}</Text> : null}</Text> },
    { key: 'metal', label: 'Métal', w: 70, cell: (r) => (r.piece?.metal ? finenessLabel(r.piece.metal, r.piece.fineness) : '—') },
    { key: 'weight', label: 'Poids', w: 46, align: 'right', mono: true, cell: (r) => (r.piece?.realWeightMg !== undefined ? formatGrams(r.piece.realWeightMg) : '—') },
    { key: 'public', label: 'Prix public', w: 62, align: 'right', mono: true, cell: (r) => eur(r.pricePublicCents) },
    { key: 'net', label: 'Prix net', w: 62, align: 'right', mono: true, cell: (r) => eur(r.netCents) },
  ];
  return <Table brand={brand} cols={cols} rows={rows} rowKey={(r) => r.pieceId} style={{ marginTop: 8 }} />;
}

function Totals({ brand, rows }: { brand: Brand; rows: DepositRow[] }) {
  const pub = rows.reduce((n, r) => n + r.pricePublicCents, 0);
  const net = rows.reduce((n, r) => n + r.netCents, 0);
  return (
    <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
      <Stat label="Pièces" value={String(rows.length)} />
      <Stat label="Valeur publique" value={eur(pub)} />
      <KeyFigure brand={brand} label="Valeur nette (déposant)" value={eur(net)} style={{ flex: 1.3 }} />
    </View>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flex: 1, borderWidth: 0.8, borderColor: LINE, paddingVertical: 8, paddingHorizontal: 12 }}>
    <Label>{label}</Label>
    <Text style={{ fontFamily: MONO, fontSize: 13, lineHeight: 1.25 }}>{clean(value)}</Text>
  </View>
);

/** Bloc « Portail boutique » : QR vers le lien du dépôt (la boutique y déclare ses ventes). */
function PortalBlock({ brand, url, qr }: { brand: Brand; url: string; qr: string }) {
  return (
    <View wrap={false} style={{ flexDirection: 'row', gap: 12, marginTop: 16, borderWidth: 0.8, borderColor: brand.accent, padding: 10, alignItems: 'center' }}>
      <Image src={qr} style={{ width: 64, height: 64 }} />
      <View style={{ flex: 1 }}>
        <Label color={brand.accent}>Portail boutique</Label>
        <Text>Scannez ce code pour voir les pièces confiées et déclarer une vente au fil de l’eau, sans compte à créer.</Text>
        <Text style={{ fontFamily: MONO, fontSize: 7.5, color: MUTED, marginTop: 3 }}>{clean(url)}</Text>
      </View>
    </View>
  );
}

function Signatures({ c, signature }: { c: ConsignmentRecord; signature?: string }) {
  return (
    <View wrap={false} style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
      <Box style={{ flex: 1, height: 90 }}>
        <Label>Le déposant</Label>
      </Box>
      <Box style={{ flex: 1, height: 90 }}>
        <Label>Le dépositaire{c.signature?.by ? ` — ${clean(c.signature.by)}` : ''}{c.signature?.signedAt ? `, le ${dateFr(c.signature.signedAt.slice(0, 10))}` : ''}</Label>
        {signature ? <Image src={signature} style={{ height: 58, objectFit: 'contain' }} /> : null}
      </Box>
    </View>
  );
}

async function prepare(input: Common) {
  registerPdfFonts();
  const brand = await forPro(await loadBrand(input.workshop), 'bon-de-depot');
  const qr = input.c.portalUrl ? await qrDataUrl(input.c.portalUrl).catch(() => undefined) : undefined;
  return { brand, qr };
}

/** Bon de dépôt (avenant 0) ou avenant de réassort n° `addendum`. */
export async function depositPdf(input: Common & { rows: DepositRow[]; addendum?: number; signature?: string }): Promise<Blob> {
  const { brand, qr } = await prepare(input);
  return pdf(<DepositDocument {...input} brand={brand} qr={qr} />).toBlob();
}

export function DepositDocument(input: Common & { rows: DepositRow[]; addendum?: number; signature?: string; brand: Brand; qr?: string }) {
  const { c, addendum, brand, qr } = input;
  const rows = addendum === undefined ? input.rows : input.rows.filter((r) => r.addendum === addendum);
  const title = addendum ? `Avenant n° ${addendum} au bon de dépôt` : 'Bon de dépôt-vente';
  return (
    <Document title={clean(`${title} ${c.number}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={c.number} />}>
        <Header {...input} brand={brand} title={title} />
        <PieceTable brand={brand} rows={rows} photos={input.photos} />
        <Totals brand={brand} rows={rows} />
        {c.conditions ? (
          <View style={{ marginTop: 16 }} wrap={false}>
            <Label>Conditions du dépôt</Label>
            <Text>{clean(c.conditions)}</Text>
          </View>
        ) : null}
        {qr && c.portalUrl ? <PortalBlock brand={brand} url={c.portalUrl} qr={qr} /> : null}
        <Signatures c={c} signature={addendum ? undefined : input.signature} />
        <Notice>Modèle de document fourni à titre indicatif ; le contrat de dépôt-vente est à faire relire par un professionnel du droit.</Notice>
      </BrandPage>
    </Document>
  );
}

/** Relevé du dépôt : pièces revenues / vendues / manquantes / encore en boutique, montant dû au prix net. */
export async function statementPdf(input: Common & { rows: DepositRow[] }): Promise<Blob> {
  const { brand, qr } = await prepare(input);
  return pdf(<StatementDocument {...input} brand={brand} qr={qr} />).toBlob();
}

export function StatementDocument(input: Common & { rows: DepositRow[]; brand: Brand; qr?: string }) {
  const { c, rows, brand, qr } = input;
  const sold = rows.filter((r) => r.state === 'sold');
  const groups: [string, DepositRow[]][] = [
    ['Vendues', sold],
    ['Revenues', rows.filter((r) => r.state === 'returned')],
    ['Manquantes', rows.filter((r) => r.state === 'missing')],
    ['En boutique', rows.filter((r) => r.state === 'deposit')],
  ];
  const due = sold.reduce((n, r) => n + r.netCents, 0);
  const soldPublic = sold.reduce((n, r) => n + r.pricePublicCents, 0);
  return (
    <Document title={clean(`Relevé ${c.number}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={c.number} />}>
        <Header {...input} brand={brand} title={c.status === 'closed' ? 'Relevé de retour' : 'Relevé de dépôt'} />
        <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <Stat label="Confiées" value={String(rows.length)} />
          <Stat label="Vendues" value={`${sold.length} · ${eur(soldPublic)}`} />
          <KeyFigure brand={brand} label="Montant dû au déposant" value={eur(due)} sub="Pièces vendues, au prix net" style={{ flex: 1.4 }} />
        </View>
        {groups.filter(([, g]) => g.length).map(([label, g]) => (
          <View key={label} style={{ marginTop: 16 }}>
            <Text style={{ fontWeight: 600, fontSize: 11, color: brand.accent }}>{label} <Text style={{ color: MUTED, fontWeight: 400 }}>({g.length})</Text></Text>
            <PieceTable brand={brand} rows={g} photos={input.photos} />
          </View>
        ))}
        {qr && c.portalUrl && c.status !== 'closed' ? <PortalBlock brand={brand} url={c.portalUrl} qr={qr} /> : null}
      </BrandPage>
    </Document>
  );
}
