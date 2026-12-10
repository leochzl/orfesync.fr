'use client';
/**
 * Livre de police en PDF (docs/6_REGISTRES_LEGAUX.md §2) : mise en page registre paginée, en-tête atelier,
 * déclaration d'existence, poinçon, totaux des poids fins par métal, contrôle de chaîne. Charger par `import()`.
 */
import { Document, Image, Text, View, pdf } from '@react-pdf/renderer';
import { fineWeightMg, finenessLabel, formatGrams, type Metal } from '@orfesync/metals';
import { METAL_LABELS, NATURE_LABELS, PAYMENT_LABELS, entryNumber, mergeSeries, reversedIds, totalsByMetal, verifyChain, type ChainCheck, type RegistryEntry } from '@orfesync/registry';
import type { Workshop } from '@orfesync/db-local';
import { BrandMark, BrandPage, Footer, INK, LINE, Label, MONO, MUTED, Notice, Table, blobData, clean, dateFr, dateTimeFr, eur, loadBrand, registerPdfFonts, tint, type Brand, type Col } from '@/features/pdf/kit';

const REASON_LABEL = { hash: 'une écriture a été modifiée après coup', link: 'une écriture manque ou a été insérée', sequence: 'la numérotation n’est pas continue' } as const;

export interface PolicePdfInput {
  /** Écritures à imprimer (filtrées). */
  entries: RegistryEntry[];
  /** Toutes les écritures (contrôle de chaîne et numéros des écritures annulées). */
  all: RegistryEntry[];
  workshop: Partial<Workshop>;
  /** Période / filtres appliqués, en clair. */
  scope?: string;
  /** Date des paramètres appliqués (paramsAt). */
  paramsFrom?: string;
}

export function PoliceDocument({ entries, all, workshop: w, scope, paramsFrom, brand, hallmarkImage, check }: PolicePdfInput & { brand: Brand; hallmarkImage?: string; check: ChainCheck }) {
  const rows = mergeSeries(entries);
  const reversed = reversedIds(all);
  const numberById = new Map(all.map((e) => [e.id, entryNumber(e)]));
  const totals = Object.entries(totalsByMetal(rows)) as [Metal, NonNullable<ReturnType<typeof totalsByMetal>[Metal]>][];
  const hallmark = [w.hallmark?.symbol, w.hallmark?.letters].filter(Boolean).join(' · ');
  const cols: Col<RegistryEntry>[] = [
    { key: 'n', label: 'N°', w: 48, mono: true, cell: (e) => entryNumber(e) },
    { key: 'at', label: 'Date', w: 58, mono: true, cell: (e) => dateTimeFr(e.at) },
    { key: 'dir', label: 'Sens', w: 36, cell: (e) => (e.direction === 'in' ? 'Entrée' : 'Sortie') },
    {
      key: 'what', label: 'Nature / désignation', cell: (e) => (
        <View>
          <Text style={{ fontWeight: 500 }}>{clean(NATURE_LABELS[e.nature])}</Text>
          <Text style={reversed.has(e.id) ? { textDecoration: 'line-through', color: MUTED } : {}}>{clean(e.designation)}</Text>
          {e.hallmarks ? <Text style={{ color: MUTED, fontSize: 7.5 }}>Poinçons : {clean(e.hallmarks)}</Text> : null}
          {e.reverses ? <Text style={{ color: brand.accent, fontSize: 7.5, fontWeight: 600 }}>Contre-écriture : annule {numberById.get(e.reverses) ?? 'une écriture'}</Text> : null}
          {reversed.has(e.id) ? <Text style={{ color: MUTED, fontSize: 7.5, fontWeight: 600 }}>Annulée</Text> : null}
        </View>
      ),
    },
    { key: 'metal', label: 'Métal et titre', w: 82, cell: (e) => finenessLabel(e.metal, e.fineness) },
    { key: 'w', label: 'Poids', w: 50, align: 'right', mono: true, cell: (e) => formatGrams(e.weightMg) },
    { key: 'fine', label: 'Poids fin', w: 50, align: 'right', mono: true, cell: (e) => formatGrams(fineWeightMg(e.weightMg, e.fineness)) },
    {
      key: 'cp', label: 'Contrepartie', w: 150, cell: (e) => (
        <View>
          <Text>{clean(e.counterparty.name)}</Text>
          {e.counterparty.address ? <Text style={{ color: MUTED, fontSize: 7.5 }}>{clean(e.counterparty.address)}</Text> : null}
          {e.counterparty.idDocument ? <Text style={{ color: MUTED, fontSize: 7.5 }}>Pièce n° <Text style={{ fontFamily: MONO }}>{clean(e.counterparty.idDocument.number)}</Text>{e.counterparty.idDocument.issuedBy ? `, ${clean(e.counterparty.idDocument.issuedBy)}` : ''}</Text> : null}
        </View>
      ),
    },
    {
      key: 'price', label: 'Prix', w: 62, align: 'right', cell: (e) => (
        <View>
          <Text style={{ fontFamily: MONO, textAlign: 'right' }}>{e.priceCents !== undefined ? eur(e.priceCents) : ''}</Text>
          {e.payment ? <Text style={{ color: MUTED, fontSize: 7.5, textAlign: 'right' }}>{PAYMENT_LABELS[e.payment]}</Text> : null}
        </View>
      ),
    },
    { key: 'doc', label: 'Document', w: 66, mono: true, cell: (e) => e.docRef ?? '' },
  ];
  const ident = [
    w.siret ? `SIRET ${w.siret}` : '',
    w.declarationExistence?.number ? `Déclaration d’existence n° ${w.declarationExistence.number}${w.declarationExistence.date ? ` du ${dateFr(w.declarationExistence.date)}` : ''}` : 'Déclaration d’existence : n° à renseigner dans les réglages',
    w.assayOffice ? `Bureau de garantie : ${w.assayOffice}` : '',
    hallmark ? `Poinçon de maître : ${hallmark}` : '',
  ].filter(Boolean);
  return (
    <Document title={clean(`Livre de police — ${brand.name}`)} author={clean(brand.name)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} orientation="landscape" style={{ fontSize: 8 }} footer={<Footer brand={brand} reference="Livre de police" />}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            <BrandMark brand={brand} height={34} />
            {hallmarkImage ? <Image src={hallmarkImage} style={{ height: 34, width: 34, objectFit: 'contain' }} /> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase', color: brand.accent, fontWeight: 600 }}>Livre de police</Text>
            <Text style={{ color: MUTED, marginTop: 2 }}>Registre des objets en métaux précieux</Text>
            <Text style={{ color: MUTED }}>Édité le {dateTimeFr(new Date().toISOString())}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 16 }}>
          <View style={{ flex: 1 }}>
            {brand.logo ? <Text style={{ fontWeight: 600 }}>{clean(brand.name)}</Text> : null}
            {brand.legalName ? <Text>{clean(brand.legalName)}</Text> : null}
            {brand.address.length ? <Text style={{ color: MUTED }}>{clean(brand.address.join(', '))}</Text> : null}
            {ident.map((l) => <Text key={l} style={{ color: MUTED }}>{clean(l)}</Text>)}
          </View>
          <ChainBadge check={check} count={all.length} brand={brand} />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingVertical: 6, borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: LINE }}>
          <Text>{clean(scope || 'Toutes les écritures')} · <Text style={{ fontWeight: 600 }}>{rows.length} écriture{rows.length > 1 ? 's' : ''}</Text>{rows.length ? ` · du ${dateFr(rows[0]!.at.slice(0, 10))} au ${dateFr(rows[rows.length - 1]!.at.slice(0, 10))}` : ''}</Text>
        </View>

        {totals.length ? (
          <View wrap={false} style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {totals.map(([m, t]) => (
              <View key={m} style={{ flex: 1, backgroundColor: tint(brand.accent, 0.06), borderLeftWidth: 3, borderLeftColor: brand.accent, padding: 8 }}>
                <Label color={brand.accent}>{METAL_LABELS[m]} — poids fin</Label>
                <Row k="Entrées" v={`${formatGrams(t.in.fineWeightMg)}`} sub={`${formatGrams(t.in.weightMg)} brut`} />
                <Row k="Sorties" v={`${formatGrams(t.out.fineWeightMg)}`} sub={`${formatGrams(t.out.weightMg)} brut`} />
                <Row k="Solde" v={`${formatGrams(t.net.fineWeightMg)}`} sub={`${formatGrams(t.net.weightMg)} brut`} strong />
              </View>
            ))}
          </View>
        ) : null}

        <Table brand={brand} cols={cols} rows={rows} rowKey={(e) => e.id} rowStyle={(e) => (e.reverses ? { backgroundColor: tint(brand.accent, 0.05) } : undefined)} style={{ marginTop: 14 }} />

        <Notice>
          Écritures chaînées (empreinte de chaque écriture liée à la précédente) : une erreur se corrige par une contre-écriture, jamais par modification.
          Règles appliquées : paramètres provisoires{paramsFrom ? ` du ${dateFr(paramsFrom)}` : ''}. Format à faire valider par le bureau de garantie ; ce document n’est pas un avis juridique.
        </Notice>
      </BrandPage>
    </Document>
  );
}

function Row({ k, v, sub, strong }: { k: string; v: string; sub?: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1 }}>
      <Text style={{ color: MUTED }}>{k}</Text>
      <Text style={{ fontFamily: MONO, fontWeight: strong ? 500 : 400, color: INK }}>{clean(v)}{sub ? <Text style={{ color: MUTED, fontSize: 7 }}>{`  ${clean(sub)}`}</Text> : null}</Text>
    </View>
  );
}

function ChainBadge({ check, count, brand }: { check: ChainCheck; count: number; brand: Brand }) {
  if (!count) return null;
  if (check.ok) {
    return (
      <View style={{ borderWidth: 0.8, borderColor: '#2f7a4f', backgroundColor: '#eef6f1', paddingVertical: 5, paddingHorizontal: 8, maxWidth: 260, alignSelf: 'flex-start' }}>
        <Text style={{ color: '#2f7a4f', fontWeight: 600 }}>Chaîne vérifiée · {count} écriture{count > 1 ? 's' : ''}</Text>
        <Text style={{ color: MUTED, fontSize: 7 }}>Aucune écriture modifiée, supprimée ou insérée après coup.</Text>
      </View>
    );
  }
  return (
    <View style={{ borderWidth: 0.8, borderColor: brand.accent, backgroundColor: tint(brand.accent, 0.08), paddingVertical: 5, paddingHorizontal: 8, maxWidth: 300, alignSelf: 'flex-start' }}>
      <Text style={{ color: brand.accent, fontWeight: 600 }}>Chaîne rompue à l’écriture {check.series}-{check.seq}</Text>
      <Text style={{ fontSize: 7.5 }}>{REASON_LABEL[check.reason]}.</Text>
    </View>
  );
}

export async function renderPolicePdf(input: PolicePdfInput): Promise<Blob> {
  registerPdfFonts();
  const brand = await loadBrand(input.workshop);
  const hallmarkImage = await blobData(input.workshop.hallmark?.imageBlobId);
  return pdf(<PoliceDocument {...input} brand={brand} hallmarkImage={hallmarkImage} check={verifyChain(input.all)} />).toBlob();
}
