'use client';
/**
 * Relevé de fin de salon d'une partenaire de stand partagé (docs/14_STAND_PARTAGE.md §7) : ventes, retenues, net à
 * verser, pièces vendues et invendus à rendre. Document pour une pro (bandeau OrfèSync, docs/9_PROPAGATION.md). Charger par `import()`.
 */
import { Document, Text, View, pdf } from '@react-pdf/renderer';
import type { StandStatement } from '@orfesync/consignment';
import { PAYMENT_LABELS } from '@orfesync/registry';
import type { Fair, FairPartner, PartnerItem } from '@orfesync/db-local';
import { BrandPage, DocTitle, Footer, KeyFigure, LINE, Letterhead, MONO, MUTED, Notice, Table, clean, dateFr, dateTimeFr, eur, forPro, loadBrand, registerPdfFonts, type Brand, type Col, type Style } from '@/features/pdf/kit';

export interface StandPdfInput {
  fair: Fair;
  partner: FairPartner;
  statement: StandStatement;
  version: number;
  sales: { ticket: string; at: string; label: string; netCents: number; method: keyof typeof PAYMENT_LABELS }[];
  unsold: { item: PartnerItem; left: number }[];
  workshopName: string;
}

export function StandDocument({ fair: f, partner, statement: s, version, sales, unsold, workshopName, brand }: StandPdfInput & { brand: Brand }) {
  const dates = `${dateFr(f.startDate)}${f.endDate !== f.startDate ? ` au ${dateFr(f.endDate)}` : ''}`;
  const saleCols: Col<StandPdfInput['sales'][number]>[] = [
    { key: 't', label: 'Ticket', w: 80, mono: true, cell: (x) => x.ticket },
    { key: 'd', label: 'Date', w: 96, mono: true, cell: (x) => dateTimeFr(x.at) },
    { key: 'l', label: 'Pièce', cell: (x) => x.label },
    { key: 'm', label: 'Paiement', w: 62, cell: (x) => PAYMENT_LABELS[x.method] },
    { key: 'p', label: 'Montant', w: 66, align: 'right', mono: true, cell: (x) => eur(x.netCents) },
  ];
  const owes = s.netCents < 0;
  return (
    <Document title={clean(`Relevé — ${f.name} — ${partner.name}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} footer={<Footer brand={brand} reference={`${f.number ?? 'Salon'} · relevé ${partner.name}${version > 1 ? ` (v${version})` : ''}`} />}>
        <Letterhead brand={brand}>
          <DocTitle brand={brand} title={version > 1 ? 'Relevé de stand partagé (rectificatif)' : 'Relevé de stand partagé'} number={f.number} badge={version > 1 ? `Version ${version}` : undefined} meta={[['Salon', f.name], ['Lieu', f.place], ['Dates', dates], ['Créatrice', partner.name], ['SIRET', partner.siret]]} />
        </Letterhead>

        <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 22 }}>
          <KeyFigure brand={brand} label={owes ? `Vous devez à ${workshopName}` : 'Reste à vous verser'} value={eur(Math.abs(s.netCents))} sub={`${s.count} pièce${s.count > 1 ? 's' : ''} vendue${s.count > 1 ? 's' : ''}`} style={{ flex: 1.3 }} />
          <Stat label="Ventes" value={eur(s.salesCents)} />
          <Stat label="Part des frais" value={eur(s.feeShareCents)} />
        </View>

        <View style={{ marginTop: 20 }} wrap={false}>
          <Section brand={brand} title="Calcul" />
          <Row k="Ventes" v={eur(s.salesCents)} strong />
          {(Object.entries(s.byMethod) as [keyof typeof PAYMENT_LABELS, number][]).map(([m, v]) => <Row key={m} k={`   dont ${PAYMENT_LABELS[m].toLowerCase()}`} v={eur(v)} muted />)}
          {s.commissionCents ? <Row k={`Commission ${workshopName} (${pct(partner.commissionBp)})`} v={`− ${eur(s.commissionCents)}`} /> : null}
          {s.cardFeeCents ? <Row k={`Frais de carte (${pct(partner.cardFeeBp)} des ventes par carte)`} v={`− ${eur(s.cardFeeCents)}`} /> : null}
          <Row k="Part des frais du stand" v={`− ${eur(s.feeShareCents)}`} />
          {s.advancedCents ? <Row k="Frais que vous avez avancés" v={`+ ${eur(s.advancedCents)}`} /> : null}
          {s.cashHandedCents ? <Row k="Espèces déjà remises sur place" v={`− ${eur(s.cashHandedCents)}`} /> : null}
          <Row k={owes ? `Vous devez à ${workshopName}` : 'Reste à vous verser'} v={eur(Math.abs(s.netCents))} strong />
        </View>

        {f.fees.length ? (
          <View style={{ marginTop: 16 }} wrap={false}>
            <Section brand={brand} title="Frais du stand" />
            {f.fees.filter((x) => !x.mine).map((x, i) => <Row key={i} k={`${x.label}${x.paidBy === partner.id ? ' (avancé par vous)' : ''}`} v={eur(x.amountCents)} />)}
            <Text style={{ color: MUTED, fontSize: 7, marginTop: 3 }}>{clean(SPLIT[f.feeSplit ?? 'equal'])}</Text>
          </View>
        ) : null}

        {sales.length ? (
          <View style={{ marginTop: 20 }}>
            <Section brand={brand} title={`Pièces vendues (${sales.length})`} />
            <Table brand={brand} cols={saleCols} rows={sales} rowKey={(x, i) => `${x.ticket}-${i}`} />
          </View>
        ) : null}
        {unsold.length ? (
          <View style={{ marginTop: 16 }} wrap={false}>
            <Section brand={brand} title="Invendus à vous rendre" />
            {unsold.map(({ item, left }) => <Row key={item.id} k={`${item.label}${item.ref ? ` (${item.ref})` : ''}${left > 1 ? ` × ${left}` : ''}`} v={eur(item.priceCents)} />)}
          </View>
        ) : null}
        <Notice>Ventes encaissées par {workshopName} pour votre compte pendant le salon. Remises éventuelles réparties au prorata sur toutes les pièces du ticket. Relevé de gestion entre créatrices, à rapprocher de vos propres comptes.</Notice>
      </BrandPage>
    </Document>
  );
}

const SPLIT: Record<NonNullable<Fair['feeSplit']>, string> = {
  equal: 'Frais partagés à parts égales entre les créatrices du stand.',
  prorata: 'Frais partagés au prorata des ventes de chaque créatrice.',
  fixed: 'Frais partagés selon les parts convenues.',
};
const pct = (bp?: number) => `${((bp ?? 0) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;

const Section = ({ brand, title, style }: { brand: Brand; title: string; style?: Style }) => (
  <Text style={[{ fontWeight: 600, fontSize: 10, color: brand.accent, borderBottomWidth: 1, borderBottomColor: brand.accent, paddingBottom: 3, marginBottom: 4 }, style ?? {}]}>{clean(title)}</Text>
);

const Row = ({ k, v, strong, muted }: { k: string; v: string; strong?: boolean; muted?: boolean }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
    <View style={{ flex: 1 }}><Text style={{ fontWeight: strong ? 600 : 400, color: muted ? MUTED : undefined }}>{clean(k)}</Text></View>
    <Text style={{ fontFamily: MONO, fontWeight: strong ? 500 : 400, color: muted ? MUTED : undefined }}>{clean(v)}</Text>
  </View>
);

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flex: 1, borderWidth: 0.8, borderColor: LINE, paddingVertical: 8, paddingHorizontal: 10 }}>
    <Text style={{ color: MUTED, fontSize: 7 }}>{clean(label)}</Text>
    <Text style={{ fontFamily: MONO, fontSize: 12, lineHeight: 1.25 }}>{clean(value)}</Text>
  </View>
);

export async function renderStandPdf(input: StandPdfInput): Promise<Blob> {
  registerPdfFonts();
  const brand = await forPro(await loadBrand(), 'releve-stand');
  return pdf(<StandDocument {...input} brand={brand} />).toBlob();
}
