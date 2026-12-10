'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import {
  AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Coins, FilePlus2, FileText, Gem, Gift, Globe, Hammer, PackageCheck, Receipt,
  ScanLine, ShoppingBag, Sparkles, Store, Tent, Wallet,
} from 'lucide-react';
import { METAL_LABEL, type PreciousMetal } from '@orfesync/metals';
import { stockAlerts } from '@orfesync/stock';
import { periodsFor } from '@orfesync/finance';
import { activeDeclarations } from '@orfesync/consignment';
import { formatGrams } from '@orfesync/metals';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { recettes } from '@/lib/domain/accounting';
import { pieceStates } from '@/lib/domain/pieces';
import { hiddenModules, workshopName } from '@/lib/domain/workshop';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtDate, money, moneyRound, today as localToday } from '@/lib/utils';

const addDays = (iso: string, n: number) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

type Tone = 'danger' | 'warning' | 'info';
interface Todo { key: string; tone: Tone; icon: React.ReactNode; title: string; sub?: string; href: string; when?: string; rank: number }

/**
 * Ma journée (docs/4_UI_UX.md §5.2, revue docs/9_PROPAGATION.md §2) :
 * actions rapides, repères du mois, une seule liste « À faire » triée par urgence, puis l'activité (boutiques, salon, commandes, cours).
 */
export default function Today() {
  const w = useWorkshop();
  const hidden = hiddenModules(w);
  const today = localToday();
  const orders = useTable('orders');
  const clients = useTable('clients');
  const consignments = useTable('consignments');
  const invoices = useTable('invoices');
  const posSales = useTable('posSales');
  const fairs = useTable('fairs');
  const materials = useTable('materials');
  const movements = useTable('movements');
  const pieces = useTable('pieces');
  const locations = useTable('locations');
  const { byMetal } = useMetalPrices();
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, [c.firstName, c.name].filter(Boolean).join(' ')])), [clients]);
  const pieceById = useMemo(() => new Map(pieces.map((p) => [p.id, p])), [pieces]);
  const liveMoves = useMemo(() => movements.filter((m) => !m.deletedAt), [movements]);

  // ------------------------------------------------------------ repères du mois
  const month = today.slice(0, 7);
  const prevMonth = useMemo(() => {
    const d = new Date(`${month}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  }, [month]);
  const kpi = useMemo(() => {
    const years = [...new Set([month.slice(0, 4), prevMonth.slice(0, 4)])].map(Number);
    const rows = years.flatMap((y) => recettes(db(), y, w).rows);
    const sum = (m: string, upToDay = '31') => rows.filter((r) => r.date.startsWith(m) && r.date.slice(8, 10) <= upToDay).reduce((n, r) => n + r.amountCents, 0);
    const reversed = new Set(liveMoves.map((m) => m.reverses).filter(Boolean));
    const soldThisMonth = liveMoves.filter((m) => m.nature === 'sale' && m.pieceId && !m.reverses && !reversed.has(m.id) && m.at.slice(0, 7) === month).length;
    const states = pieceStates(liveMoves, pieces.filter((p) => !p.deletedAt), locations);
    let atWorkshop = 0;
    let onDeposit = 0;
    let depositValue = 0;
    for (const [id, s] of states) {
      if (!s.inStock) continue;
      if (s.status === 'workshop' || s.status === 'reserved') atWorkshop += s.qty;
      else if (s.status === 'consigned') {
        onDeposit += s.qty;
        depositValue += (pieceById.get(id)?.pricePublicCents ?? 0) * s.qty;
      }
    }
    // Comparaison à date : du 1er au même jour du mois précédent (pas « 0 € ▼ 100 % » le 2 du mois).
    return { cash: sum(month), cashPrev: sum(prevMonth), cashPrevToDate: sum(prevMonth, today.slice(8, 10)), soldThisMonth, atWorkshop, onDeposit, depositValue };
    // `invoices` et `posSales` : recettes() lit le store, on recalcule quand ils changent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, posSales, liveMoves, pieces, locations, month, prevMonth, today, w.vatRegime, pieceById]);

  // ------------------------------------------------------------ à faire
  const alerts = useMemo(() => stockAlerts(materials.filter((m) => !m.deletedAt && !m.archived), liveMoves), [materials, liveMoves]);
  const urssaf = useMemo(() => {
    if (w.statut !== 'micro') return null;
    const y = Number(today.slice(0, 4));
    const periods = [...periodsFor(y - 1, w.urssafFrequency), ...periodsFor(y, w.urssafFrequency)];
    const p = periods.find((x) => x.to < today && x.deadline >= today);
    if (!p) return null;
    const daysLeft = daysBetween(today, p.deadline);
    return daysLeft <= 31 ? { ...p, daysLeft } : null;
  }, [w.statut, w.urssafFrequency, today]);

  const todos = useMemo(() => {
    const out: Todo[] = [];
    const live = <T extends { deletedAt?: string }>(xs: T[]) => xs.filter((x) => !x.deletedAt);
    for (const i of live(invoices)) {
      if (i.kind === 'invoice' && i.status === 'issued' && i.dueAt && i.dueAt < today) {
        out.push({ key: `inv-${i.id}`, tone: 'danger', icon: <Receipt />, title: `Relancer ${i.clientSnapshot?.name ?? 'le client'}`, sub: `Facture ${i.number} impayée`, href: `/factures/fiche?id=${i.id}`, when: `depuis le ${fmtDate(i.dueAt, 'd MMM')}`, rank: 0 });
      }
    }
    if (!hidden.has('confies')) {
      for (const c of live(consignments)) {
        if (c.status !== 'active') continue;
        const shop = clientName.get(c.shopId) ?? 'la boutique';
        if (c.dueDate <= addDays(today, 14)) {
          const late = c.dueDate < today;
          out.push({ key: `dep-${c.id}`, tone: late ? 'danger' : 'warning', icon: <Store />, title: late ? `Récupérer le dépôt chez ${shop}` : `Préparer le retour de ${shop}`, sub: `Dépôt ${c.number} · ${c.pieces.length - c.returnedIds.length} pièce(s)`, href: `/confies/depot?id=${c.id}`, when: late ? `échu le ${fmtDate(c.dueDate, 'd MMM')}` : `le ${fmtDate(c.dueDate, 'd MMM')}`, rank: late ? 1 : 3 });
        } else if (!c.portalPublished) {
          out.push({ key: `portal-${c.id}`, tone: 'info', icon: <Globe />, title: `Envoyer le portail à ${shop}`, sub: 'La boutique déclarera ses ventes elle-même, sans tableau à remplir.', href: `/confies/depot?id=${c.id}`, rank: 6 });
        }
      }
    }
    if (!hidden.has('commandes')) {
      for (const o of live(orders)) {
        if (o.status === 'ready') out.push({ key: `ord-${o.id}`, tone: 'warning', icon: <PackageCheck />, title: `Livrer « ${o.title} »`, sub: `${clientName.get(o.clientId) ?? ''} · prête`, href: `/commandes/fiche?id=${o.id}`, rank: 2 });
        else if (o.status === 'open' && o.dueDate && o.dueDate < today) out.push({ key: `ord-${o.id}`, tone: 'danger', icon: <ClipboardList />, title: `En retard : ${o.title}`, sub: clientName.get(o.clientId), href: `/commandes/fiche?id=${o.id}`, when: `prévue le ${fmtDate(o.dueDate, 'd MMM')}`, rank: 1 });
      }
      const answered = new Set(live(invoices).map((i) => i.quoteId).filter(Boolean));
      for (const q of live(invoices)) {
        if (q.kind === 'quote' && q.status === 'issued' && q.issuedAt && q.issuedAt <= addDays(today, -7) && !answered.has(q.id)) {
          out.push({ key: `quote-${q.id}`, tone: 'info', icon: <FileText />, title: `Devis sans réponse : ${q.clientSnapshot?.name ?? ''}`, sub: `${q.number} · envoyé il y a ${daysBetween(q.issuedAt, today)} j`, href: `/factures/fiche?id=${q.id}`, rank: 5 });
        }
      }
    }
    for (const a of alerts) {
      const m = materials.find((x) => x.id === a.materialId);
      out.push({ key: `mat-${a.materialId}`, tone: 'warning', icon: <Gem />, title: `Racheter ${m?.name ?? 'une matière'}`, sub: `Reste ${m?.unit === 'mg' ? formatGrams(a.qty) : a.qty}, sous le seuil`, href: `/matieres/fiche?id=${a.materialId}`, rank: 4 });
    }
    if (!hidden.has('compta') && urssaf) {
      out.push({ key: 'urssaf', tone: urssaf.daysLeft <= 7 ? 'danger' : 'warning', icon: <CalendarClock />, title: `Déclarer ${urssaf.label} à l’URSSAF`, sub: 'Le montant est prêt dans Ma compta.', href: '/compta?onglet=urssaf', when: `avant le ${fmtDate(urssaf.deadline, 'd MMM')}`, rank: urssaf.daysLeft <= 7 ? 1 : 4 });
    }
    if (w.preciousMetals) {
      const stale = (['au', 'ag'] as PreciousMetal[]).map((m) => byMetal[m]).filter((r) => r && r.source === 'saisie manuelle' && daysBetween(r.date, today) > 3);
      if (stale.length) out.push({ key: 'prices', tone: 'info', icon: <Coins />, title: 'Mettre à jour les cours', sub: `Saisis le ${fmtDate(stale[0]!.date, 'd MMM')} : les prix de rachat suggérés en dépendent.`, href: '/reglages?onglet=prix', rank: 7 });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }, [invoices, consignments, orders, alerts, materials, urssaf, hidden, clientName, today, w.preciousMetals, byMetal]);

  // ------------------------------------------------------------ activité
  const shopSales = useMemo(() => {
    const since = addDays(today, -14);
    return consignments
      .filter((c) => !c.deletedAt)
      .flatMap((c) => activeDeclarations(c.declarations).filter((d) => d.at.slice(0, 10) >= since).map((d) => ({ c, d, piece: pieceById.get(d.pieceId) })))
      .sort((a, b) => b.d.at.localeCompare(a.d.at))
      .slice(0, 5);
  }, [consignments, pieceById, today]);
  const openOrders = useMemo(() => orders.filter((o) => !o.deletedAt && o.status === 'open').sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 4), [orders]);
  const nextFair = useMemo(() => fairs.filter((f) => !f.deletedAt && f.status !== 'closed' && f.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0], [fairs, today]);
  const fairPacked = useMemo(() => {
    if (!nextFair) return 0;
    return liveMoves.filter((m) => m.pieceId && m.toLocationId === nextFair.locationId).length;
  }, [nextFair, liveMoves]);
  const metals = (['au', 'ag', 'pt'] as PreciousMetal[]).filter((m) => byMetal[m]);

  const first = w.ownerFirstName?.trim();
  const hour = new Date().getHours();
  const urgent = todos.filter((t) => t.tone === 'danger').length;
  const showcaseLive = Boolean(w.showcase?.publishedAt);

  const actions: { href: string; label: string; icon: React.ReactNode; show: boolean }[] = [
    { href: '/salons/caisse', label: 'Vendre', icon: <Wallet />, show: true },
    { href: '/achats/nouveau?type=particulier', label: 'Racheter de l’or', icon: <ShoppingBag />, show: w.preciousMetals },
    { href: '/fabrication/lot', label: 'Lancer un lot', icon: <Hammer />, show: true },
    { href: '/commandes/fiche?nouveau=1', label: 'Commande', icon: <ClipboardList />, show: !hidden.has('commandes') },
    { href: '/confies/depot?nouveau=1', label: 'Dépôt', icon: <Store />, show: !hidden.has('confies') },
    { href: '/factures/fiche?nouveau=1', label: 'Devis ou facture', icon: <FilePlus2 />, show: true },
    { href: '/scanner', label: 'Scanner', icon: <ScanLine />, show: true },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="display text-[28px] sm:text-[34px]">{hour < 18 ? 'Bonjour' : 'Bonsoir'}{first ? ` ${first}` : `, ${workshopName(w)}`}</h1>
        <p className="mt-0.5 text-[13.5px] text-muted-foreground">
          {(() => { const d = fmtDate(today, 'EEEE d MMMM'); return d.charAt(0).toUpperCase() + d.slice(1); })()}
          {' · '}
          {todos.length === 0 ? 'rien d’urgent aujourd’hui' : urgent ? `${urgent} chose${urgent > 1 ? 's' : ''} urgente${urgent > 1 ? 's' : ''}, ${todos.length} au total` : `${todos.length} chose${todos.length > 1 ? 's' : ''} à faire`}
        </p>
      </header>

      {/* Actions rapides : défilent sur téléphone, tiennent sur une ligne au bureau. */}
      <nav aria-label="Actions rapides" className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        <div className="flex w-max gap-2 md:w-auto md:flex-wrap">
          {actions.filter((a) => a.show).map((a) => (
            <Link key={a.href} href={a.href} className="flex h-11 items-center gap-2 border bg-surface px-3.5 text-[13.5px] font-medium shadow-sheet hover:border-lav-300 hover:bg-lav-50 [&_svg]:size-4 [&_svg]:text-lav-600">
              {a.icon}{a.label}
            </Link>
          ))}
        </div>
      </nav>

      {/* Repères du mois */}
      <section aria-label={`Repères de ${MONTHS[Number(month.slice(5, 7)) - 1]}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={`Encaissé en ${MONTHS[Number(month.slice(5, 7)) - 1]}`} value={moneyRound(kpi.cash)} hint={kpi.cashPrev ? `${MONTHS[Number(prevMonth.slice(5, 7)) - 1]} entier : ${moneyRound(kpi.cashPrev)}` : undefined} delta={kpi.cashPrevToDate && kpi.cash ? Math.round(((kpi.cash - kpi.cashPrevToDate) / kpi.cashPrevToDate) * 100) : undefined} href="/compta" />
        <Kpi label="Pièces vendues ce mois" value={String(kpi.soldThisMonth)} href="/pieces" />
        <Kpi label="Pièces à l’atelier" value={String(kpi.atWorkshop)} hint="prêtes à vendre ou réservées" href="/pieces" />
        {!hidden.has('confies') ? <Kpi label="En dépôt en boutique" value={String(kpi.onDeposit)} hint={kpi.onDeposit ? `${moneyRound(kpi.depositValue)} au prix public` : 'aucune pièce confiée'} href="/confies" /> : null}
      </section>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Colonne principale : à faire */}
        <Card className="min-w-0">
          <CardHeader title="À faire" icon={<CheckCircle2 />} description={todos.length ? 'Le plus urgent en premier.' : undefined} />
          {todos.length ? (
            <CardBody className="divide-y p-0">
              {todos.slice(0, 9).map((t) => (
                <Link key={t.key} href={t.href} className="group flex min-w-0 items-center gap-3 px-5 py-3 hover:bg-muted/60">
                  <span className={cn('grid size-8 shrink-0 place-items-center border [&_svg]:size-4', t.tone === 'danger' ? 'border-danger/25 bg-danger-soft text-danger' : t.tone === 'warning' ? 'border-warning/30 bg-warning-soft text-[oklch(0.5_0.12_65)]' : 'border-lav-200 bg-lav-50 text-lav-600')}>{t.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.title}</span>
                    {t.sub ? <span className="block truncate text-[12.5px] text-muted-foreground">{t.sub}</span> : null}
                    {t.when ? <span className={cn('block text-[12px] sm:hidden', t.tone === 'danger' ? 'font-medium text-danger' : 'text-muted-foreground')}>{t.when}</span> : null}
                  </span>
                  {t.when ? <span className={cn('hidden shrink-0 text-right text-[12px] sm:block', t.tone === 'danger' ? 'font-medium text-danger' : 'text-muted-foreground')}>{t.when}</span> : null}
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                </Link>
              ))}
              {todos.length > 9 ? <p className="px-5 py-2.5 text-[12.5px] text-muted-foreground">Et {todos.length - 9} autre(s)…</p> : null}
            </CardBody>
          ) : (
            <CardBody>
              <p className="flex items-center gap-2 text-[14px]"><Sparkles className="size-4 text-lav-600" /> Tout est à jour. Belle journée à l’établi.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!showcaseLive && <Button asChild size="sm" variant="outline"><Link href="/vitrine"><Globe /> Publier ma vitrine</Link></Button>}
                <Button asChild size="sm" variant="outline"><Link href="/reglages?onglet=parrainage"><Gift /> Faire découvrir OrfèSync</Link></Button>
              </div>
            </CardBody>
          )}
        </Card>

        {/* Colonne activité */}
        <div className="min-w-0 space-y-5">
          {!hidden.has('confies') && shopSales.length > 0 && (
            <Card>
              <CardHeader title="Vendu en boutique" icon={<Store />} description="Déclaré par les boutiques ces 14 derniers jours." />
              <CardBody className="divide-y p-0">
                {shopSales.map(({ c, d, piece }) => (
                  <Link key={`${c.id}-${d.pieceId}`} href={`/confies/depot?id=${c.id}`} className="flex min-w-0 items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{piece?.label ?? 'Pièce'}</span>
                      <span className="block truncate text-[12.5px] text-muted-foreground">{clientName.get(c.shopId)} · {fmtDate(d.at.slice(0, 10), 'd MMM')}{d.source === 'portal' ? ' · via le portail' : ''}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[13px]">{money(c.pieces.find((p) => p.pieceId === d.pieceId)?.pricePublicCents)}</span>
                  </Link>
                ))}
              </CardBody>
            </Card>
          )}

          {!hidden.has('salons') && nextFair && (() => {
            const inDays = daysBetween(today, nextFair.startDate);
            return (
              <Card>
                <CardHeader title={nextFair.name} icon={<Tent />} description={`${inDays <= 0 ? 'En cours' : inDays === 1 ? 'Demain' : `Dans ${inDays} jours`} · ${fmtDate(nextFair.startDate, 'd MMM')}${nextFair.place ? ` · ${nextFair.place}` : ''}`} />
                <CardBody className="flex flex-wrap items-center gap-3">
                  {nextFair.status === 'planned' && fairPacked === 0 ? <Badge tone="warning">Lot à préparer</Badge> : <Badge tone="success">{fairPacked} pièce{fairPacked > 1 ? 's' : ''} dans le lot</Badge>}
                  <Button asChild size="sm" variant="outline" className="ml-auto"><Link href={`/salons/fiche?id=${nextFair.id}`}>{nextFair.status === 'planned' ? 'Préparer le lot' : 'Ouvrir'}</Link></Button>
                </CardBody>
              </Card>
            );
          })()}

          {!hidden.has('commandes') && openOrders.length > 0 && (
            <Card>
              <CardHeader title="Commandes à l’établi" icon={<ClipboardList />} action={<Button asChild size="sm" variant="ghost"><Link href="/commandes">Tout voir</Link></Button>} />
              <CardBody className="divide-y p-0">
                {openOrders.map((o) => {
                  const done = o.steps.filter((s) => s.done).length;
                  const step = o.steps.find((s) => !s.done);
                  return (
                    <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="flex min-w-0 items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{o.title}</span>
                        <span className="block truncate text-[12.5px] text-muted-foreground">{clientName.get(o.clientId)}{step ? ` · ${step.label}` : ''}</span>
                        {o.steps.length ? <span className="mt-1.5 flex gap-0.5">{o.steps.map((s, i) => <span key={i} className={cn('h-1 flex-1', i < done ? 'bg-lav-600' : 'bg-muted')} />)}</span> : null}
                      </span>
                      {o.dueDate && <span className={cn('shrink-0 text-[12.5px]', o.dueDate < today ? 'font-medium text-danger' : 'text-muted-foreground')}>{fmtDate(o.dueDate, 'd MMM')}</span>}
                    </Link>
                  );
                })}
              </CardBody>
            </Card>
          )}

          {w.preciousMetals && metals.length > 0 && (
            <Card>
              <CardHeader title="Cours du jour" icon={<Coins />} description="Gramme de métal pur, à vérifier avant un rachat." action={<Button asChild size="sm" variant="ghost"><Link href="/reglages?onglet=prix">Modifier</Link></Button>} />
              <CardBody className="divide-y p-0">
                {metals.map((m) => {
                  const r = byMetal[m]!;
                  const delta = r.previousCents ? ((r.pricePerGramCents - r.previousCents) / r.previousCents) * 100 : null;
                  const old = daysBetween(r.date, today) > 3;
                  return (
                    <div key={m} className="flex items-center gap-3 px-5 py-2.5">
                      <span className="w-16 text-[13px] text-muted-foreground">{METAL_LABEL[m]}</span>
                      <span className="font-mono text-[15px] font-semibold">{money(r.pricePerGramCents)}<span className="text-xs font-normal text-muted-foreground"> /g</span></span>
                      {delta !== null && <span className={cn('text-[12px]', delta >= 0 ? 'text-success' : 'text-danger')}>{delta >= 0 ? '+' : ''}{delta.toFixed(1).replace('.', ',')} %</span>}
                      <span className={cn('ml-auto text-right text-[11.5px]', old ? 'font-medium text-[oklch(0.5_0.12_65)]' : 'text-muted-foreground')}>{fmtDate(r.date, 'd MMM')} · {r.source}</span>
                    </div>
                  );
                })}
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {materials.length === 0 && (
        <Card>
          <CardHeader title="Pour commencer" icon={<AlertTriangle />} description="Trois gestes pour que Ma journée se remplisse toute seule." />
          <CardBody className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/matieres">Ajouter mes matières</Link></Button>
            <Button asChild variant="outline"><Link href="/modeles">Créer mon premier modèle</Link></Button>
            <Button asChild variant="outline"><Link href="/aide">Lire les guides</Link></Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, delta, href }: { label: string; value: string; hint?: string; delta?: number; href: string }) {
  return (
    <Link href={href} className="min-w-0 border bg-surface p-4 shadow-sheet hover:border-lav-300">
      <p className="truncate text-[12.5px] text-muted-foreground">{label}</p>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="display text-[26px] tabular leading-none">{value}</span>
        {delta !== undefined && Number.isFinite(delta) ? <Badge tone={delta >= 0 ? 'success' : 'danger'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} %</Badge> : null}
      </p>
      {hint ? <p className="mt-1.5 truncate text-[12px] text-muted-foreground">{hint}</p> : null}
    </Link>
  );
}
