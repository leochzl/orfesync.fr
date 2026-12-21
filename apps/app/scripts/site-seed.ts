/**
 * Prépare le site d'un atelier pilote à partir de son site Squarespace actuel (docs/17_SITE_BOUTIQUE.md §11) :
 *   - pose l'offre `site` sur le compte (offerte : pas d'abonnement Stripe) ;
 *   - crée (ou met à jour) le site {slug}.orfesync.fr, thème `capobianco`, en brouillon (aperçu privé) ;
 *   - reprend le contenu (accueil, à propos, contact, logo) et le catalogue public (aperçu, `source: import`).
 * L'app remplace ensuite ce catalogue en publiant ses propres modèles « En ligne ».
 *
 * Usage : pnpm --filter @orfesync/app site:seed --email leo@… --slug capobianco --from https://ateliercapobianco.com
 *         (--keep-content : ne pas écraser un contenu déjà retouché)
 */
import { config } from 'dotenv';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { getSiteByUser, getSiteBySlug } from '@orfesync/db-server/site';
import { catalogFromSquarespace, checkSlug, contentFromSquarespace, defaultSettings, extractImages, type SiteContent, type SiteImage, type SqShopPage } from '@orfesync/site-kit';

config({ path: new URL('../../../.env.local', import.meta.url).pathname, quiet: true });

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const email = arg('email') ?? process.env.SUPERADMIN_EMAIL;
const slugArg = arg('slug') ?? 'capobianco';
const from = (arg('from') ?? 'https://ateliercapobianco.com').replace(/\/$/, '');
const keepContent = process.argv.includes('--keep-content');
const UA = 'OrfeSync-site/1.0 (+https://orfesync.fr)';

async function get(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.text();
}

async function shopPages(): Promise<SqShopPage[]> {
  const pages: SqShopPage[] = [];
  let next: string | undefined = `${from}/shop?format=json`;
  while (next && pages.length < 20) {
    const page = JSON.parse(await get(next)) as SqShopPage & { pagination?: { nextPage?: boolean; nextPageUrl?: string } };
    pages.push(page);
    const nu = page.pagination?.nextPage ? page.pagination.nextPageUrl : undefined;
    next = nu ? `${from}${nu}${nu.includes('?') ? '&' : '?'}format=json` : undefined;
  }
  return pages;
}

/** Mise en forme du contenu repris (« en mieux ») : uniquement à partir de ce que le site dit déjà. */
function polish(c: SiteContent, homeImages: SiteImage[], shopTitle?: string, shopDescription?: string): SiteContent {
  const file = (i: SiteImage) => decodeURIComponent(i.url.split('/').pop() ?? '');
  // Monogramme « C& » détouré (le poinçon -05 est posé sur un fond blanc opaque).
  const monogram = homeImages.find((i) => /poin.*-07\.png$/i.test(file(i)));
  // Second lettrage manuscrit du site actuel : « Marseille trop brillant. »
  const brillant = homeImages.find((i) => /brillant/i.test(file(i)));
  const name = c.brand.name === c.brand.name.toUpperCase() ? c.brand.name.charAt(0) + c.brand.name.slice(1).toLowerCase() : c.brand.name;
  const intro = c.home.intro?.text ?? '';
  return {
    ...c,
    brand: { ...c.brand, name, tagline: shopTitle, ...(monogram ? { mark: { ...monogram, alt: name } } : {}) },
    home: {
      ...c.home,
      hero: {
        ...c.home.hero, title: c.brand.name, subtitle: shopTitle, cta: { label: 'Découvrir la boutique', href: '/shop' },
        ...(c.home.hero.lettering ? { lettering: { ...c.home.hero.lettering, alt: 'Réemploi de métaux précieux, bijoux du futur avec les trésors du passé.' } } : {}),
      },
      ...(intro ? { intro: { ...c.home.intro!, title: 'Des mains revanchardes', ...(c.about.images[0] ? { image: c.about.images[0] } : {}) } } : {}),
      ...(brillant ? { quote: { text: 'Marseille trop brillant.', lettering: { ...brillant, alt: 'Marseille trop brillant.' }, ...(c.home.hero.images[1] ? { image: c.home.hero.images[1] } : {}) } } : {}),
      featured: { title: 'Nouveautés' },
      values: [
        { title: 'Réemploi', text: 'Des bijoux anciens, chinés ou confiés, fondus et transformés à l’atelier.' },
        { title: 'Fait main à Marseille', text: 'Fonte, laminoir, filière, soudure : chaque pièce passe par les mêmes mains.' },
        { title: 'Pièces uniques', text: 'En pièce unique ou en toute petite série.' },
      ],
    },
    // À propos tel quel : chapô et interview repris ; la bannière (photo déjà sur l'accueil) ne se répète pas.
    about: { ...c.about, title: 'À propos', images: c.about.images.filter((i) => !homeImages.some((h) => h.url === i.url)) },
    contact: { ...c.contact, title: 'Contact', text: 'Une question, une commande sur mesure, de vieux bijoux à transformer ? Écrivez-moi.' },
    seo: { title: `${name} — bijoux en argent de réemploi, Marseille`, description: shopDescription ?? shopTitle ?? c.seo.description },
    footer: { credits: [{ label: 'Identité', name: 'Bureau La Frappe', href: 'https://www.instagram.com/bureaulafrappe/' }] },
  };
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquant');
  if (!email) throw new Error('--email manquant');
  const slugCheck = checkSlug(slugArg);
  if (!slugCheck.ok) throw new Error(`Adresse refusée : ${slugCheck.reason}`);
  const db = createDb(process.env.DATABASE_URL);
  const [u] = await db.select().from(schema.user).where(eq(schema.user.email, email));
  if (!u) throw new Error(`Compte introuvable : ${email}`);

  // 1. Offre « site » (offerte)
  const [ent] = await db.select().from(schema.entitlement).where(eq(schema.entitlement.userId, u.id));
  if (ent) await db.update(schema.entitlement).set({ offer: 'site', updatedAt: new Date() }).where(eq(schema.entitlement.userId, u.id));
  else await db.insert(schema.entitlement).values({ userId: u.id, status: 'active', plan: 'monthly', offer: 'site' });
  console.log(`✓ offre site posée sur ${email}${ent ? '' : ' (abonnement offert, sans Stripe)'}`);

  // 2. Reprise du site actuel
  const [home, homeJson, about, contact, shop] = await Promise.all([get(from), get(`${from}/?format=json`), get(`${from}/a-propos`).catch(() => undefined), get(`${from}/contact`).catch(() => undefined), shopPages()]);
  const shopJson = shop[0] as { collection?: { seoData?: { seoTitle?: string; seoDescription?: string } } } | undefined;
  const shopTitle = shopJson?.collection?.seoData?.seoTitle;
  const content = polish(contentFromSquarespace({ home, homeJson: JSON.parse(homeJson), about, contact }), extractImages(home), shopTitle, shopJson?.collection?.seoData?.seoDescription);
  const catalog = catalogFromSquarespace(shop);
  console.log(`✓ reprise : ${content.home.hero.images.length} photos de héros, ${content.about.images.length} photos à propos, ${catalog.products.length} produits, ${catalog.collections.length} collections (${catalog.collections.filter((c) => c.archived).length} épuisées)`);

  // 3. Site
  const mine = await getSiteByUser(db, u.id);
  const other = await getSiteBySlug(db, slugCheck.slug);
  if (other && other.userId !== u.id) throw new Error(`L'adresse ${slugCheck.slug} appartient à un autre compte.`);
  const settings = defaultSettings();
  settings.legal = { ...settings.legal, tradeName: content.brand.name, email: content.contact.email, phone: content.contact.phone, address: '13005 Marseille' };
  settings.notifyEmail = email;
  if (mine) {
    await db.update(schema.site).set({
      slug: slugCheck.slug,
      theme: 'capobianco',
      ...(keepContent ? {} : { content, contentPublishedAt: new Date() }),
      // Le catalogue publié par l'app n'est jamais remplacé par une reprise.
      ...((mine.catalog as { source?: string } | null)?.source === 'app' ? {} : { catalog, catalogPublishedAt: new Date() }),
      updatedAt: new Date(),
    }).where(eq(schema.site.id, mine.id));
  } else {
    const b = crypto.getRandomValues(new Uint8Array(32));
    const previewToken = Buffer.from(b).toString('base64url');
    await db.insert(schema.site).values({ id: crypto.randomUUID(), userId: u.id, slug: slugCheck.slug, theme: 'capobianco', previewToken, content, settings, catalog, contentPublishedAt: new Date(), catalogPublishedAt: new Date() });
  }
  const site = (await getSiteByUser(db, u.id))!;
  const base = process.env.NEXT_PUBLIC_SITES_URL ?? 'http://{slug}.localhost:6303';
  console.log(`✓ site ${site.slug} (${site.status}) — aperçu : ${base.replace('{slug}', site.slug)}/?apercu=${site.previewToken}`);
  process.exit(0);
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
