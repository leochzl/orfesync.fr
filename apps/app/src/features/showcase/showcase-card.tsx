'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Loader2, Store } from 'lucide-react';
import { toast } from 'sonner';
import { slugify } from '@orfesync/db-server/showcase';
import { db } from '@/lib/data';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';
import { useTable, useWorkshop } from '@/lib/hooks';
import { saveWorkshop } from '@/lib/domain/workshop';
import { activeOutlets, buildShowcasePayload, changedShowcaseModels, showcaseModelPrints } from '@/lib/domain/showcase';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/input';
import { BlobImage } from '@/components/photo-picker';
import { confirmDialog } from '@/components/ui/confirm';
import { SearchInput, matches } from '@/components/ui/search-input';
import { cn } from '@/lib/utils';

const today = () => new Date().toISOString().slice(0, 10);

/** Ma vitrine (orfesync.fr/a/{adresse}) : modèles choisis, points de vente actifs, demande de sur-mesure. */
export function ShowcaseCard() {
  const w = useWorkshop();
  const models = useTable('models');
  const variants = useTable('variants');
  const s = w.showcase ?? { modelIds: [], showPrices: true, customRequests: true };
  const [slug, setSlug] = useState(w.slug ?? '');
  const [form, setForm] = useState(s);
  const [busy, setBusy] = useState<'' | 'pub' | 'del'>('');
  useEffect(() => { setForm(w.showcase ?? { modelIds: [], showPrices: true, customRequests: true }); setSlug(w.slug ?? slugify(w.nomCommercial || w.raisonSociale || '')); }, [w.showcase, w.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => models.filter((m) => !m.deletedAt && !m.archived).sort((a, b) => (a.collection ?? '').localeCompare(b.collection ?? '') || a.name.localeCompare(b.name)), [models]);
  const [mq, setMq] = useState('');
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const shownModels = list.filter((m) => matches(`${m.name} ${m.collection ?? ''}`, mq));
  // État de la vitrine : en ligne et à jour, modifications non publiées, ou pas encore publiée.
  const pick = (x: typeof form) => JSON.stringify([x.modelIds.slice().sort(), x.showPrices, x.customRequests, x.tagline ?? '', x.about ?? '', x.instagram ?? '', x.website ?? '']);
  const dirtyForm = pick(form) !== pick(s) || (!!s.publishedAt && slug !== (w.slug ?? ''));
  // Contenu réellement publié (empreinte par modèle), pas la date de mise à jour : une synchro sans changement ne compte pas.
  const groups = useTable('catalogGroups');
  const changedModels = useMemo(() => changedShowcaseModels(models, variants, s, groups), [models, variants, s, groups]);
  const toggle = (id: string) => set({ modelIds: form.modelIds.includes(id) ? form.modelIds.filter((x) => x !== id) : [...form.modelIds, id] });

  const publish = async () => {
    if (isDemo()) return toast.error(DEMO_BLOCKED);
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return toast.error('Adresse : 3 à 40 caractères, lettres minuscules, chiffres et tirets.');
    if (!form.modelIds.length) return toast.error('Choisissez au moins un modèle à montrer.');
    setBusy('pub');
    try {
      const store = db();
      const photos: Record<string, string> = {};
      for (const m of models.filter((x) => form.modelIds.includes(x.id))) {
        const id = m.photoBlobIds[0];
        const b = id ? store.get('blobs', id) : undefined;
        const src = b?.thumb || b?.data;
        if (id && src && src.length < 80_000) photos[id] = src;
      }
      const payload = buildShowcasePayload(w, { models: store.all('models'), variants: store.all('variants'), groups: store.all('catalogGroups'), outlets: activeOutlets(store, today()) }, {
        modelIds: form.modelIds, showPrices: form.showPrices, customRequests: form.customRequests, tagline: form.tagline, about: form.about,
        links: { instagram: form.instagram || undefined, website: form.website || undefined },
        photos,
      });
      const r = await fetch('/api/publications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'showcase', refId: 'vitrine', slug, payload }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!r.ok) throw new Error(j.error ?? 'Publication impossible.');
      const modelPrints = showcaseModelPrints(store.all('models'), store.all('variants'), { modelIds: form.modelIds, showPrices: form.showPrices }, store.all('catalogGroups'));
      await saveWorkshop(store, { slug, showcase: { ...form, publishedAt: new Date().toISOString(), url: j.url, modelPrints } });
      toast.success('Vitrine publiée.', { description: j.url });
    } catch (e) {
      toast.error((e as Error).message || 'Publication impossible. Vérifiez votre connexion.');
    } finally { setBusy(''); }
  };
  const unpublish = async () => {
    const ok = await confirmDialog({ title: 'Retirer votre vitrine ?', description: 'La page publique ne s’affichera plus : le lien partagé (Instagram, cartes de visite…) mènera à une page vide. Vos réglages restent ; vous pourrez republier.', confirmLabel: 'Retirer la vitrine' });
    if (!ok) return;
    setBusy('del');
    try {
      const r = await fetch('/api/publications?kind=showcase&refId=vitrine', { method: 'DELETE' });
      if (!r.ok) throw new Error();
      await saveWorkshop(db(), { showcase: { ...form, publishedAt: undefined, url: undefined, modelPrints: undefined } });
      toast.success('Vitrine retirée.');
    } catch { toast.error('Retrait impossible pour le moment.'); } finally { setBusy(''); }
  };

  return (
    <Card>
      <CardHeader title="Contenu de la vitrine" icon={<Store />} description="Une page publique sobre, à vos couleurs : vos modèles choisis, où vous trouver (boutiques en dépôt, salons à venir) et un formulaire de demande de sur-mesure. Rien d’autre ne quitte votre atelier : ni prix pro, ni stock, ni clients, ni adresse." />
      <CardBody className="space-y-4 text-[14px]">
        {s.publishedAt && s.url ? (
          <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 border px-3 py-2 text-[13px]', dirtyForm || changedModels ? 'border-warning/40 bg-warning-soft/50' : 'border-success/30 bg-success/5')}>
            <p className="min-w-[min(100%,14rem)] flex-1">
              En ligne depuis le {new Date(s.publishedAt).toLocaleDateString('fr-FR')} : <a href={s.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium underline">{s.url.replace(/^https?:\/\//, '')} <ExternalLink className="size-3.5" /></a>
              {(dirtyForm || changedModels > 0) && <span className="block font-medium">{dirtyForm ? 'Modifications non publiées.' : `${changedModels} modèle${changedModels > 1 ? 's' : ''} modifié${changedModels > 1 ? 's' : ''} depuis la publication.`} Republiez pour mettre la page à jour.</span>}
            </p>
            {(dirtyForm || changedModels > 0) && <Button size="sm" disabled={!!busy} onClick={publish}>{busy === 'pub' && <Loader2 className="animate-spin" />} Republier</Button>}
            <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(s.url!); toast.success('Lien copié'); }}><Copy /> Copier le lien</Button>
          </div>
        ) : (
          <p className="border bg-muted/40 px-3 py-2 text-[13px]">Pas encore publiée : choisissez une adresse et vos modèles, puis « Publier ma vitrine ».</p>
        )}
        <Field label="Adresse de la vitrine" hint="orfesync.fr/a/…"><Input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} className="font-mono" /></Field>
        <Field label="Phrase d’accroche"><Input value={form.tagline ?? ''} maxLength={140} onChange={(e) => set({ tagline: e.target.value })} placeholder="Bijoux en argent recyclé, faits main à Rennes" /></Field>
        <Field label="Présentation"><Textarea rows={4} value={form.about ?? ''} maxLength={2000} onChange={(e) => set({ about: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Instagram (lien)"><Input value={form.instagram ?? ''} onChange={(e) => set({ instagram: e.target.value })} placeholder="https://instagram.com/…" /></Field>
          <Field label="Site ou e-shop (lien)"><Input value={form.website ?? ''} onChange={(e) => set({ website: e.target.value })} placeholder="https://…" /></Field>
        </div>
        <Checkbox checked={form.showPrices} onChange={(e) => set({ showPrices: e.target.checked })} label="Afficher les prix publics (« à partir de »)" />
        <Checkbox checked={form.customRequests} onChange={(e) => set({ customRequests: e.target.checked })} label="Accepter les demandes de sur-mesure (reçues par e-mail)" />
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="flex-1 font-medium">Modèles montrés ({form.modelIds.length} / {list.length})</p>
            {list.length > 1 && (
              shownModels.every((m) => form.modelIds.includes(m.id))
                ? <Button size="sm" variant="ghost" onClick={() => set({ modelIds: form.modelIds.filter((id) => !shownModels.some((m) => m.id === id)) })}>Tout décocher</Button>
                : <Button size="sm" variant="outline" onClick={() => set({ modelIds: [...new Set([...form.modelIds, ...shownModels.map((m) => m.id)])] })}>Tout cocher{mq ? ` (${shownModels.length})` : ''}</Button>
            )}
          </div>
          {list.length > 10 && <SearchInput value={mq} onChange={setMq} placeholder="Chercher un modèle ou une collection…" className="mb-2" />}
          {list.length === 0 ? <p className="text-[13px] text-muted-foreground">Créez d’abord vos modèles dans <Link href="/modeles" className="underline">Modèles</Link>.</p> : shownModels.length === 0 ? <p className="text-[13px] text-muted-foreground">Aucun modèle ne correspond.</p> : (
            <div className="grid max-h-80 gap-1.5 overflow-auto sm:grid-cols-2">
              {shownModels.map((m) => (
                <label key={m.id} className="flex cursor-pointer items-center gap-2 border px-2 py-1.5 text-[13px] hover:bg-muted pointer-coarse:min-h-11">
                  <input type="checkbox" checked={form.modelIds.includes(m.id)} onChange={() => toggle(m.id)} />
                  {m.photoBlobIds[0] ? <BlobImage id={m.photoBlobIds[0]} className="size-8 object-cover" thumb /> : <span className="size-8 bg-muted" />}
                  <span className="min-w-0 flex-1 truncate">{m.name}{m.collection ? <span className="text-muted-foreground"> · {m.collection}</span> : null}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!!busy} onClick={publish}>{busy === 'pub' && <Loader2 className="animate-spin" />} {s.publishedAt ? 'Mettre à jour la vitrine' : 'Publier ma vitrine'}</Button>
          {s.publishedAt && <Button variant="ghost" disabled={!!busy} onClick={unpublish}>{busy === 'del' && <Loader2 className="animate-spin" />} Retirer</Button>}
        </div>
        <p className="text-[12px] text-muted-foreground">La vitrine ne se met pas à jour toute seule : republiez après avoir changé vos modèles, vos prix ou vos dépôts.</p>
      </CardBody>
    </Card>
  );
}
