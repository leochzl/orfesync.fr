'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ArrowDownToLine, ArrowUpFromLine, Check, ChevronDown, ExternalLink, FileUp, Globe, Search, ShoppingCart, Store } from 'lucide-react';
import { toast } from 'sonner';
import type { EshopPlatform } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { ESHOP_STATE_LABEL, eshopModels, eshopSales, saveEshop, setOnline, type EshopState } from '@/lib/domain/eshop';
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Switch } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { useImportWizard } from '@/features/import/store';
import { PLATFORM_GUIDE, PLATFORM_LABEL, exportForEshop } from '@/features/import/eshop';
import { cn, fmtDate, money } from '@/lib/utils';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
const since = (iso?: string) => (iso ? `il y a ${formatDistanceToNowStrict(new Date(iso), { locale: fr })}` : 'jamais');
const PLATFORMS: { id: EshopPlatform; hint: string }[] = [
  { id: 'squarespace', hint: 'Site avec boutique (Commerce)' },
  { id: 'shopify', hint: 'Boutique Shopify' },
  { id: 'etsy', hint: 'Boutique sur Etsy' },
];

/**
 * Boutique en ligne : un seul endroit pour tout (docs/11_ESHOP.md).
 * 1. les ventes en ligne entrent (stock, livre de police, recettes) ; 2. les produits choisis partent vers la boutique.
 */
export function EshopPage() {
  const w = useWorkshop();
  const platform = w.eshop?.platform;
  if (!w.eshop?.enabled) return <Disabled />;
  if (!platform) return <Setup />;
  return <Dashboard platform={platform} />;
}

function Disabled() {
  return (
    <div className="space-y-5">
      <PageHeader title="Boutique en ligne" />
      <Card>
        <EmptyState icon={<ShoppingCart />} title="Vous vendez aussi en ligne ?"
          description="Squarespace, Shopify ou Etsy : vos ventes en ligne sortent du stock et entrent dans votre compta, et votre boutique affiche les pièces vraiment disponibles."
          action={<Button onClick={() => void saveEshop(db(), { enabled: true })}>Activer la boutique en ligne</Button>} />
      </Card>
    </div>
  );
}

// =================================================================== première fois
function Setup() {
  const w = useWorkshop();
  const [pick, setPick] = useState<EshopPlatform | undefined>(w.eshop?.platform);
  const [url, setUrl] = useState(w.eshop?.url ?? '');
  const open = useImportWizard((s) => s.openWizard);
  const models = useTable('models').filter((m) => !m.deletedAt && !m.archived);
  const choose = async (go: 'url' | 'file' | 'skip') => {
    if (!pick) return;
    await saveEshop(db(), { platform: pick, ...(url.trim() ? { url: url.trim() } : {}) });
    if (go === 'url') open({ entity: 'catalog', mode: 'shop' });
    if (go === 'file') open({ entity: 'catalog', mode: 'file' });
  };
  const guide = pick ? PLATFORM_GUIDE[pick] : undefined;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Boutique en ligne" description="Deux minutes pour relier votre boutique. Aucun mot de passe : tout passe par des fichiers que vous gardez en main." />
      <Card>
        <CardHeader title="1. Où vendez-vous en ligne ?" />
        <CardBody className="grid gap-2 sm:grid-cols-3">
          {PLATFORMS.map((p) => (
            <button key={p.id} type="button" aria-pressed={pick === p.id} onClick={() => setPick(p.id)}
              className={cn('flex items-start gap-3 border p-3 text-left', pick === p.id ? 'border-primary bg-primary-soft' : 'hover:bg-muted')}>
              <Store className="mt-0.5 size-5 shrink-0 text-primary" />
              <span><span className="block text-[15px] font-medium">{PLATFORM_LABEL[p.id]}</span><span className="text-[12.5px] text-muted-foreground">{p.hint}</span></span>
              {pick === p.id && <Check className="ml-auto size-4 text-primary" />}
            </button>
          ))}
        </CardBody>
      </Card>
      {pick && guide && (
        <Card>
          <CardHeader title="2. Votre catalogue" description="Modèles, déclinaisons, prix et pièces en stock arrivent dans OrfèSync, déjà liés à la boutique." />
          <CardBody className="space-y-4">
            {guide.readsUrl && (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void choose('url'); }}>
                <Input className="min-w-64 flex-1" type="url" inputMode="url" placeholder={pick === 'shopify' ? 'https://votre-boutique.myshopify.com' : 'https://votre-site.fr/shop'} value={url} onChange={(e) => setUrl(e.target.value)} />
                <Button type="submit" disabled={!url.trim()}><Globe /> Lire ma boutique</Button>
              </form>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={guide.readsUrl ? 'outline' : 'default'} onClick={() => void choose('file')}><FileUp /> Importer l’export {PLATFORM_LABEL[pick]}</Button>
              {models.length > 0 && <Button variant="ghost" onClick={() => void choose('skip')}>Mon catalogue est déjà dans OrfèSync</Button>}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-muted-foreground">{guide.catalog.map((t) => <li key={t}>{t}</li>)}</ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

// =================================================================== tableau de bord
function Dashboard({ platform }: { platform: EshopPlatform }) {
  const w = useWorkshop();
  const models = useTable('models');
  const variants = useTable('variants');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const salesAll = useTable('posSales');
  const open = useImportWizard((s) => s.openWizard);
  const rows = useMemo(() => eshopModels(db()), [models, variants, pieces, movements, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const sales = useMemo(() => eshopSales(salesAll), [salesAll]);
  const guide = PLATFORM_GUIDE[platform];
  const online = rows.filter((r) => r.state !== 'offline');
  const toSend = online.filter((r) => r.state === 'new' || r.state === 'changed');
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = sales.filter((s) => new Date(s.at).toLocaleDateString('sv-SE').startsWith(month)).reduce((n, s) => n + s.totalCents, 0);
  const [tab, setTab] = useState(online.length ? 'produits' : 'produits');

  const send = async () => {
    const n = await exportForEshop(platform, w);
    if (!n) toast.info('Aucun produit en ligne : activez d’abord les modèles à vendre sur la boutique.');
    else toast.success(`${plural(n, 'déclinaison', 'déclinaisons')} dans le fichier. ${platform === 'etsy' ? 'Reportez les quantités sur Etsy.' : `Importez-le dans ${PLATFORM_LABEL[platform]}.`}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Boutique en ligne"
        description={<span className="inline-flex flex-wrap items-center gap-2"><Badge tone="primary">{PLATFORM_LABEL[platform]}</Badge>{w.eshop?.url && <a href={/^https?:/.test(w.eshop.url) ? w.eshop.url : `https://${w.eshop.url}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">{w.eshop.url.replace(/^https?:\/\//, '')} <ExternalLink className="size-3.5" /></a>}</span>}
        actions={<Button variant="ghost" onClick={() => void saveEshop(db(), { platform: undefined })}>Changer de plateforme</Button>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <StepCard n={1} icon={<ArrowDownToLine />} title="Ventes en ligne → OrfèSync" status={`Dernier import : ${since(w.eshop?.ordersImportedAt)}`}
          text="Chaque commande devient une vente : la pièce sort du stock, le livre de police et la compta sont à jour."
          action={<Button onClick={() => open({ entity: 'eshopOrders', mode: 'file' })}><FileUp /> Importer les commandes</Button>}
          help={guide.orders} />
        <StepCard n={2} icon={<ArrowUpFromLine />} title={`OrfèSync → ${PLATFORM_LABEL[platform]}`}
          status={online.length ? `${plural(online.length, 'modèle en ligne', 'modèles en ligne')} · ${toSend.length ? plural(toSend.length, 'à envoyer', 'à envoyer') : 'tout est à jour'} · dernier envoi : ${since(w.eshop?.productsExportedAt)}` : 'Aucun modèle en ligne pour l’instant'}
          text="Prix et pièces disponibles à l’atelier (pas celles en dépôt, au salon ou réservées)."
          tone={toSend.length ? 'warning' : undefined}
          action={<Button variant={toSend.length ? 'default' : 'outline'} disabled={!online.length} onClick={() => void send()}><ArrowUpFromLine /> {guide.sendLabel}</Button>}
          help={guide.send} />
      </div>
      <p className="text-[12.5px] text-muted-foreground">Le bon rythme : une fois par semaine, et après chaque salon : d’abord 1, puis 2. Entre deux, une pièce vendue ailleurs peut rester affichée sur la boutique.</p>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="produits">Produits ({online.length}/{rows.length})</TabsTrigger>
          <TabsTrigger value="ventes">Ventes en ligne ({sales.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="produits" className="pt-3"><Products rows={rows} /></TabsContent>
        <TabsContent value="ventes" className="pt-3">
          <Card>
            {sales.length === 0 ? (
              <EmptyState icon={<ShoppingCart />} title="Aucune vente en ligne importée" description="Importez l’export des commandes de votre boutique : chaque commande payée devient une vente." />
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3 text-[13.5px]">
                  <span>Ce mois-ci : <span className="font-mono font-medium">{money(monthTotal)}</span>, compté dans vos recettes.</span>
                  <Link href="/compta" className="text-primary hover:underline">Voir Ma compta</Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[13.5px]">
                    <thead className="text-left text-[12px] text-muted-foreground"><tr><th className="px-5 py-2 font-medium">Date</th><th className="px-2 font-medium">Commande</th><th className="px-2 font-medium">Client</th><th className="px-2 font-medium">Articles</th><th className="px-5 text-right font-medium">Montant</th></tr></thead>
                    <tbody className="divide-y">
                      {sales.map((s) => (
                        <tr key={s.id}>
                          <td className="whitespace-nowrap px-5 py-2">{fmtDate(s.at)}</td>
                          <td className="px-2 font-mono">#{s.externalRef}</td>
                          <td className="px-2">{s.buyerName ?? '—'}</td>
                          <td className="px-2">{s.lines.length}</td>
                          <td className="px-5 text-right font-mono">{money(s.totalCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StepCard({ n, icon, title, status, text, action, help, tone }: { n: number; icon: React.ReactNode; title: string; status: string; text: string; action: React.ReactNode; help: string[]; tone?: 'warning' }) {
  return (
    <Card className="flex flex-col">
      <CardBody className="flex flex-1 flex-col gap-3 pt-5">
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center bg-primary-soft font-mono text-[14px] font-semibold text-primary">{n}</span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[15.5px] font-semibold [&_svg]:size-4 [&_svg]:text-primary">{icon}{title}</p>
            <p className={cn('text-[13px]', tone === 'warning' ? 'font-medium text-warning' : 'text-muted-foreground')}>{status}</p>
          </div>
        </div>
        <p className="flex-1 text-[13.5px]">{text}</p>
        <div className="flex flex-wrap items-center gap-2">{action}</div>
        <details className="group text-[12.5px] text-muted-foreground">
          <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-foreground"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" /> Où cliquer ?</summary>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5">{help.map((h) => <li key={h}>{h}</li>)}</ol>
        </details>
      </CardBody>
    </Card>
  );
}

// =================================================================== produits
const FILTERS: { id: 'all' | EshopState | 'online'; label: string }[] = [
  { id: 'online', label: 'En ligne' },
  { id: 'new', label: 'À ajouter' },
  { id: 'changed', label: 'À mettre à jour' },
  { id: 'offline', label: 'Hors ligne' },
  { id: 'all', label: 'Tous' },
];
const STATE_TONE: Record<EshopState, 'neutral' | 'primary' | 'warning' | 'success'> = { offline: 'neutral', new: 'primary', changed: 'warning', synced: 'success' };

function Products({ rows }: { rows: ReturnType<typeof eshopModels> }) {
  const hasOnline = rows.some((r) => r.state !== 'offline');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>(hasOnline ? 'online' : 'all');
  const [q, setQ] = useState('');
  const shown = rows.filter((r) => (filter === 'all' || (filter === 'online' ? r.state !== 'offline' : r.state === filter)) && (!q || `${r.model.name} ${r.model.collection ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const count = (id: (typeof FILTERS)[number]['id']) => rows.filter((r) => id === 'all' || (id === 'online' ? r.state !== 'offline' : r.state === id)).length;
  const toggle = (ids: string[], v: boolean) => void setOnline(db(), ids, v).catch((e) => toast.error((e as Error).message));
  if (!rows.length) return <Card><EmptyState icon={<Store />} title="Aucun modèle" description="Importez le catalogue de votre boutique, ou créez vos modèles." action={<Button asChild variant="outline"><Link href="/modeles">Mes modèles</Link></Button>} /></Card>;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Rechercher un modèle" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={cn('border px-2.5 py-1 text-[12.5px]', filter === f.id ? 'border-primary bg-primary-soft font-medium' : 'text-muted-foreground hover:bg-muted')}>
              {f.label} <span className="font-mono">{count(f.id)}</span>
            </button>
          ))}
        </div>
      </div>
      {shown.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-4 py-2 text-[12.5px]">
          <span className="text-muted-foreground">{plural(shown.length, 'modèle affiché', 'modèles affichés')} :</span>
          <button type="button" className="text-primary hover:underline" onClick={() => toggle(shown.map((r) => r.model.id), true)}>tout mettre en ligne</button>
          <button type="button" className="text-primary hover:underline" onClick={() => toggle(shown.map((r) => r.model.id), false)}>tout retirer</button>
        </div>
      )}
      <ul className="divide-y">
        {shown.map((r) => (
          <li key={r.model.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
            <Switch checked={!!r.model.online} onCheckedChange={(v) => toggle([r.model.id], v)} label={<span className="sr-only">En ligne</span>} />
            <Link href={`/modeles/fiche?id=${r.model.id}`} className="min-w-0 flex-1 hover:underline">
              <span className="block truncate font-medium">{r.model.name}</span>
              <span className="text-[12.5px] text-muted-foreground">{[r.model.collection, r.variants.length > 1 ? plural(r.variants.length, 'déclinaison', 'déclinaisons') : null].filter(Boolean).join(' · ') || ' '}</span>
            </Link>
            <span className="w-24 text-right font-mono text-[13px]">{r.minPrice === r.maxPrice ? money(r.minPrice) : `${money(r.minPrice)}+`}</span>
            <span className={cn('w-24 text-right text-[13px]', r.stock ? '' : 'text-muted-foreground')}>{r.stock ? plural(r.stock, 'dispo', 'dispo') : 'épuisé'}</span>
            <span className="w-32 text-right"><Badge tone={STATE_TONE[r.state]}>{ESHOP_STATE_LABEL[r.state]}</Badge></span>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="px-4 py-6 text-center text-[13.5px] text-muted-foreground">Aucun modèle dans ce filtre.</p>}
    </Card>
  );
}
