'use client';
/** Bilan de salon en PDF (CA, pièces, panier moyen, frais, marge, ventes par mode et par modèle). Gabarit commun. Charger par `import()`. */
import { Document, Text, View, pdf } from '@react-pdf/renderer';
import type { FairSummary } from '@orfesync/consignment';
import { PAYMENT_LABELS } from '@orfesync/registry';
import type { Fair, PosSale, Workshop } from '@orfesync/db-local';
import { BrandPage, DocTitle, Footer, KeyFigure, LINE, Label, Letterhead, MONO, MUTED, Notice, Table, clean, dateFr, dateTimeFr, eur, loadBrand, registerPdfFonts, type Brand, type Col, type Style } from '@/features/pdf/kit';

const STATUS: Record<Fair['status'], string> = { planned: 'À préparer', packed: 'Lot prêt', running: 'En cours', closed: 'Clos' };

export interface FairPdfInput {
  fair: Fair;
  report: FairSummary;
  /** Nom des modèles par id. */
  modelNames: Record<string, string>;
  tickets: PosSale[];
  /** Pièces encore dans le lot (salon non clos). */
  lotCount?: number;
  workshop?: Partial<Workshop>;
}

export function FairDocument({ fair: f, report: r, modelNames, tickets, lotCount, brand }: FairPdfInput & { brand: Brand }) {
  const byModel = Object.entries(r.byModel).sort((a, b) => b[1].revenueCents - a[1].revenueCents);
  const byMethod = Object.entries(r.byMethod) as [keyof typeof PAYMENT_LABELS, { count: number; revenueCents: number }][];
  const ticketCols: Col<PosSale>[] = [
    { key: 'n', label: 'Ticket', w: 80, mono: true, cell: (t) => t.number },
    { key: 'at', label: 'Date', w: 96, mono: true, cell: (t) => dateTimeFr(t.at) },
    { key: 'l', label: 'Pièces', cell: (t) => [...t.lines.map((l) => l.label), ...(t.partnerLines ?? []).map((l) => `${l.label} (${f.partners?.find((p) => p.id === l.partnerId)?.name ?? 'partenaire'})`)].join(', ') },
    { key: 'm', label: 'Paiement', w: 62, cell: (t) => PAYMENT_LABELS[t.method] },
    { key: 't', label: 'Montant', w: 66, align: 'right', mono: true, cell: (t) => { const v = t.totalCents + (t.partnerTotalCents ?? 0); return t.cancelledAt ? `Annulé (${eur(v)})` : eur(v); } },
  ];
  const dates = `${dateFr(f.startDate)}${f.endDate !== f.startDate ? ` au ${dateFr(f.endDate)}` : ''}`;
  return (
    <Document title={clean(`Bilan — ${f.name}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={f.number ?? 'Bilan de salon'} />}>
        <Letterhead brand={brand}>
          <DocTitle brand={brand} title="Bilan de salon" number={f.number} meta={[['Salon', f.name], ['Lieu', f.place], ['Dates', dates], ['Statut', STATUS[f.status]]]} />
        </Letterhead>

        <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 22 }}>
          <KeyFigure brand={brand} label="Chiffre d’affaires" value={eur(r.revenueCents)} sub={`${r.count} pièce${r.count > 1 ? 's' : ''} vendue${r.count > 1 ? 's' : ''}`} style={{ flex: 1.3 }} />
          <Stat label="Panier moyen" value={eur(r.averageCents)} />
          <Stat label={f.partners?.length ? 'Ma part des frais' : 'Frais'} value={eur(r.feesCents)} />
          <Stat label="Marge" value={eur(r.marginCents)} sub="CA − frais − coût de revient" />
        </View>

        <View style={{ flexDirection: 'row', gap: 20, marginTop: 20 }}>
          <View style={{ flex: 1 }}>
            <Section brand={brand} title="Par mode de paiement" />
            {byMethod.length ? byMethod.map(([m, v]) => <Row key={m} k={`${PAYMENT_LABELS[m]} (${v.count})`} v={eur(v.revenueCents)} />) : <Text style={{ color: MUTED }}>Aucune vente.</Text>}
            <Section brand={brand} title="Frais" style={{ marginTop: 14 }} />
            {f.fees.length ? f.fees.map((x, i) => <Row key={i} k={x.label} v={eur(x.amountCents)} />) : <Text style={{ color: MUTED }}>Aucun frais saisi.</Text>}
            {f.fees.length ? <Row k={f.partners?.length ? 'Ma part des frais (stand partagé)' : 'Total des frais'} v={eur(r.feesCents)} strong /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Section brand={brand} title="Par modèle" />
            {byModel.length ? byModel.map(([m, v]) => <Row key={m} k={`${modelNames[m] ?? 'Modèle'} (${v.count})`} v={eur(v.revenueCents)} />) : <Text style={{ color: MUTED }}>Pas de pièce rattachée à un modèle.</Text>}
            {r.count - byModel.reduce((n, [, v]) => n + v.count, 0) > 0 && byModel.length ? <Row k={`Pièces uniques (${r.count - byModel.reduce((n, [, v]) => n + v.count, 0)})`} v={eur(r.revenueCents - byModel.reduce((n, [, v]) => n + v.revenueCents, 0))} /> : null}
          </View>
        </View>

        {r.missingCost.length ? <Notice>Coût de revient inconnu pour {r.missingCost.length} pièce{r.missingCost.length > 1 ? 's' : ''} vendue{r.missingCost.length > 1 ? 's' : ''} : la marge est surestimée.</Notice> : null}
        {f.status === 'closed' && (f.missingIds?.length ?? 0) > 0 ? <Notice>{f.missingIds!.length} pièce(s) manquante(s) au retour.</Notice> : null}
        {f.status !== 'closed' && lotCount ? <Notice>{lotCount} pièce(s) encore dans le lot du salon.</Notice> : null}

        {tickets.length ? (
          <View style={{ marginTop: 20 }}>
            <Section brand={brand} title={`Tickets (${tickets.length})`} />
            <Table brand={brand} cols={ticketCols} rows={tickets} rowKey={(t) => t.id} />
          </View>
        ) : null}
        {f.notes ? (
          <View style={{ marginTop: 16 }} wrap={false}>
            <Label>Notes</Label>
            <Text>{clean(f.notes)}</Text>
          </View>
        ) : null}
        <Notice>Bilan de gestion indicatif, calculé à partir des ventes en caisse : ce n’est pas un document comptable.</Notice>
      </BrandPage>
    </Document>
  );
}

const Section = ({ brand, title, style }: { brand: Brand; title: string; style?: Style }) => (
  <Text style={[{ fontWeight: 600, fontSize: 10, color: brand.accent, borderBottomWidth: 1, borderBottomColor: brand.accent, paddingBottom: 3, marginBottom: 4 }, style ?? {}]}>{clean(title)}</Text>
);

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
    <View style={{ flex: 1 }}><Text style={{ fontWeight: strong ? 600 : 400 }}>{clean(k)}</Text></View>
    <Text style={{ fontFamily: MONO, fontWeight: strong ? 500 : 400 }}>{clean(v)}</Text>
  </View>
);

const Stat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <View style={{ flex: 1, borderWidth: 0.8, borderColor: LINE, paddingVertical: 8, paddingHorizontal: 10 }}>
    <Label>{label}</Label>
    <Text style={{ fontFamily: MONO, fontSize: 12, lineHeight: 1.25 }}>{clean(value)}</Text>
    {sub ? <Text style={{ color: MUTED, fontSize: 6.5, marginTop: 2 }}>{clean(sub)}</Text> : null}
  </View>
);

export async function renderFairPdf(input: FairPdfInput): Promise<Blob> {
  registerPdfFonts();
  const brand = await loadBrand(input.workshop);
  return pdf(<FairDocument {...input} brand={brand} />).toBlob();
}
