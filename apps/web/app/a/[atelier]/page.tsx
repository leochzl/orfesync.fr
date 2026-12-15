import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { createDb, getOrCreateReferralCode, referralUrl, schema } from '@orfesync/db-server';
import { SLUG_RE, type ShowcasePayload } from '@orfesync/db-server/showcase';
import { LogoMark } from '@/components/logo';
import { ShowcaseRequest } from '@/components/showcase-request';
import { JsonLd, SITE_URL } from '@/seo';
import { ScrollLink } from '@/components/scroll-link';

/**
 * Vitrine publique d'un atelier (/a/{slug}) : contenu publié depuis l'app (`publication.kind = 'showcase'`).
 * Toujours dynamique : publiée et retirée à tout moment (OpenNext sans ISR). Base absente ou injoignable → 404.
 */
export const dynamic = 'force-dynamic';

/** Code de parrainage du propriétaire de la vitrine, lu côté serveur au rendu (jamais dans le payload publié). */
const ownerCode = cache(async (slug: string): Promise<string | null> => {
  if (!SLUG_RE.test(slug) || !process.env.DATABASE_URL) return null;
  try {
    const db = createDb(process.env.DATABASE_URL);
    try {
      const p = schema.publication;
      const [row] = await db.select({ userId: p.userId, payload: p.payload }).from(p)
        .where(and(eq(p.kind, 'showcase'), eq(p.slug, slug), isNull(p.revokedAt))).limit(1);
      if (!row) return null;
      return (await getOrCreateReferralCode(db, row.userId, (row.payload as ShowcasePayload | null)?.name)).code;
    } finally {
      await db.$client.end().catch(() => {});
    }
  } catch {
    return null;
  }
});

const load = cache(async (slug: string): Promise<ShowcasePayload | null> => {
  if (!SLUG_RE.test(slug) || !process.env.DATABASE_URL) return null;
  try {
    const db = createDb(process.env.DATABASE_URL);
    try {
      const p = schema.publication;
      const [row] = await db.select({ payload: p.payload }).from(p)
        .where(and(eq(p.kind, 'showcase'), eq(p.slug, slug), isNull(p.revokedAt), or(isNull(p.expiresAt), gt(p.expiresAt, new Date()))))
        .limit(1);
      return (row?.payload as ShowcasePayload | undefined) ?? null;
    } finally {
      await db.$client.end().catch(() => {});
    }
  } catch {
    return null;
  }
});

type Params = { params: Promise<{ atelier: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { atelier } = await params;
  const s = await load(atelier);
  if (!s) return { title: 'Vitrine introuvable', robots: { index: false, follow: false } };
  const description = s.tagline ?? s.about?.slice(0, 160) ?? `Les créations de ${s.name}${s.city ? `, ${s.city}` : ''}.`;
  return {
    title: { absolute: s.city ? `${s.name} · ${s.city}` : s.name },
    description,
    alternates: { canonical: `/a/${atelier}` },
    openGraph: { type: 'website', locale: 'fr_FR', title: s.name, description, url: `/a/${atelier}` },
  };
}

const euros = (c: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const safeUrl = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);

export default async function Showcase({ params }: Params) {
  const { atelier } = await params;
  const s = await load(atelier);
  if (!s) notFound();
  const shops = s.outlets.filter((o) => o.kind === 'shop');
  const fairs = s.outlets.filter((o) => o.kind === 'fair');
  const insta = s.links?.instagram?.replace(/^@/, '');
  const site = safeUrl(s.links?.website);
  const collections = s.collections.filter((c) => c.models.length > 0);
  const poweredUrl = referralUrl(SITE_URL, await ownerCode(atelier), 'vitrine');

  return (
    <div className="min-h-screen bg-bg">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Store', name: s.name, url: `${SITE_URL}/a/${atelier}`, ...(s.city ? { address: { '@type': 'PostalAddress', addressLocality: s.city, addressCountry: 'FR' } } : {}), ...(s.about ? { description: s.about } : {}) }} />
      <header className="wrap pt-16 pb-12 text-center sm:pt-24">
        {s.city && <p className="font-mono text-[12px] tracking-wider text-muted uppercase">{s.city}</p>}
        <h1 className="display mt-4 text-[48px] sm:text-[80px]">{s.name}</h1>
        {s.tagline && <p className="mx-auto mt-5 max-w-2xl text-[19px] text-garnet-600">{s.tagline}</p>}
        {s.about && <p className="mx-auto mt-6 max-w-2xl text-[16.5px] leading-relaxed whitespace-pre-line text-ink/70">{s.about}</p>}
        <nav className="mt-8 flex flex-wrap justify-center gap-3 font-mono text-[13px]">
          {insta && <a href={`https://www.instagram.com/${encodeURIComponent(insta)}/`} target="_blank" rel="noopener" className="border border-ink/15 bg-white px-4 py-2 hover:border-garnet-600 hover:text-garnet-600">Instagram</a>}
          {site && <a href={site} target="_blank" rel="noopener" className="border border-ink/15 bg-white px-4 py-2 hover:border-garnet-600 hover:text-garnet-600">Boutique en ligne</a>}
          {s.customRequests && <ScrollLink to="sur-mesure" className="border border-garnet-800/40 bg-garnet-600 px-4 py-2 text-white hover:bg-garnet-800">Demande de sur-mesure</ScrollLink>}
        </nav>
      </header>

      {collections.map((c) => (
        <section key={c.name} className="wrap pb-16">
          <h2 className="mb-6 border-b border-line pb-3 text-[24px] font-medium tracking-tight">{c.name}</h2>
          <ul className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {c.models.map((m) => (
              <li key={m.id} className="flex flex-col bg-white">
                <div className="aspect-square overflow-hidden bg-garnet-50">
                  {m.photo
                    ? <img src={m.photo} alt={m.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    : <div className="grid h-full place-items-center"><LogoMark className="size-12 opacity-25" /></div>}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-[17px] font-medium tracking-tight">{m.name}</p>
                  {m.materials && <p className="mt-1 text-[13.5px] text-muted">{m.materials}</p>}
                  {m.description && <p className="mt-2 text-[14px] leading-relaxed text-ink/70">{m.description}</p>}
                  {s.showPrices && m.priceFromCents != null && <p className="mt-auto pt-4 font-mono text-[13px] text-garnet-600">à partir de {euros(m.priceFromCents)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {(shops.length > 0 || fairs.length > 0) && (
        <section className="wrap pb-16">
          <h2 className="mb-6 border-b border-line pb-3 text-[24px] font-medium tracking-tight">Où trouver mes créations</h2>
          <div className="grid gap-10 md:grid-cols-2">
            {shops.length > 0 && (
              <div>
                <p className="font-mono text-[12px] tracking-wider text-muted uppercase">En boutique</p>
                <ul className="mt-3 border-t border-dashed border-garnet-400/60">{shops.map((o) => <li key={`${o.name}-${o.city}`} className="border-b border-dashed border-garnet-400/60 py-3 text-[15.5px]">{o.name}{o.city && <span className="text-muted"> · {o.city}</span>}</li>)}</ul>
              </div>
            )}
            {fairs.length > 0 && (
              <div>
                <p className="font-mono text-[12px] tracking-wider text-muted uppercase">Salons et marchés</p>
                <ul className="mt-3 border-t border-dashed border-garnet-400/60">
                  {fairs.map((o) => (
                    <li key={`${o.name}-${o.from}`} className="border-b border-dashed border-garnet-400/60 py-3 text-[15.5px]">
                      {o.name}{o.city && <span className="text-muted"> · {o.city}</span>}
                      {o.from && <span className="block font-mono text-[12.5px] text-muted">{o.to && o.to !== o.from ? `du ${day(o.from)} au ${day(o.to)}` : day(o.from)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {s.customRequests && (
        <section id="sur-mesure" className="wrap scroll-mt-8 pb-20">
          <div className="sheet grain mx-auto max-w-2xl p-8 sm:p-10">
            <h2 className="text-[26px] font-medium tracking-tight">Demande de sur-mesure</h2>
            <p className="mt-2 text-[15px] text-ink/70">Une pièce à créer, une bague à transformer ? Décrivez votre projet : {s.name} vous répondra par e-mail.</p>
            <div className="mt-6"><ShowcaseRequest slug={atelier} /></div>
          </div>
        </section>
      )}

      <footer className="border-t border-line py-8 text-center">
        <a href={poweredUrl} className="inline-flex items-center gap-2 font-mono text-[12px] text-muted hover:text-garnet-600"><LogoMark className="size-5" />Vitrine créée avec OrfèSync</a>
      </footer>
    </div>
  );
}
