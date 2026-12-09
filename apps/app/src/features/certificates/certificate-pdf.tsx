'use client';
/** PDF A6 du certificat d'authenticité. Charger par `import()`. */
import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import type { Certificate } from '@orfesync/db-local';
import { pdfText } from '@/features/invoices/invoice-pdf';

const GRENAT = '#8a2a35';
const MUTED = '#6b6466';
const s = StyleSheet.create({
  page: { padding: 22, fontSize: 8.5, fontFamily: 'Helvetica', color: '#1d1a1b', lineHeight: 1.35 },
  maker: { fontSize: 9, color: GRENAT, fontFamily: 'Helvetica-Bold', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 15, fontFamily: 'Times-Roman', marginTop: 6 },
  number: { color: MUTED, marginTop: 1 },
  photo: { width: '100%', height: 120, objectFit: 'cover', marginTop: 10 },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e4dfdc', paddingVertical: 3.5 },
  k: { width: 78, color: MUTED },
  v: { flex: 1 },
  bottom: { position: 'absolute', left: 22, right: 22, bottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  sign: { width: 150, borderTopWidth: 0.5, borderTopColor: MUTED, paddingTop: 3, color: MUTED, fontSize: 7.5 },
  qr: { width: 52, height: 52 },
});

const date = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function CertificateDocument({ c, photo, qr }: { c: Certificate; photo?: string; qr?: string }) {
  const k = c.content;
  const rows: [string, string][] = [
    ['Désignation', k.label],
    ['Référence', k.ref],
    ...(k.metal ? ([['Métal', finenessLabel(k.metal, k.fineness)]] as [string, string][]) : []),
    ...(k.weightMg ? ([['Poids', formatGrams(k.weightMg)]] as [string, string][]) : []),
    ...(k.hallmarks ? ([['Poinçons', k.hallmarks]] as [string, string][]) : []),
    ...(k.recycled ? ([['Origine', 'Métal recyclé (refonte de bijoux anciens)']] as [string, string][]) : []),
    ['Date', date(c.issuedAt)],
  ];
  return (
    <Document title={pdfText(`Certificat ${c.number}`)} language="fr">
      <Page size="A6" style={s.page}>
        <Text style={s.maker}>{pdfText(k.maker ?? '')}</Text>
        <Text style={s.title}>Certificat d&apos;authenticité</Text>
        <Text style={s.number}>N° {c.number}</Text>
        {photo ? <Image src={photo} style={s.photo} /> : null}
        <View style={{ marginTop: 10 }}>
          {rows.map(([a, b]) => (
            <View key={a} style={s.row}>
              <Text style={s.k}>{pdfText(a)}</Text>
              <Text style={s.v}>{pdfText(b)}</Text>
            </View>
          ))}
        </View>
        <View style={s.bottom}>
          <Text style={s.sign}>Signature de l&apos;artisan</Text>
          {qr ? <Image src={qr} style={s.qr} /> : null}
        </View>
      </Page>
    </Document>
  );
}

export async function renderCertificatePdf(c: Certificate, photo?: string): Promise<Blob> {
  let qr: string | undefined;
  if (c.content.showcaseUrl) {
    const QR = await import('qrcode');
    qr = await QR.toDataURL(c.content.showcaseUrl, { margin: 0, width: 240 });
  }
  return pdf(<CertificateDocument c={c} photo={photo} qr={qr} />).toBlob();
}
