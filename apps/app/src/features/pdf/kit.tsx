'use client';
/**
 * Gabarit commun des PDF de l'atelier (docs/9_PROPAGATION.md §3) : polices Geist, filet d'accent, angles droits,
 * en-tête à la marque de l'atelier (logo ou monogramme), pied de page (coordonnées, pagination, « Édité avec OrfèSync »).
 * Ce module importe @react-pdf/renderer : ne le charger que par `import()` (hors paquet initial).
 */
import type { ComponentProps, ReactNode } from 'react';
import { Font, Image, Page, Polygon, Circle, Svg, Text, View } from '@react-pdf/renderer';
import { formatEuros } from '@orfesync/finance';
import type { Workshop } from '@orfesync/db-local';

/** Style react-pdf (un seul objet). */
export type Style = Exclude<NonNullable<ComponentProps<typeof View>['style']>, readonly unknown[]>;

// ------------------------------------------------------------------ charte
export const INK = '#221a1a';
export const MUTED = '#6b5f5c';
export const LINE = '#ece4e0';
export const DEFAULT_ACCENT = '#8a2a35';
export const SANS = 'Geist';
export const MONO = 'GeistMono';

export const isHexColor = (v?: string): v is string => !!v && /^#[0-9a-f]{6}$/i.test(v);

/** Mélange une couleur #rrggbb avec du blanc (k = part de la couleur, 0…1). */
export function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(255 - (255 - c) * k).toString(16).padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}

// ------------------------------------------------------------------ polices
let fontsReady = false;
/**
 * Enregistre Geist / Geist Mono. Dans le navigateur, servies par `/fonts/pdf` ; ailleurs (tests Node),
 * passer le chemin du dossier (`public/fonts/pdf`).
 */
export function registerPdfFonts(base?: string) {
  if (fontsReady) return;
  const root = base ?? (typeof window !== 'undefined' ? `${window.location.origin}/fonts/pdf` : undefined);
  if (!root) return;
  Font.register({
    family: SANS,
    fonts: [
      { src: `${root}/Geist-Regular.ttf` },
      { src: `${root}/Geist-Italic.ttf`, fontStyle: 'italic' },
      { src: `${root}/Geist-Medium.ttf`, fontWeight: 500 },
      { src: `${root}/Geist-SemiBold.ttf`, fontWeight: 600 },
      { src: `${root}/Geist-SemiBold.ttf`, fontWeight: 700 },
      { src: `${root}/Geist-SemiBoldItalic.ttf`, fontWeight: 600, fontStyle: 'italic' },
    ],
  });
  Font.register({ family: MONO, fonts: [{ src: `${root}/GeistMono-Regular.ttf` }, { src: `${root}/GeistMono-Medium.ttf`, fontWeight: 500 }] });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

// ------------------------------------------------------------------ texte
/** Geist n'a ni espace fine insécable (U+202F) ni espace fine (U+2009) : on les remplace par l'insécable classique. */
export const clean = (s?: string | null) => (s ?? '').replace(/[   ]/g, ' ').replace(/✓/g, '');
export const eur = (c: number) => clean(formatEuros(c));
export const dateFr = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export const dateTimeFr = (iso?: string) => {
  if (!iso) return '';
  if (iso.length <= 10) return dateFr(iso);
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const addressLines = (a?: { line1?: string; line2?: string; postalCode?: string; city?: string }) =>
  [a?.line1, a?.line2, [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter((x): x is string => !!x && !!x.trim());

// ------------------------------------------------------------------ marque de l'atelier
export interface Brand {
  name: string;
  /** Raison sociale quand elle diffère du nom commercial. */
  legalName?: string;
  address: string[];
  siret?: string;
  tvaIntra?: string;
  email?: string;
  phone?: string;
  accent: string;
  /** Logo (data URL PNG/JPEG). */
  logo?: string;
  poweredBy: boolean;
  initials: string;
  /** Pied de page libre (réglage « Pied de facture »). */
  footer?: string;
}

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'l', 'd', '&']);
export function initialsOf(name: string): string {
  const words = name.replace(/['’]/g, ' ').split(/[\s-]+/).filter((w) => w && !STOP.has(w.toLowerCase()));
  const letters = words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return letters || 'A';
}

export function brandOf(w: Partial<Workshop> | undefined, logo?: string): Brand {
  const name = w?.nomCommercial || w?.raisonSociale || 'Mon atelier';
  const accent = isHexColor(w?.branding?.accent) ? w!.branding!.accent! : DEFAULT_ACCENT;
  return {
    name,
    ...(w?.nomCommercial && w.raisonSociale && w.nomCommercial !== w.raisonSociale ? { legalName: w.raisonSociale } : {}),
    address: addressLines(w?.address),
    ...(w?.siret ? { siret: w.siret } : {}),
    ...(w?.tvaIntra && w.vatRegime === 'assujetti' ? { tvaIntra: w.tvaIntra } : {}),
    ...(w?.email ? { email: w.email } : {}),
    ...(w?.phone ? { phone: w.phone } : {}),
    accent,
    ...(logo ? { logo } : {}),
    poweredBy: w?.branding?.poweredBy !== false,
    initials: initialsOf(name),
    ...(w?.invoicing?.footer ? { footer: w.invoicing.footer } : {}),
  };
}

/** Lit une image de la base locale (data URL). Sans base ouverte (tests), renvoie undefined. */
export async function blobData(id?: string): Promise<string | undefined> {
  if (!id) return undefined;
  try {
    const { db } = await import('@/lib/data');
    const data = db().get('blobs', id)?.data;
    return data && /^data:image\/(png|jpe?g);/i.test(data) ? data : undefined;
  } catch {
    return undefined;
  }
}

/** Atelier courant de la base locale (repli : rien). */
export async function currentWorkshop(): Promise<Workshop | undefined> {
  try {
    const { db, workshopOf } = await import('@/lib/data');
    return workshopOf(db());
  } catch {
    return undefined;
  }
}

/** Marque complète (logo lu dans la base locale). */
export async function loadBrand(w?: Partial<Workshop>): Promise<Brand> {
  const ws = w ?? (await currentWorkshop());
  return brandOf(ws, await blobData(ws?.branding?.logoBlobId));
}

/** Coordonnées sur une ligne (pied de page). */
export const contactLine = (b: Brand) =>
  clean(b.footer || [b.legalName ?? b.name, b.address.join(', '), b.siret ? `SIRET ${b.siret}` : '', b.tvaIntra ? `TVA ${b.tvaIntra}` : '', b.email, b.phone].filter(Boolean).join(' · '));

// ------------------------------------------------------------------ éléments
export const PAGE_PAD = 40;

/** Petit logo OrfèSync : cercle + losange (vectoriel). */
export function OrfeMark({ size = 7, color = MUTED }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx="10" cy="10" r="8.2" stroke={color} strokeWidth={2.2} fill="none" />
      <Polygon points="10,6.6 13.4,10 10,13.4 6.6,10" fill={color} />
    </Svg>
  );
}

/** « Édité avec OrfèSync · orfesync.fr » (si l'atelier le laisse activé). */
export function PoweredBy({ brand, style }: { brand: Brand; style?: Style }) {
  if (!brand.poweredBy) return null;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3 }, style ?? {}]}>
      <OrfeMark size={6} color="#a39894" />
      <Text style={{ fontSize: 6.5, color: '#a39894', fontFamily: SANS }}>Édité avec OrfèSync · orfesync.fr</Text>
    </View>
  );
}

/** Logo de l'atelier, ou monogramme (initiales blanches sur carré d'accent) + nom. */
export function BrandMark({ brand, height = 38, showName = true }: { brand: Brand; height?: number; showName?: boolean }) {
  if (brand.logo) return <Image src={brand.logo} style={{ height, maxWidth: height * 4, objectFit: 'contain', objectPosition: 'left' }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: height, height, backgroundColor: brand.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#ffffff', fontFamily: SANS, fontWeight: 600, fontSize: height * 0.4, letterSpacing: 0.5, lineHeight: 1 }}>{brand.initials}</Text>
      </View>
      {showName ? <Text style={{ fontSize: Math.max(11, height * 0.34), fontWeight: 600, color: INK, maxWidth: 220, lineHeight: 1.2 }}>{clean(brand.name)}</Text> : null}
    </View>
  );
}

/** Bloc identité de l'atelier sous la marque. */
export function BrandIdentity({ brand, extra = [] }: { brand: Brand; extra?: (string | undefined | false)[] }) {
  const lines = [brand.logo ? brand.name : '', brand.legalName, ...brand.address, brand.siret ? `SIRET ${brand.siret}` : '', brand.tvaIntra ? `TVA ${brand.tvaIntra}` : '', brand.email, brand.phone, ...extra].filter(Boolean) as string[];
  return (
    <View style={{ marginTop: 8, maxWidth: 250 }}>
      {lines.map((l, i) => <Text key={i} style={{ color: i === 0 && brand.logo ? INK : MUTED, fontWeight: i === 0 && brand.logo ? 600 : 400 }}>{clean(l)}</Text>)}
    </View>
  );
}

/** Titre du document (colonne de droite de l'en-tête). */
export function DocTitle({ brand, title, number, meta = [], badge }: { brand: Brand; title: string; number?: string; meta?: [string, string | undefined][]; badge?: string }) {
  return (
    <View style={{ alignItems: 'flex-end', maxWidth: 250 }}>
      <Text style={{ fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase', color: brand.accent, fontWeight: 600 }}>{clean(title)}</Text>
      {number ? <Text style={{ fontFamily: MONO, fontSize: 15, marginTop: 3, color: INK, lineHeight: 1.25 }}>{clean(number)}</Text> : null}
      {badge ? <Text style={{ marginTop: 4, paddingVertical: 2, paddingHorizontal: 5, borderWidth: 0.8, borderColor: brand.accent, color: brand.accent, fontSize: 8, fontWeight: 600 }}>{clean(badge)}</Text> : null}
      <View style={{ marginTop: 6 }}>
        {meta.filter(([, v]) => v).map(([k, v]) => (
          <Text key={k} style={{ textAlign: 'right', color: MUTED }}>{clean(k)} <Text style={{ color: INK }}>{clean(v)}</Text></Text>
        ))}
      </View>
    </View>
  );
}

/** En-tête standard : marque + identité à gauche, titre à droite. */
export function Letterhead({ brand, identityExtra, compact, children }: { brand: Brand; identityExtra?: (string | undefined | false)[]; /** Sans le bloc coordonnées (déjà repris plus bas). */ compact?: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <View>
        <BrandMark brand={brand} />
        {compact ? null : <BrandIdentity brand={brand} extra={identityExtra} />}
      </View>
      {children}
    </View>
  );
}

/** Pied de page fixe : coordonnées, pagination, mention OrfèSync. */
export function Footer({ brand, left, reference }: { brand: Brand; left?: string; reference?: string }) {
  return (
    <View fixed style={{ position: 'absolute', left: PAGE_PAD, right: PAGE_PAD, bottom: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.5, borderTopColor: LINE, paddingTop: 6, fontSize: 7, color: MUTED, gap: 12 }}>
        <View style={{ flex: 1 }}><Text>{clean(left ?? contactLine(brand))}</Text></View>
        <Text style={{ fontFamily: MONO }} render={({ pageNumber, totalPages }) => `${reference ? `${clean(reference)} · ` : ''}${pageNumber}/${totalPages}`} />
      </View>
      <PoweredBy brand={brand} style={{ marginTop: 4 }} />
    </View>
  );
}

/** Page à la marque : filet d'accent en tête, marges, pied de page (`footer` est posé sur la page : y mettre les blocs en position absolue). */
export function BrandPage({ brand, size = 'A4', orientation, footer, children, style }: { brand: Brand; size?: 'A4' | 'A5' | 'A6'; orientation?: 'portrait' | 'landscape'; footer?: ReactNode; children: ReactNode; style?: Style }) {
  const fontSize = typeof style?.fontSize === 'number' ? style.fontSize : 9;
  return (
    <Page size={size} orientation={orientation} style={[{ paddingTop: PAGE_PAD, paddingBottom: 70, paddingHorizontal: PAGE_PAD, fontFamily: SANS, fontSize: 9, color: INK }, style ?? {}]}>
      <View fixed style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: brand.accent }} />
      {/* Interlignage sur le contenu seulement : un `lineHeight` hérité au niveau de la page fait disparaître les textes dynamiques (pagination) de react-pdf 4.9. */}
      <View style={{ fontSize, lineHeight: 1.4 }}>{children}</View>
      {footer === undefined ? <Footer brand={brand} /> : footer}
    </Page>
  );
}

/** Étiquette de section (petites capitales espacées). */
export function Label({ children, color = MUTED, style }: { children: ReactNode; color?: string; style?: Style }) {
  return <Text style={[{ fontSize: 7.5, letterSpacing: 0.9, textTransform: 'uppercase', color, marginBottom: 3, fontWeight: 500 }, style ?? {}]}>{children}</Text>;
}

/** Cadre (angles droits). */
export function Box({ children, style }: { children: ReactNode; style?: Style }) {
  return <View style={[{ borderWidth: 0.8, borderColor: LINE, padding: 10 }, style ?? {}]}>{children}</View>;
}

/** Chiffre mis en valeur (total, montant dû) : fond teinté, filet d'accent à gauche. */
export function KeyFigure({ brand, label, value, sub, style }: { brand: Brand; label: string; value: string; sub?: string; style?: Style }) {
  return (
    <View wrap={false} style={[{ backgroundColor: tint(brand.accent, 0.07), borderLeftWidth: 3, borderLeftColor: brand.accent, paddingVertical: 8, paddingHorizontal: 12 }, style ?? {}]}>
      <Label color={brand.accent}>{clean(label)}</Label>
      <Text style={{ fontFamily: MONO, fontSize: 15, fontWeight: 500, color: INK, lineHeight: 1.25 }}>{clean(value)}</Text>
      {sub ? <Text style={{ color: MUTED, fontSize: 8, marginTop: 2 }}>{clean(sub)}</Text> : null}
    </View>
  );
}

/** Mention « à faire valider » / avertissement discret. */
export function Notice({ children, style }: { children: ReactNode; style?: Style }) {
  return <Text style={[{ marginTop: 14, fontSize: 7.5, color: MUTED, fontStyle: 'italic' }, style ?? {}]}>{children}</Text>;
}

// ------------------------------------------------------------------ tableaux
export interface Col<R> {
  key: string;
  label: string;
  /** Largeur fixe (pt) ; sans largeur, la colonne prend la place restante. */
  w?: number;
  align?: 'left' | 'right';
  mono?: boolean;
  cell: (r: R) => ReactNode;
}

export function Table<R>({ brand, cols, rows, rowKey, rowStyle, style }: { brand: Brand; cols: Col<R>[]; rows: R[]; rowKey: (r: R, i: number) => string; rowStyle?: (r: R) => Style | undefined; style?: Style }) {
  const width = (c: Col<R>): Style => (c.w ? { width: c.w } : { flex: 1 });
  return (
    <View style={style}>
      <View fixed style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: brand.accent, paddingBottom: 4, marginBottom: 1 }}>
        {cols.map((c) => (
          <Text key={c.key} style={[width(c), { fontSize: 7.5, letterSpacing: 0.6, textTransform: 'uppercase', color: MUTED, fontWeight: 500, paddingHorizontal: 3, textAlign: c.align ?? 'left' }]}>{c.label}</Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={rowKey(r, i)} wrap={false} style={[{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE, paddingVertical: 5 }, rowStyle?.(r) ?? {}]}>
          {cols.map((c) => {
            const v = c.cell(r);
            return (
              <View key={c.key} style={[width(c), { paddingHorizontal: 3 }]}>
                {typeof v === 'string' || typeof v === 'number' ? <Text style={[{ textAlign: c.align ?? 'left' }, c.mono ? { fontFamily: MONO } : {}]}>{clean(String(v))}</Text> : v}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** QR code (data URL PNG) ; `qrcode` chargé à la demande. */
export async function qrDataUrl(text: string, color = INK): Promise<string> {
  const QR = await import('qrcode');
  return QR.toDataURL(text, { margin: 0, width: 260, color: { dark: color, light: '#ffffff' } });
}
