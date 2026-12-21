import { describe, expect, it } from 'vitest';
import {
  aboutParts, availability, blockerMessage, cartErrorMessage, cartTotals, catalogFromSquarespace, checkSlug, collectionFromTitle, decodeEntities,
  defaultContent, defaultSettings, excerpt, extractBasics, extractImages, extractPage, findEmail, findInstagram, findPhone, formatPrice,
  goLiveBlockers, htmlToText, isApexDomain, isPurchasable, legalPages, matchHost, missingLegal, normalizeCart, normalizeHostname, priceFrom,
  safeUrl, sanitizeCatalog, sanitizeContent, sanitizeSettings, shippingOptions, siteUrl, slugify, subdomainUrl, textBlocks, trackingUrl,
  type SiteCatalog, type SiteSettings,
} from '../src';

const catalog: SiteCatalog = {
  version: 1,
  publishedAt: '2026-12-18T10:00:00.000Z',
  source: 'app',
  categories: [{ slug: 'bagues', label: 'Bagues' }],
  collections: [{ slug: 'solstice', name: 'Solstice', archived: true }, { slug: 'fifi', name: 'Fifi' }],
  products: [
    { id: 'm1', slug: 'bague-lune', name: 'Bague Lune', category: 'bagues', collection: 'fifi', images: [{ url: 'https://x/1.jpg' }], variants: [{ id: 'v52', label: '52', size: '52', priceCents: 7500, available: 1 }, { id: 'v56', label: '56', priceCents: 8000, available: 2 }] },
    { id: 'm2', slug: 'collier', name: 'Collier', images: [], variants: [{ id: 'vc', label: '', priceCents: 12000, available: 1 }] },
    { id: 'm3', slug: 'ancien', name: 'Ancien', collection: 'solstice', images: [], variants: [{ id: 'va', label: '', priceCents: 5000, available: 3 }] },
  ],
};
const settings: SiteSettings = { ...defaultSettings(), shipping: { methods: defaultSettings().shipping.methods, freeFromCents: 20000 } };

describe('slug', () => {
  it('slugify', () => {
    expect(slugify('Atelier Capobianco')).toBe('atelier-capobianco');
    expect(slugify(' L’Été à Marseille !! ')).toBe('lete-a-marseille');
  });
  it('checkSlug', () => {
    expect(checkSlug('capobianco')).toEqual({ ok: true, slug: 'capobianco' });
    expect(checkSlug('')).toEqual({ ok: false, reason: 'empty' });
    expect(checkSlug('ab')).toEqual({ ok: false, reason: 'length' });
    expect(checkSlug('-abc')).toEqual({ ok: false, reason: 'format' });
    expect(checkSlug('a--b')).toEqual({ ok: false, reason: 'format' });
    expect(checkSlug('app')).toEqual({ ok: false, reason: 'reserved' });
    expect(checkSlug('management')).toEqual({ ok: false, reason: 'reserved' });
  });
  it('matchHost', () => {
    expect(matchHost('capobianco.orfesync.fr', 'orfesync.fr')).toEqual({ kind: 'subdomain', slug: 'capobianco' });
    expect(matchHost('capobianco.localhost:6303', 'orfesync.fr')).toEqual({ kind: 'subdomain', slug: 'capobianco' });
    expect(matchHost('orfesync.fr', 'orfesync.fr')).toEqual({ kind: 'root' });
    expect(matchHost('app.orfesync.fr', 'orfesync.fr')).toEqual({ kind: 'root' });
    expect(matchHost('a.b.orfesync.fr', 'orfesync.fr')).toEqual({ kind: 'custom', host: 'a.b.orfesync.fr' });
    expect(matchHost('WWW.Exemple.fr.', 'orfesync.fr')).toEqual({ kind: 'custom', host: 'www.exemple.fr' });
  });
  it('normalizeHostname / apex', () => {
    expect(normalizeHostname('https://www.Exemple.fr/shop?x')).toBe('www.exemple.fr');
    expect(normalizeHostname('exemple')).toBeNull();
    expect(normalizeHostname('1.2.3.4')).toBeNull();
    expect(normalizeHostname('-bad.fr')).toBeNull();
    expect(isApexDomain('exemple.fr')).toBe(true);
    expect(isApexDomain('exemple.co.uk')).toBe(true);
    expect(isApexDomain('www.exemple.fr')).toBe(false);
  });
  it('urls', () => {
    expect(siteUrl({ slug: 'capo' })).toBe('https://capo.orfesync.fr');
    expect(siteUrl({ slug: 'capo', primaryHost: 'www.capo.com' })).toBe('https://www.capo.com');
    expect(subdomainUrl('capo', 'http://{slug}.localhost:6303/')).toBe('http://capo.localhost:6303');
    expect(trackingUrl('Colissimo', '6A123')).toContain('laposte.fr');
    expect(trackingUrl('Mondial Relay', '1')).toContain('mondialrelay');
    expect(trackingUrl('Chronopost', '1')).toContain('chronopost');
    expect(trackingUrl('UPS', '1')).toContain('ups.com');
    expect(trackingUrl('DHL', '1')).toContain('dhl.com');
    expect(trackingUrl('Autre', '1')).toBeNull();
    expect(trackingUrl('Colissimo', undefined)).toBeNull();
  });
});

describe('panier', () => {
  it('formatPrice', () => {
    expect(formatPrice(7500)).toMatch(/75\s?€/);
    expect(formatPrice(7550)).toMatch(/75,50\s?€/);
    expect(formatPrice(0, { free: 'Offert' })).toBe('Offert');
  });
  it('availability et achat', () => {
    const a = availability(catalog, [{ variantId: 'v52', qty: 1 }, { variantId: 'v56', qty: 1 }, { variantId: 'v56', qty: 5 }]);
    expect(a.get('v52')).toBe(0);
    expect(a.get('v56')).toBe(0);
    expect(isPurchasable(catalog, catalog.products[0]!, a)).toBe(false);
    expect(isPurchasable(catalog, catalog.products[0]!)).toBe(true);
    expect(isPurchasable(catalog, catalog.products[2]!)).toBe(false);
  });
  it('priceFrom', () => {
    expect(priceFrom(catalog.products[0]!)).toEqual({ cents: 7500, varies: true });
    expect(priceFrom(catalog.products[1]!)).toEqual({ cents: 12000, varies: false });
    expect(priceFrom({ ...catalog.products[1]!, variants: [] })).toEqual({ cents: 0, varies: false });
  });
  it('normalizeCart', () => {
    expect(normalizeCart([{ variantId: 'a', qty: 1 }, { variantId: 'a', qty: 2.7 }, { variantId: 'b', qty: 0 }, { variantId: 'c', qty: 99 }, null as never])).toEqual([{ variantId: 'a', qty: 3 }, { variantId: 'c', qty: 20 }]);
  });
  it('shippingOptions', () => {
    expect(shippingOptions(settings, 5000).map((m) => m.id)).toEqual(['lettre-suivie', 'colissimo-signature', 'retrait']);
    expect(shippingOptions(settings, 16000).map((m) => m.id)).toEqual(['colissimo-signature', 'retrait']);
    expect(shippingOptions(settings, 25000).find((m) => m.id === 'colissimo-signature')!.finalCents).toBe(0);
    expect(shippingOptions(settings, 5000, 'BE').map((m) => m.id)).toEqual(['retrait']);
    expect(shippingOptions({ ...settings, shipping: { methods: [{ id: 'x', label: 'X', priceCents: 1, minSubtotalCents: 100, countries: ['FR'] }] } }, 50)).toEqual([]);
  });
  it('cartTotals', () => {
    const t = cartTotals({ catalog, settings, lines: [{ variantId: 'v56', qty: 1 }, { variantId: 'vc', qty: 1 }], methodId: 'colissimo-signature' });
    expect(t.subtotalCents).toBe(20000);
    expect(t.shippingCents).toBe(0);
    expect(t.totalCents).toBe(20000);
    expect(t.errors).toEqual([]);
    expect(t.lines[0]!.variantLabel).toBe('56');
    expect(t.lines[1]!.variantLabel).toBeUndefined();
    const bad = cartTotals({ catalog, settings, lines: [{ variantId: 'zz', qty: 1 }, { variantId: 'va', qty: 1 }, { variantId: 'v52', qty: 3 }], methodId: 'nope', avail: new Map([['v52', 0]]) });
    expect(bad.errors.map((e) => e.kind)).toEqual(['unknown', 'archived', 'unavailable', 'shipping']);
    expect(bad.errors.map(cartErrorMessage)).toHaveLength(4);
    expect(cartErrorMessage({ kind: 'unavailable', variantId: 'x', name: 'A', available: 1 })).toContain('que 1');
    const empty = cartTotals({ catalog, settings, lines: [] });
    expect(empty.errors[0]!.kind).toBe('empty');
    expect(cartErrorMessage({ kind: 'empty' })).toContain('vide');
    expect(cartErrorMessage({ kind: 'too_many' })).toContain('trop');
    const many = cartTotals({ catalog, settings, lines: Array.from({ length: 31 }, (_, i) => ({ variantId: `x${i}`, qty: 1 })) });
    expect(many.errors.some((e) => e.kind === 'too_many')).toBe(true);
  });
});

describe('texte', () => {
  it('textBlocks', () => {
    expect(textBlocks('## Titre\n\nUn\ndeux\n\n- a\n- b\n\n> cit\n> ation\n\n  ')).toEqual([
      { kind: 'h', text: 'Titre' }, { kind: 'p', text: 'Un deux' }, { kind: 'list', items: ['a', 'b'] }, { kind: 'quote', text: 'cit ation' },
    ]);
    expect(textBlocks(undefined)).toEqual([]);
  });
  it('excerpt', () => {
    expect(excerpt('Court.')).toBe('Court.');
    const long = 'mot '.repeat(80);
    expect(excerpt(long, 50).length).toBeLessThanOrEqual(50);
    expect(excerpt(null)).toBe('');
  });
  it('htmlToText / entities', () => {
    expect(decodeEntities('&eacute;&#233;&#xE9;&amp;&zz;&#xZZ;')).toBe('ééé&&zz;&#xZZ;');
    expect(htmlToText('<h2>T</h2><p>a&nbsp;b<br>c</p><ul><li>x</li></ul><script>bad()</script>')).toBe('## T\n\na b\nc\n\n- x');
    expect(htmlToText(null)).toBe('');
    expect(htmlToText(`<h3>${'x'.repeat(120)}</h3>`)).toBe('x'.repeat(120));
    // <br> dans un titre : le titre reste un titre (une seule ligne)
    expect(htmlToText('<h3 style="x">Dis-moi, comment<br>tes matériaux ?</h3><p>Réponse</p>')).toBe('## Dis-moi, comment tes matériaux ?\n\nRéponse');
  });

  it('aboutParts : chapô avant le premier intertitre', () => {
    expect(aboutParts('Un chapô.\n\n## Question ?\n\nRéponse.')).toEqual({ lead: 'Un chapô.', text: '## Question ?\n\nRéponse.' });
    expect(aboutParts('Un.\n\nDeux.\n\n## Q')).toEqual({ text: 'Un.\n\nDeux.\n\n## Q' });
    expect(aboutParts('## Q\n\nR')).toEqual({ text: '## Q\n\nR' });
    expect(aboutParts('')).toEqual({ text: '' });
  });
});

describe('légal', () => {
  it('missingLegal', () => {
    expect(missingLegal({})).toEqual(['businessName', 'status', 'siret', 'address', 'email', 'director', 'mediator']);
    expect(missingLegal({ businessName: 'A', status: 'micro', siret: '123 456 789 00012', address: 'x', email: 'a@b.fr', director: 'J', mediator: { name: 'M' } })).toEqual([]);
  });
  it('legalPages', () => {
    const pages = legalPages(settings, 'Capo');
    expect(pages.map((p) => p.slug)).toEqual(['mentions-legales', 'cgv', 'confidentialite', 'livraison-retours']);
    expect(JSON.stringify(pages)).toContain('[à compléter]');
    const full = legalPages({ ...settings, legal: { businessName: 'SARL X', status: 'societe', legalForm: 'SARL', capital: '1 000 €', siret: '1', email: 'a@b.fr', vatFranchise: false, vatNumber: 'FR1', mediator: { name: 'Med', url: 'https://m' }, tradeName: 'Capo', registry: 'RCS', phone: '06' }, shipping: { methods: [{ id: 'x', label: 'X', priceCents: 500, minSubtotalCents: 100 }] } }, 'Capo');
    const s = JSON.stringify(full);
    expect(s).toContain('SARL au capital de 1 000 €');
    expect(s).toContain('FR1');
    expect(s).toContain('Med (https://m)');
    const none = legalPages({ ...settings, legal: { status: 'ei' }, shipping: { methods: [] } }, 'Capo');
    expect(JSON.stringify(none)).toContain('Entrepreneur individuel');
  });
});

describe('contrôle et mise en ligne', () => {
  it('safeUrl', () => {
    expect(safeUrl('https://a.fr/x.jpg')).toBe('https://a.fr/x.jpg');
    expect(safeUrl('/api/p/x.jpg')).toBe('/api/p/x.jpg');
    expect(safeUrl('//evil')).toBeUndefined();
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('http://capo.localhost:6301/a')).toBe('http://capo.localhost:6301/a');
    expect(safeUrl('http://a.fr')).toBeUndefined();
    expect(safeUrl('pas une url')).toBeUndefined();
  });
  it('sanitizeContent', () => {
    expect(sanitizeContent(null, 'Capo').brand.name).toBe('Capo');
    const c = sanitizeContent({
      brand: { name: 'Capo', accent: '#ABCDEF', logo: { url: 'https://a/l.png', w: 10, h: 5 }, fonts: { heading: { family: 'Carioca', files: [{ url: 'https://a/f.woff2', weight: 500, style: 'italic' }, { url: 'data:x' }] }, body: { family: '<bad>' } } },
      announcement: 'Hello', home: { hero: { images: [{ url: 'https://a/h.jpg' }, { url: 'javascript:x' }], cta: { label: 'Voir', href: '/shop' } }, intro: { text: 'Texte' }, featured: { collection: 'fifi' }, values: [{ title: 'Réemploi' }, { nope: 1 }], quote: { text: 'Q' } },
      about: { text: 'A', images: [] }, contact: { showForm: false, email: 'a@b.fr' }, social: { instagram: 'https://instagram.com/x', facebook: 'javascript:1' }, footer: { text: 'F', credits: [{ label: 'Identité', name: 'Bureau', href: 'https://b.fr' }, { label: 'Photo', name: 'X', href: 'javascript:1' }, { label: '', name: 'Y' }, 3] }, seo: { title: 'T' }, extra: 1,
    });
    expect(c.brand.accent).toBe('#abcdef');
    expect(c.brand.fonts?.heading?.files).toHaveLength(1);
    expect(c.brand.fonts?.body).toBeUndefined();
    expect(c.home.hero.images).toHaveLength(1);
    expect(c.home.values).toHaveLength(1);
    expect(c.contact.showForm).toBe(false);
    expect(c.social.facebook).toBeUndefined();
    expect(c.footer?.text).toBe('F');
    expect(c.footer?.credits).toEqual([{ label: 'Identité', name: 'Bureau', href: 'https://b.fr/' }, { label: 'Photo', name: 'X' }]);
    expect(sanitizeContent({ footer: { credits: [] } }).footer).toBeUndefined();
    expect(sanitizeContent({ footer: { credits: [{ label: 'Identité', name: 'B' }] } }).footer).toEqual({ credits: [{ label: 'Identité', name: 'B' }] });
    expect((c as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(defaultContent('X').brand.name).toBe('X');
  });
  it('sanitizeCatalog', () => {
    const c = sanitizeCatalog({ categories: [{ slug: 'bagues', label: 'Bagues' }, { slug: 'BAD' }], collections: [{ slug: 'a', name: 'A', archived: true }, {}], products: [
      ...catalog.products, { id: 'dup', slug: 'bague-lune', name: 'X', variants: [{ id: 'q', priceCents: 1 }] }, { id: 'nv', slug: 'nv', name: 'NV', variants: [{ id: 'q' }] }, 'x',
      { id: 'e', slug: 'e', name: 'E', edition: 'unique', variants: [{ id: 'e1', priceCents: 100, available: -3 }, 5] },
    ] });
    expect(c.products.map((p) => p.slug)).toEqual(['bague-lune', 'collier', 'ancien', 'e']);
    expect(c.products[3]!.variants[0]!.available).toBe(0);
    expect(c.collections).toHaveLength(1);
    expect(c.categories).toHaveLength(1);
    expect(sanitizeCatalog(undefined).products).toEqual([]);
  });
  it('sanitizeSettings', () => {
    expect(sanitizeSettings(null).shipping.methods.length).toBe(3);
    const s = sanitizeSettings({ countries: ['FR', 'BE', 'x'], shipping: { methods: [{ id: 'a', label: 'A', priceCents: 300, countries: ['FR'], pickup: true }, { id: 'BAD', label: 'B', priceCents: 1 }], freeFromCents: 8000 }, legal: { status: 'micro', mediator: { name: 'M' }, vatFranchise: false, withdrawalDays: 3 }, notifyEmail: 'a@b.fr', host: { name: 'H', address: 'Ad' } });
    expect(s.countries).toEqual(['FR', 'BE']);
    expect(s.shipping.methods).toHaveLength(1);
    expect(s.legal.withdrawalDays).toBe(14);
    expect(s.legal.vatFranchise).toBe(false);
    expect(s.host.name).toBe('H');
    expect(sanitizeSettings({ countries: [] }).countries).toEqual(['FR']);
  });
  it('goLiveBlockers', () => {
    const b = goLiveBlockers({ chargesEnabled: false, settings: { ...settings, shipping: { methods: [] } }, catalog: null });
    expect(b.map((x) => x.kind)).toEqual(['stripe', 'legal', 'catalog', 'shipping']);
    expect(b.map(blockerMessage)).toHaveLength(4);
    const ok = goLiveBlockers({ chargesEnabled: true, settings: { ...settings, legal: { businessName: 'A', status: 'micro', siret: '12345678900012', address: 'x', email: 'a@b.fr', director: 'J', mediator: { name: 'M' } } }, catalog });
    expect(ok).toEqual([]);
  });
});

describe('reprise Squarespace', () => {
  const html = `<html><header><img src="https://images.squarespace-cdn.com/logo.png"></header><main><h1>Titre</h1><p>Bonjour&nbsp;! Écrivez à hello@capo.com ou au +33 6 61 79 05 77.</p>
    <img data-src="https://images.squarespace-cdn.com/a.jpg?format=1500w" alt="Atelier" data-image-dimensions="100x200"><img src="//images.squarespace-cdn.com/a.jpg"><img src="https://autre.fr/b.jpg">
    <a href="https://www.instagram.com/capobianco.capobianco/">IG</a><form>x</form></main></html>`;
  it('extractPage', () => {
    const p = extractPage(html);
    expect(p.text).toContain('## Titre');
    expect(p.text).not.toContain('x');
    expect(p.images).toEqual([{ url: 'https://images.squarespace-cdn.com/a.jpg', alt: 'Atelier', w: 100, h: 200 }]);
    expect(extractPage('<p>sans main</p>').text).toBe('sans main');
    expect(extractImages('<img src="https://images.squarespace-cdn.com/z.png">')).toEqual([{ url: 'https://images.squarespace-cdn.com/z.png' }]);
  });
  it('trouvailles', () => {
    expect(findInstagram(html)).toBe('https://www.instagram.com/capobianco.capobianco/');
    expect(findInstagram('rien')).toBeUndefined();
    expect(findEmail(html)).toBe('hello@capo.com');
    expect(findPhone('+33 6 61 79 05 77')).toBe('+33 6 61 79 05 77');
    expect(findPhone('06.61.79.05.77')).toBe('06.61.79.05.77');
  });
  it('extractBasics', () => {
    expect(extractBasics({ website: { siteTitle: 'CAPO', logoImageUrl: '//images.squarespace-cdn.com/l.png', siteDescription: '<p>D</p>', socialAccounts: [{ serviceName: 'instagram-unauth', profileUrl: 'https://instagram.com/c' }] } })).toEqual({ title: 'CAPO', logo: { url: 'https://images.squarespace-cdn.com/l.png' }, description: 'D', instagram: 'https://instagram.com/c' });
    expect(extractBasics(null)).toEqual({ title: undefined, logo: undefined, description: undefined, instagram: undefined });
  });
  it('collectionFromTitle', () => {
    expect(collectionFromTitle('Bague Maille Carré "Collection Fifi" Hiver 2026')).toBe('Fifi');
    expect(collectionFromTitle('Collier 03 “Café d’hiver” 2026')).toBe('Café d’hiver');
    expect(collectionFromTitle('Bague simple')).toBeUndefined();
    expect(collectionFromTitle('Collier "17 0ctobre" Automne')).toBe('17 Octobre');
    expect(collectionFromTitle('Bague "PANDA YOUNG 04"')).toBe('PANDA YOUNG');
    expect(collectionFromTitle('Collier "Café d’hiver 2026"')).toBe('Café d’hiver 2026');
  });
  it('catalogFromSquarespace', () => {
    const c = catalogFromSquarespace([{
      nestedCategories: { categories: [{ id: 'c1', shortSlug: 'bagues', displayName: 'Bagues', children: [{ id: 'c2', displayName: 'Joncs Fins' }] }, { id: 'c3', shortSlug: 'vide', displayName: 'Vide' }] },
      items: [
        { id: 'i1', title: 'Bague "Fifi" 2026', urlId: 'bague-fifi', excerpt: '<p>Existe en deux exemplaires.</p>', assetUrl: 'https://images.squarespace-cdn.com/1.jpg', originalSize: '10x20', addedOn: 1796921172416, displayIndex: 2, categoryIds: ['c1'],
          items: [{ assetUrl: 'https://images.squarespace-cdn.com/0.jpg' }, { assetUrl: 'https://images.squarespace-cdn.com/1.jpg' }],
          structuredContent: { variants: [{ id: 'v1', attributes: { Taille: '52' }, price: 7500, qtyInStock: 1, sku: 'S1' }, { id: 'v2', attributes: { Taille: '56' }, price: 7500, salePrice: 6000, onSale: true, qtyInStock: 0 }] } },
        { id: 'i2', title: 'Collier "Solstice"', urlId: 'bague-fifi', body: '<p>Pièce unique</p>', categoryIds: ['c2'], structuredContent: { variants: [{ price: 100, qtyInStock: 0 }] } },
        { id: 'i3', title: 'Porte-clés', structuredContent: { variants: [{ unlimited: true, price: 3800 }] } },
        { title: 'Sans variante', structuredContent: { variants: [] } },
      ],
    }], '2026-12-18T00:00:00.000Z');
    expect(c.source).toBe('import');
    expect(c.products.map((p) => p.slug)).toEqual(['bague-fifi', 'bague-fifi-1', 'porte-cles']);
    const p = c.products[0]!;
    expect(p.images.map((i) => i.url)).toEqual(['https://images.squarespace-cdn.com/0.jpg', 'https://images.squarespace-cdn.com/1.jpg']);
    expect(p.variants.map((v) => [v.label, v.size, v.priceCents, v.available])).toEqual([['52', '52', 7500, 1], ['56', '56', 6000, 0]]);
    expect(p.edition).toBe('series');
    expect(p.category).toBe('bagues');
    expect(c.products[1]!.edition).toBe('unique');
    expect(c.products[1]!.category).toBe('joncs-fins');
    expect(c.products[2]!.variants[0]!.available).toBe(99);
    expect(c.collections).toEqual([{ slug: 'fifi', name: 'Fifi', image: { url: 'https://images.squarespace-cdn.com/0.jpg', alt: 'Bague "Fifi" 2026' } }, { slug: 'solstice', name: 'Solstice', archived: true }]);
    expect(c.categories.map((k) => k.slug)).toEqual(['bagues', 'joncs-fins']);
  });
});

describe('reprise du contenu', () => {
  it('contentFromSquarespace', async () => {
    const { contentFromSquarespace } = await import('../src');
    const home = '<main><p>Juliette est du quartier.</p><img src="https://images.squarespace-cdn.com/a.JPG"><img src="https://images.squarespace-cdn.com/fond+texte+accueil.jpg"><img src="https://images.squarespace-cdn.com/b.jpg"><img src="https://images.squarespace-cdn.com/reemploi.png" alt="Réemploi"></main>';
    const about = '<main><p>Interview.</p><img src="https://images.squarespace-cdn.com/b.jpg"></main>';
    const contact = '<main><h2>Juliette Moutte</h2><p>+33 6 61 79 05 77 hello@capo.com</p><img src="https://images.squarespace-cdn.com/Poinc%CC%A7on.png"><a href="https://www.instagram.com/capo/">ig</a></main>';
    const c = contentFromSquarespace({ home, about, contact, homeJson: { website: { siteTitle: 'CAPO', logoImageUrl: '//images.squarespace-cdn.com/Logo_Blanc.png', siteDescription: 'Bijoux' } } });
    expect(c.brand.logoOnDark?.url).toBe('https://images.squarespace-cdn.com/Logo_Blanc.png');
    expect(c.brand.mark?.url).toContain('Poinc');
    expect(c.home.hero.images.map((i) => i.url)).toEqual(['https://images.squarespace-cdn.com/a.JPG', 'https://images.squarespace-cdn.com/b.jpg']);
    expect(c.home.intro?.image?.url).toContain('b.jpg');
    const { isFileNameAlt, extractImages } = await import('../src');
    expect(isFileNameAlt('DSC_0125_2.JPG')).toBe(true);
    expect(isFileNameAlt('IMG_1310')).toBe(true);
    expect(isFileNameAlt('Juliette à l’établi')).toBe(false);
    expect(extractImages('<img src="https://images.squarespace-cdn.com/x.jpg" alt="DSC_0125_2.JPG">')).toEqual([{ url: 'https://images.squarespace-cdn.com/x.jpg' }]);
    expect(c.home.hero.lettering).toEqual({ url: 'https://images.squarespace-cdn.com/reemploi.png', alt: 'Réemploi' });
    const { sanitizeContent } = await import('../src');
    const q = sanitizeContent({ ...c, home: { ...c.home, quote: { text: 'Marseille', lettering: c.home.hero.lettering, image: { url: 'javascript:x' } } } });
    expect(q.home.hero.lettering?.alt).toBe('Réemploi');
    expect(q.home.quote).toEqual({ text: 'Marseille', lettering: c.home.hero.lettering });
    expect(c.about.text).toBe('Interview.');
    expect(c.contact).toMatchObject({ name: 'Juliette Moutte', email: 'hello@capo.com', phone: '+33 6 61 79 05 77' });
    expect(c.social.instagram).toBe('https://www.instagram.com/capo/');
    expect(c.seo.description).toBe('Bijoux');
    const bare = contentFromSquarespace({ home: '<p>x</p>', homeJson: { website: { logoImageUrl: '//images.squarespace-cdn.com/logo.png' } } });
    expect(bare.brand.name).toBe('Mon atelier');
    expect(bare.brand.logo?.url).toContain('logo.png');
    expect(bare.about.text).toBe('');
    expect(bare.social).toEqual({});
  });
});
