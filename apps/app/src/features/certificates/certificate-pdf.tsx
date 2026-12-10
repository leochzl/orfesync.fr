'use client';
/** PDF A6 (format carte) du certificat d'authenticité, gabarit commun. Charger par `import()`. */
import { Document, Image, Text, View, pdf } from '@react-pdf/renderer';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import type { Certificate } from '@orfesync/db-local';
import { BrandMark, BrandPage, INK, LINE, Label, MONO, MUTED, PoweredBy, clean, dateFr, loadBrand, qrDataUrl, registerPdfFonts, type Brand } from '@/features/pdf/kit';

export function CertificateDocument({ c, photo, qr, brand }: { c: Certificate; photo?: string; qr?: string; brand: Brand }) {
  const k = c.content;
  const rows: [string, string][] = [
    ['Désignation', k.label],
    ['Référence', k.ref],
    ...(k.metal ? ([['Métal', finenessLabel(k.metal, k.fineness)]] as [string, string][]) : []),
    ...(k.weightMg ? ([['Poids', formatGrams(k.weightMg)]] as [string, string][]) : []),
    ...(k.hallmarks ? ([['Poinçons', k.hallmarks]] as [string, string][]) : []),
    ...(k.recycled ? ([['Origine', 'Métal recyclé (refonte de bijoux anciens)']] as [string, string][]) : []),
    ['Date', dateFr(c.issuedAt)],
  ];
  const maker = k.maker || brand.name;
  return (
    <Document title={clean(`Certificat ${c.number}`)} author={clean(maker)} language="fr" creator="OrfèSync" producer="OrfèSync">
      <BrandPage brand={brand} size="A6" footer={<CertificateFooter brand={brand} qr={qr} />} style={{ paddingTop: 22, paddingBottom: 22, paddingHorizontal: 22, fontSize: 8.5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <BrandMark brand={{ ...brand, name: maker }} height={22} />
          <Text style={{ fontFamily: MONO, fontSize: 7.5, color: MUTED }}>N° {clean(c.number)}</Text>
        </View>
        <Text style={{ fontSize: 7, letterSpacing: 1.2, textTransform: 'uppercase', color: brand.accent, fontWeight: 600, marginTop: 12 }}>Certificat</Text>
        <Text style={{ fontSize: 15, fontWeight: 500, color: INK, letterSpacing: -0.3, lineHeight: 1.25 }}>d’authenticité</Text>
        {photo ? <Image src={photo} style={{ width: '100%', height: 112, objectFit: 'cover', marginTop: 8 }} /> : null}
        <View style={{ marginTop: 8 }}>
          {rows.map(([a, b]) => (
            <View key={a} style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 3 }}>
              <Text style={{ width: 70, color: MUTED }}>{clean(a)}</Text>
              <View style={{ flex: 1 }}><Text>{clean(b)}</Text></View>
            </View>
          ))}
        </View>
      </BrandPage>
    </Document>
  );
}

function CertificateFooter({ brand, qr }: { brand: Brand; qr?: string }) {
  return (
    <View fixed style={{ position: 'absolute', left: 22, right: 22, bottom: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ width: 140, borderTopWidth: 0.5, borderTopColor: MUTED, paddingTop: 3 }}>
          <Text style={{ color: MUTED, fontSize: 7 }}>Signature de l’artisan</Text>
        </View>
        {qr ? (
          <View style={{ alignItems: 'center' }}>
            <Image src={qr} style={{ width: 46, height: 46 }} />
            <Label style={{ fontSize: 5.5, marginTop: 2, marginBottom: 0 }}>Vitrine</Label>
          </View>
        ) : null}
      </View>
      <PoweredBy brand={brand} style={{ marginTop: 5 }} />
    </View>
  );
}

export async function renderCertificatePdf(c: Certificate, photo?: string): Promise<Blob> {
  registerPdfFonts();
  const brand = await loadBrand();
  const qr = c.content.showcaseUrl ? await qrDataUrl(c.content.showcaseUrl).catch(() => undefined) : undefined;
  return pdf(<CertificateDocument c={c} photo={photo} qr={qr} brand={brand} />).toBlob();
}
