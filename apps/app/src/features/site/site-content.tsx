'use client';
import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { excerpt, type SiteContent, type SiteImage } from '@orfesync/site-kit';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { siteApi, type MySite } from '@/lib/site-api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Switch, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/overlay';
import { useMySite } from './use-my-site';
import { RICH_HINT, useBusy } from './site-shared';
import { copyExternalImage, ImageField, ImagesField, type ImageBackground } from './site-images';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const SECTIONS = [['marque', 'Marque'], ['accueil', 'Accueil'], ['engagements', 'Engagements'], ['citation', 'Citation'], ['a-propos', 'À propos'], ['contact', 'Contact'], ['reseaux', 'Réseaux'], ['referencement', 'Référencement']] as const;

/** Formulaire du contenu du site (`SiteContent`) : enregistré = publié aussitôt (`PATCH /api/site`). */
/** Pied de page : crédits sans nom retirés à l'enregistrement (le serveur filtre aussi), vide → absent. */
const cleanFooter = (f: { text?: string | undefined; credits?: { label: string; name: string; href?: string }[] } | undefined): SiteContent['footer'] => {
  const credits = f?.credits?.filter((k) => k.label || k.name || k.href);
  const out = { ...(f?.text ? { text: f.text } : {}), ...(credits?.length ? { credits } : {}) };
  return out.text || out.credits ? out : undefined;
};

export function SiteContentForm({ site }: { site: MySite }) {
  const set = useMySite((s) => s.set);
  const [d, setD] = useState<SiteContent>(() => clone(site.content));
  const [base, setBase] = useState(() => JSON.stringify(site.content));
  // Contenu relu du serveur (autre appareil, reprise) : on reprend s'il n'y a rien en cours ici.
  useEffect(() => {
    const next = JSON.stringify(site.content);
    if (next === base) return;
    setD((cur) => (JSON.stringify(cur) === base ? clone(site.content) : cur));
    setBase(next);
  }, [site.content]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(d) !== base;
  const { busy, run } = useBusy();
  const save = () => run('save', async () => {
    const r = await siteApi.patch({ content: d });
    set(r.site);
    setD(clone(r.site.content));
    setBase(JSON.stringify(r.site.content));
    toast.success('Contenu enregistré et publié.');
  });

  const up = (f: (c: SiteContent) => void) => setD((c) => {
    const n = clone(c);
    f(n);
    // Citation entièrement vide = pas de citation (sinon « modifications non enregistrées » pour rien)
    const q = n.home.quote;
    if (q && !q.text.trim() && !q.author && !q.lettering && !q.image) n.home.quote = undefined;
    return n;
  });
  const txt = (v: string) => (v.trim() ? v : undefined);
  const quoteOrphan = !!d.home.quote && !d.home.quote.text.trim() && !!(d.home.quote.author || d.home.quote.lettering || d.home.quote.image);

  return (
    <form className="@container space-y-5 pb-20" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <ImportCard onApply={(c) => setD(c)} current={d} />

      {/* Sommaire : le formulaire est long, on saute à la section voulue */}
      <nav aria-label="Sections" className="sticky -top-5 z-20 -mx-3 sm:-mx-4 flex gap-1.5 overflow-x-auto border-b bg-background px-3 sm:px-4 py-2 sm:-top-6 md:-mx-6 md:px-6 lg:-top-8 lg:-mx-8 lg:px-8">
        {SECTIONS.map(([id, l]) => (
          <a key={id} href={`#${id}`} className="shrink-0 border px-2.5 py-1 text-[12.5px] text-muted-foreground hover:border-foreground/30 hover:text-foreground pointer-coarse:py-2">{l}</a>
        ))}
      </nav>

      <Card id="marque" className="scroll-mt-28">
        <CardHeader title="Marque" description="Nom, accroche et signes de l’atelier." />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          <Field label="Nom affiché"><Input value={d.brand.name} onChange={(e) => up((c) => { c.brand.name = e.target.value; })} required /></Field>
          <Field label="Accroche" hint="Une ligne sous le nom (« Bijoux en argent recyclé, faits main à Lyon »)."><Input value={d.brand.tagline ?? ''} onChange={(e) => up((c) => { c.brand.tagline = txt(e.target.value); })} /></Field>
          <ImageField label="Logo (fond clair)" value={d.brand.logo} background="#ffffff" onChange={(img) => up((c) => { c.brand.logo = img; })} />
          <ImageField label="Logo sur fond sombre" value={d.brand.logoOnDark} background="#000000" hint="Souvent la version blanche du logo." onChange={(img) => up((c) => { c.brand.logoOnDark = img; })} />
          <ImageField label="Poinçon ou monogramme" value={d.brand.mark} background="#ffffff" hint="Petit signe repris en pied de page." onChange={(img) => up((c) => { c.brand.mark = img; })} />
          <Field label="Bandeau d’annonce" hint="Tout en haut du site (« Livraison offerte dès 80 € »). Vide = pas de bandeau."><Input value={d.announcement ?? ''} onChange={(e) => up((c) => { c.announcement = txt(e.target.value); })} /></Field>
        </CardBody>
      </Card>

      <Card id="accueil" className="scroll-mt-28">
        <CardHeader title="Accueil" description="Le haut de la page d’accueil, puis votre récit." />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          <Field label="Titre"><Input value={d.home.hero.title ?? ''} onChange={(e) => up((c) => { c.home.hero.title = txt(e.target.value); })} /></Field>
          <Field label="Sous-titre"><Input value={d.home.hero.subtitle ?? ''} onChange={(e) => up((c) => { c.home.hero.subtitle = txt(e.target.value); })} /></Field>
          <div className="@[36rem]:col-span-2"><ImageField label="Titre manuscrit (image)" value={d.home.hero.lettering} background="#000000" hint="Facultatif : votre titre écrit à la main, en PNG transparent. Remplace le titre et le sous-titre sur la photo." onChange={(img) => up((c) => { c.home.hero.lettering = img; })} /></div>
          <div className="@[36rem]:col-span-2"><ImagesField label="Photos d’accueil" max={6} value={d.home.hero.images} onChange={(imgs) => up((c) => { c.home.hero.images = imgs; })} hint="La première est la plus visible. 6 au plus." /></div>
          <Field label="Titre du récit"><Input value={d.home.intro?.title ?? ''} onChange={(e) => up((c) => { c.home.intro = { text: c.home.intro?.text ?? '', ...c.home.intro, title: txt(e.target.value) }; })} /></Field>
          <ImageField label="Photo du récit" value={d.home.intro?.image} onChange={(img) => up((c) => { c.home.intro = { text: c.home.intro?.text ?? '', ...c.home.intro, image: img }; })} />
          <Field label="Récit d’accueil" hint={RICH_HINT} className="@[36rem]:col-span-2">
            <Textarea rows={6} value={d.home.intro?.text ?? ''} onChange={(e) => up((c) => { c.home.intro = { ...c.home.intro, text: e.target.value }; })} />
          </Field>
        </CardBody>
      </Card>

      <Card id="engagements" className="scroll-mt-28">
        <CardHeader title="Engagements" description="Un bandeau de quelques points forts (« Argent recyclé », « Fait main à Marseille »). 6 au plus." />
        <CardBody className="space-y-3">
          {(d.home.values ?? []).map((v, i) => (
            <div key={i} className="grid gap-2 border p-3 @[36rem]:grid-cols-[1fr_2fr_auto]">
              <Input aria-label="Titre" placeholder="Titre" value={v.title} onChange={(e) => up((c) => { c.home.values![i]!.title = e.target.value; })} />
              <Input aria-label="Texte" placeholder="Texte (facultatif)" value={v.text ?? ''} onChange={(e) => up((c) => { c.home.values![i]!.text = txt(e.target.value); })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Retirer" onClick={() => up((c) => { c.home.values = c.home.values!.filter((_, k) => k !== i); })}><Trash2 /></Button>
            </div>
          ))}
          {(d.home.values?.length ?? 0) < 6 && <Button type="button" variant="outline" size="sm" onClick={() => up((c) => { c.home.values = [...(c.home.values ?? []), { title: '' }]; })}><Plus /> Ajouter un engagement</Button>}
        </CardBody>
      </Card>

      <Card id="citation" className="scroll-mt-28">
        <CardHeader title="Citation" description="Un mot de cliente, de presse, ou le vôtre." />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-[2fr_1fr]">
          {/* Vider le texte ne jette plus l'auteur ni les images : le serveur retire la citation sans texte. */}
          <Field label="Citation" hint={quoteOrphan ? 'Sans texte, la citation n’apparaît pas sur le site (le texte sert aussi de description de l’image).' : undefined}>
            <Textarea rows={2} value={d.home.quote?.text ?? ''} onChange={(e) => up((c) => { c.home.quote = { ...c.home.quote, text: e.target.value }; })} />
          </Field>
          <Field label="Auteur"><Input value={d.home.quote?.author ?? ''} placeholder="Une cliente, un magazine…" onChange={(e) => up((c) => { c.home.quote = { text: c.home.quote?.text ?? '', ...c.home.quote, author: txt(e.target.value) }; })} /></Field>
          <ImageField label="Citation manuscrite (image)" value={d.home.quote?.lettering} background="#000000" hint="Facultatif : la citation écrite à la main, en PNG transparent. Remplace le texte à l’écran." onChange={(img) => up((c) => { c.home.quote = { text: c.home.quote?.text ?? '', ...c.home.quote, lettering: img }; })} />
          <ImageField label="Photo de fond" value={d.home.quote?.image} hint="Derrière la citation manuscrite." onChange={(img) => up((c) => { c.home.quote = { text: c.home.quote?.text ?? '', ...c.home.quote, image: img }; })} />
        </CardBody>
      </Card>

      <Card id="a-propos" className="scroll-mt-28">
        <CardHeader title="À propos" />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          <Field label="Titre"><Input value={d.about.title} onChange={(e) => up((c) => { c.about.title = e.target.value; })} /></Field>
          <Field label="Chapeau" hint="Une ou deux phrases en tête."><Input value={d.about.lead ?? ''} onChange={(e) => up((c) => { c.about.lead = txt(e.target.value); })} /></Field>
          <Field label="Texte" hint={RICH_HINT} className="@[36rem]:col-span-2"><Textarea rows={8} value={d.about.text} onChange={(e) => up((c) => { c.about.text = e.target.value; })} /></Field>
          <div className="@[36rem]:col-span-2"><ImagesField label="Photos" max={12} value={d.about.images} onChange={(imgs) => up((c) => { c.about.images = imgs; })} /></div>
        </CardBody>
      </Card>

      <Card id="contact" className="scroll-mt-28">
        <CardHeader title="Contact" />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          <Field label="Titre"><Input value={d.contact.title} onChange={(e) => up((c) => { c.contact.title = e.target.value; })} /></Field>
          <Field label="E-mail affiché"><Input type="email" inputMode="email" value={d.contact.email ?? ''} onChange={(e) => up((c) => { c.contact.email = txt(e.target.value); })} /></Field>
          <Field label="Téléphone"><Input type="tel" value={d.contact.phone ?? ''} onChange={(e) => up((c) => { c.contact.phone = txt(e.target.value); })} /></Field>
          <Field label="Adresse (atelier, boutique)"><Input value={d.contact.address ?? ''} onChange={(e) => up((c) => { c.contact.address = txt(e.target.value); })} /></Field>
          <Field label="Texte" hint={RICH_HINT} className="@[36rem]:col-span-2"><Textarea rows={3} value={d.contact.text ?? ''} onChange={(e) => up((c) => { c.contact.text = txt(e.target.value); })} /></Field>
          <div className="@[36rem]:col-span-2"><Switch checked={d.contact.showForm} onCheckedChange={(v) => up((c) => { c.contact.showForm = v; })} label="Formulaire de contact (les messages arrivent par e-mail, rien n’est stocké)" /></div>
        </CardBody>
      </Card>

      <Card id="reseaux" className="scroll-mt-28">
        <CardHeader title="Réseaux" description="Adresses complètes (https://…)." />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          {(['instagram', 'facebook', 'tiktok', 'pinterest'] as const).map((k) => (
            <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)}>
              <Input type="url" inputMode="url" placeholder={`https://www.${k}.com/…`} value={d.social[k] ?? ''} onChange={(e) => up((c) => { c.social[k] = txt(e.target.value); })} />
            </Field>
          ))}
        </CardBody>
      </Card>

      <Card id="referencement" className="scroll-mt-28">
        <CardHeader title="Pied de page et référencement" />
        <CardBody className="grid gap-4 @[36rem]:grid-cols-2">
          <Field label="Mention en pied de page" hint="Courte phrase après le ©, facultative." className="@[36rem]:col-span-2"><Input value={d.footer?.text ?? ''} onChange={(e) => up((c) => { c.footer = cleanFooter({ ...c.footer, text: txt(e.target.value) }); })} /></Field>
          {[0, 1, 2].map((i) => {
            const k = d.footer?.credits?.[i];
            const set = (patch: Partial<{ label: string; name: string; href: string }>) => up((c) => {
              const credits = [...(c.footer?.credits ?? [])];
              credits[i] = { label: '', name: '', ...credits[i], ...patch };
              c.footer = cleanFooter({ ...c.footer, credits });
            });
            if (i > 0 && !d.footer?.credits?.[i - 1]?.name) return null;
            return (
              <div key={i} className="grid gap-3 @[36rem]:col-span-2 @[36rem]:grid-cols-[10rem_1fr_1fr]">
                <Field label={i ? `Crédit ${i + 1}` : 'Crédit'} hint="« Identité », « Photos »…"><Input value={k?.label ?? ''} placeholder="Identité" onChange={(e) => set({ label: e.target.value })} /></Field>
                <Field label="Par"><Input value={k?.name ?? ''} placeholder="Nom du studio" onChange={(e) => set({ name: e.target.value })} /></Field>
                <Field label="Lien" hint="Facultatif."><Input type="url" inputMode="url" placeholder="https://…" value={k?.href ?? ''} onChange={(e) => set({ href: e.target.value })} /></Field>
              </div>
            );
          })}
          <Field label="Titre pour les moteurs de recherche"><Input maxLength={120} value={d.seo.title ?? ''} onChange={(e) => up((c) => { c.seo.title = txt(e.target.value); })} /></Field>
          <Field label="Description pour les moteurs de recherche" hint="Environ 150 caractères."><Textarea rows={2} maxLength={300} value={d.seo.description ?? ''} onChange={(e) => up((c) => { c.seo.description = txt(e.target.value); })} /></Field>
          <ImageField label="Image de partage (réseaux)" value={d.seo.image} onChange={(img) => up((c) => { c.seo.image = img; })} />
        </CardBody>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-3 sm:-mx-4 flex items-center justify-end gap-3 border-t bg-surface/95 px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <span className="mr-auto text-[12.5px] text-muted-foreground">{dirty ? 'Modifications non enregistrées' : 'Tout est enregistré'}</span>
        {dirty && <Button type="button" variant="ghost" onClick={() => setD(clone(site.content))}>Annuler</Button>}
        <Button type="submit" disabled={!dirty || !!busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer</Button>
      </div>
    </form>
  );
}

// =================================================================== reprise d'un site existant

type ImageSlot = { get: (c: SiteContent) => SiteImage | undefined; set: (c: SiteContent, img: SiteImage | undefined) => void; background?: ImageBackground };

/** Toutes les images d'un contenu, avec de quoi les remplacer (copie sur notre stockage). */
function imageSlots(c: SiteContent): ImageSlot[] {
  const one = (get: ImageSlot['get'], set: ImageSlot['set'], background?: ImageBackground): ImageSlot => ({ get, set, background });
  return [
    one((x) => x.brand.logo, (x, i) => { x.brand.logo = i; }, '#ffffff'),
    one((x) => x.brand.logoOnDark, (x, i) => { x.brand.logoOnDark = i; }, '#000000'),
    one((x) => x.brand.mark, (x, i) => { x.brand.mark = i; }, '#ffffff'),
    one((x) => x.brand.favicon, (x, i) => { x.brand.favicon = i; }, '#ffffff'),
    ...c.home.hero.images.map((_, k) => one((x) => x.home.hero.images[k], (x, i) => { x.home.hero.images[k] = i!; })),
    one((x) => x.home.hero.lettering, (x, i) => { x.home.hero.lettering = i; }, '#000000'),
    one((x) => x.home.intro?.image, (x, i) => { if (x.home.intro) x.home.intro.image = i; }),
    one((x) => x.home.quote?.lettering, (x, i) => { if (x.home.quote) x.home.quote.lettering = i; }, '#000000'),
    one((x) => x.home.quote?.image, (x, i) => { if (x.home.quote) x.home.quote.image = i; }),
    ...(c.home.values ?? []).map((_, k) => one((x) => x.home.values?.[k]?.image, (x, i) => { if (x.home.values?.[k]) x.home.values[k]!.image = i; })),
    ...c.about.images.map((_, k) => one((x) => x.about.images[k], (x, i) => { x.about.images[k] = i!; })),
    one((x) => x.contact.image, (x, i) => { x.contact.image = i; }),
    one((x) => x.seo.image, (x, i) => { x.seo.image = i; }),
  ];
}

const isExternal = (img?: SiteImage) => !!img && /^https?:\/\//.test(img.url) && !img.url.includes('/api/p/');

function ImportCard({ onApply, current }: { onApply: (c: SiteContent) => void; current: SiteContent }) {
  const w = useWorkshop();
  const [url, setUrl] = useState(w.eshop?.url ?? '');
  const [preview, setPreview] = useState<{ content: SiteContent; catalogUrl?: string } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const { busy, run } = useBusy();
  const read = () => run('read', async () => {
    const u = url.trim();
    setPreview(await siteApi.importSite(/^https?:\/\//.test(u) ? u : `https://${u}`));
  });
  const slots = useMemo(() => (preview ? imageSlots(preview.content).filter((s) => isExternal(s.get(preview.content))) : []), [preview]);

  const apply = async () => {
    if (!preview) return;
    const next = clone(preview.content);
    const store = db();
    let failed = 0;
    setProgress({ done: 0, total: slots.length });
    let done = 0;
    for (const s of imageSlots(next)) {
      const img = s.get(next);
      if (!isExternal(img)) continue;
      try { s.set(next, await copyExternalImage(store, img!, s.background)); } catch { failed++; s.set(next, undefined); }
      setProgress({ done: ++done, total: slots.length });
    }
    next.home.hero.images = next.home.hero.images.filter(Boolean);
    next.about.images = next.about.images.filter(Boolean);
    setProgress(undefined);
    // Le nom et le référencement déjà saisis restent s'ils manquent dans la reprise.
    if (!next.brand.name.trim()) next.brand.name = current.brand.name;
    onApply(next);
    setPreview(null);
    toast.success('Contenu repris : vérifiez-le, puis enregistrez.');
    if (failed) toast.warning(`${failed} image${failed > 1 ? 's n’ont' : ' n’a'} pas pu être copiée${failed > 1 ? 's' : ''} : ajoutez-la${failed > 1 ? 's' : ''} à la main.`);
  };

  const c = preview?.content;
  return (
    <Card>
      <CardHeader title="Reprendre le contenu de mon site actuel" description="Textes et images de l’accueil, à propos, contact et logo d’un site Squarespace. Rien n’est modifié avant que vous enregistriez." />
      <CardBody>
        <div className="flex flex-wrap gap-2" role="group">
          <Input className="min-w-0 flex-1 basis-56" type="url" inputMode="url" placeholder="https://www.votre-site.fr" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (url.trim()) void read(); } }} />
          <Button type="button" variant="outline" disabled={!url.trim() || !!busy} onClick={() => void read()}>{busy === 'read' ? <Loader2 className="animate-spin" /> : <Download />} Lire mon site</Button>
        </div>
      </CardBody>
      <Dialog open={!!preview} onOpenChange={(o) => { if (!o && !progress) setPreview(null); }}>
        {c && (
          <DialogContent title="Ce qui sera repris" description="Les champs repris remplacent ceux du formulaire. Les images sont copiées sur le stockage d’OrfèSync." wide>
            <dl className="grid gap-x-4 gap-y-2 p-4 text-[13.5px] sm:grid-cols-[10rem_1fr] sm:p-6">
              <dt className="text-muted-foreground">Nom</dt><dd>{c.brand.name || '—'}</dd>
              <dt className="text-muted-foreground">Accroche</dt><dd>{c.brand.tagline || '—'}</dd>
              <dt className="text-muted-foreground">Logo</dt><dd>{c.brand.logo ? <img src={c.brand.logo.url} alt="" className="h-10 w-auto bg-muted object-contain" /> : '—'}</dd>
              <dt className="text-muted-foreground">Accueil</dt><dd>{c.home.hero.title || '—'}{c.home.hero.images.length ? ` · ${c.home.hero.images.length} photo${c.home.hero.images.length > 1 ? 's' : ''}` : ''}</dd>
              {c.home.intro?.text && <><dt className="text-muted-foreground">Récit</dt><dd>{excerpt(c.home.intro.text, 200)}</dd></>}
              <dt className="text-muted-foreground">À propos</dt><dd>{excerpt(c.about.text, 200) || '—'}{c.about.images.length ? ` · ${c.about.images.length} photo${c.about.images.length > 1 ? 's' : ''}` : ''}</dd>
              <dt className="text-muted-foreground">Contact</dt><dd>{[c.contact.email, c.contact.phone, c.contact.address].filter(Boolean).join(' · ') || '—'}</dd>
              <dt className="text-muted-foreground">Réseaux</dt><dd>{Object.keys(c.social).join(', ') || '—'}</dd>
              <dt className="text-muted-foreground">Images à copier</dt><dd>{slots.length}</dd>
            </dl>
            {preview?.catalogUrl && <p className="px-4 text-[12.5px] text-muted-foreground sm:px-6">Le catalogue n’est pas repris ici : vos produits viennent de vos modèles « En ligne » (Modèles).</p>}
            <div data-slot="dialog-footer" className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              {progress && <span className="mr-auto flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Copie des images : {progress.done} / {progress.total}</span>}
              <Button variant="ghost" disabled={!!progress} onClick={() => setPreview(null)}>Annuler</Button>
              <Button disabled={!!progress} onClick={() => void apply()}>Reprendre ce contenu</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}
