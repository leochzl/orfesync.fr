'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRight, CalendarClock, ChevronDown, PackageSearch, Printer, CheckCircle2, ClipboardList, Coins, FilePlus2, FileText, Gem, Gift, Globe, Hammer, Landmark, PackageCheck, Receipt,
  Camera, Flame, PackagePlus, ScanLine, Send, ShoppingBag, Sparkles, Store, Tent, Truck, Wallet,
} from 'lucide-react';
import { METAL_LABEL, type PreciousMetal } from '@orfesync/metals';
import { stockAlerts } from '@orfesync/stock';
import { periodsFor } from '@orfesync/finance';
import { activeDeclarations, consignmentState } from '@orfesync/consignment';
import { consignmentTodo, type ConsignmentTodo } from '@/lib/domain/consignments';
import { formatGrams } from '@orfesync/metals';
import { db } from '@/lib/data';
import { liveBankLines } from '@/lib/domain/bank';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { recettes } from '@/lib/domain/accounting';
import { reminderDue } from '@/lib/domain/invoices';
import { MANUAL_SOURCE } from '@/lib/domain/metal-prices';
import { METAL_PRICES_HREF } from '@/features/settings/metal-prices-settings';
import { pieceStates } from '@/lib/domain/pieces';
import { needsLabel } from '@/lib/domain/labels';
import { FilterChips } from '@/components/ui/filter-chips';
import { useUrlParam } from '@/lib/url-state';
import { hiddenModules, workshopName } from '@/lib/domain/workshop';
import { isDemo } from '@/lib/demo/mode';
import { useHasSiteOffer } from '@/features/site/use-my-site';
import { SiteTodayCard, useSiteTodos } from '@/features/site/site-overview';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtDate, money, moneyRound, today as localToday } from '@/lib/utils';

const addDays = (iso: string, n: number) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

type Tone = 'danger' | 'warning' | 'info';
/** Thème d'une chose à faire : pastilles de filtre en tête de « À faire » (docs/13_ERGONOMIE.md). */
type Theme = 'atelier' | 'ventes' | 'depots' | 'compta';
const THEME_LABEL: Record<Theme, string> = { atelier: 'Atelier', ventes: 'Ventes', depots: 'Dépôts', compta: 'Compta' };
interface Todo { key: string; tone: Tone; theme: Theme; icon: React.ReactNode; title: string; sub?: string; href: string; when?: string; rank: number }
/** Repliée au-delà : le plus urgent reste visible, le reste s'ouvre d'un geste. */
const FOLDED = 6;

/**
 * Ma journée (docs/4_UI_UX.md §5.2, revue docs/9_PROPAGATION.md §2) :
 * actions rapides, repères du mois, une seule liste « À faire » triée par urgence, puis l'activité (boutiques, salon, commandes, cours).
 */
export default function Page() {
  return <Suspense><Today /></Suspense>;
}

function Today() {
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
  const bankLines = useTable('bankLines');
  const expenses = useTable('expenses');
  const meltBatches = useTable('meltBatches');
  const productionBatches = useTable('productionBatches');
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
    let toLabel = 0;
    let missing = 0;
    for (const [id, s] of states) {
      if (s.status === 'missing') missing += 1;
      const piece = pieceById.get(id);
      if (piece && needsLabel(piece, s)) toLabel += 1;
      if (!s.inStock) continue;
      if (s.status === 'workshop' || s.status === 'reserved') atWorkshop += s.qty;
      else if (s.status === 'consigned') {
        onDeposit += s.qty;
        depositValue += (pieceById.get(id)?.pricePublicCents ?? 0) * s.qty;
      }
    }
    // Comparaison à date : du 1er au même jour du mois précédent (pas « 0 € ▼ 100 % » le 2 du mois).
    return { cash: sum(month), cashPrev: sum(prevMonth), cashPrevToDate: sum(prevMonth, today.slice(8, 10)), soldThisMonth, atWorkshop, onDeposit, depositValue, toLabel, missing };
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

  const baseTodos = useMemo(() => {
    const out: Todo[] = [];
    const live = <T extends { deletedAt?: string }>(xs: T[]) => xs.filter((x) => !x.deletedAt);
    // Même règle que la fiche facture (« Relance n° … à envoyer ») : une ligne seulement quand une relance est due
    // (J+7, J+15, J+30 après l'échéance), et plus rien une fois la relance envoyée. La liste Factures, elle, dit « En retard » dès J+1.
    const liveInvoices = live(invoices);
    for (const i of liveInvoices) {
      if (i.kind !== 'invoice' && i.kind !== 'deposit') continue;
      const r = reminderDue(i, liveInvoices, w, today);
      if (!r) continue;
      out.push({ key: `inv-${i.id}`, tone: 'danger', theme: 'ventes', icon: <Receipt />, title: `Relancer ${i.clientSnapshot?.name ?? 'le client'}`, sub: `${i.kind === 'deposit' ? 'Acompte' : 'Facture'} ${i.number} · relance n° ${r.level} · reste ${money(r.balanceCents)}`, href: `/factures/fiche?id=${i.id}`, when: `${r.daysOverdue} j de retard`, rank: 0 });
    }
    if (!hidden.has('confies')) {
      // Même règle que la liste Confiés et la fiche dépôt (consignmentTodo) : échu, retour à finir, à facturer, à préparer, à signer, portail.
      const invoiceOk = new Set(live(invoices).filter((i) => i.status !== 'cancelled').map((i) => i.id));
      const TITLE: Record<ConsignmentTodo['kind'], (shop: string, n: string) => string> = {
        overdue: (shop) => `Récupérer le dépôt chez ${shop}`,
        returning: (shop) => `Terminer le retour de ${shop}`,
        to_invoice: (shop) => `Facturer le dépôt de ${shop}`,
        due_soon: (shop) => `Préparer le retour de ${shop}`,
        draft: (_shop, n) => `Faire signer le dépôt ${n}`,
        no_portal: (shop) => `Envoyer le portail à ${shop}`,
      };
      const deps: Todo[] = [];
      for (const c of live(consignments)) {
        const st = consignmentState(c, c.declarations, c.returnedIds, c.missingIds, today);
        const t = consignmentTodo(c, st, !!c.settlementInvoiceId && invoiceOk.has(c.settlementInvoiceId));
        if (!t) continue;
        const shop = clientName.get(c.shopId) ?? 'la boutique';
        const left = c.pieces.length - c.returnedIds.length;
        deps.push({
          key: `dep-${c.id}`, theme: 'depots', icon: t.kind === 'no_portal' ? <Globe /> : <Store />,
          tone: t.tone === 'danger' ? 'danger' : t.tone === 'warning' ? 'warning' : 'info',
          title: TITLE[t.kind](shop, c.number),
          sub: t.kind === 'no_portal' ? 'La boutique déclarera ses ventes elle-même, sans tableau à remplir.' : t.kind === 'to_invoice' ? `Dépôt ${c.number} clos · ${st.sold.length} vendue(s) à facturer` : `Dépôt ${c.number} · ${left} pièce(s)`,
          href: `/confies/depot?id=${c.id}`,
          when: t.kind === 'overdue' ? `échu le ${fmtDate(c.dueDate, 'd MMM')}` : t.kind === 'due_soon' ? `le ${fmtDate(c.dueDate, 'd MMM')}` : undefined,
          rank: [1, 2, 3, 3, 5, 6][t.rank] ?? 6,
        });
      }
      // Plus de 3 dépôts à traiter : une ligne vers la vue « À traiter » de Confiés (le plus urgent donne la couleur).
      if (deps.length > 3) {
        const worst = deps.reduce((m, d) => (d.rank < m.rank ? d : m));
        const urgentDeps = deps.filter((d) => d.tone === 'danger').length;
        out.push({ key: 'deps', theme: 'depots', icon: <Store />, tone: worst.tone, title: `${deps.length} dépôts à traiter`, sub: urgentDeps ? `dont ${urgentDeps} échu${urgentDeps > 1 ? 's' : ''} · ${worst.title}` : worst.title, href: '/confies?statut=atraiter', rank: worst.rank });
      } else out.push(...deps);
    }
    if (!hidden.has('salons')) {
      // Salon terminé mais pas clos : inventaire de retour à faire (même phase « À clore » que la liste Salons).
      const toClose = live(fairs).filter((f) => f.status !== 'closed' && f.endDate < today);
      if (toClose.length > 1) out.push({ key: 'fairs', tone: 'warning', theme: 'ventes', icon: <Tent />, title: `Clore ${toClose.length} salons`, sub: 'Inventaire de retour : ce qui n’est pas revenu est vendu ou manquant.', href: '/salons?vue=aclore', rank: 3 });
      else if (toClose[0]) out.push({ key: `fair-${toClose[0].id}`, tone: 'warning', theme: 'ventes', icon: <Tent />, title: `Clore le salon ${toClose[0].name}`, sub: 'Inventaire de retour : ce qui n’est pas revenu est vendu ou manquant.', href: `/salons/fiche?id=${toClose[0].id}`, when: `fini le ${fmtDate(toClose[0].endDate, 'd MMM')}`, rank: 3 });
    }
    if (!hidden.has('commandes')) {
      // Plus de 2 commandes prêtes ou en retard : une seule ligne vers la vue filtrée de Commandes (pas de « sapin »).
      const liveOrders = live(orders);
      const ready = liveOrders.filter((o) => o.status === 'ready');
      const lateOrders = liveOrders.filter((o) => o.status === 'open' && o.dueDate && o.dueDate < today);
      if (ready.length > 2) out.push({ key: 'ord-ready', tone: 'warning', theme: 'ventes', icon: <PackageCheck />, title: `Livrer ${ready.length} commandes prêtes`, sub: ready.slice(0, 3).map((o) => o.title).join(' · '), href: '/commandes?onglet=pretes', rank: 2 });
      if (lateOrders.length > 2) out.push({ key: 'ord-late', tone: 'danger', theme: 'atelier', icon: <ClipboardList />, title: `${lateOrders.length} commandes en retard`, sub: lateOrders.slice(0, 3).map((o) => o.title).join(' · '), href: '/commandes?onglet=retard', rank: 1 });
      for (const o of liveOrders) {
        if (o.status === 'ready' && ready.length > 2) continue;
        if (o.status === 'open' && lateOrders.length > 2) continue;
        if (o.status === 'ready') out.push({ key: `ord-${o.id}`, tone: 'warning', theme: 'ventes', icon: <PackageCheck />, title: `Livrer « ${o.title} »`, sub: `${clientName.get(o.clientId) ?? ''} · prête`, href: `/commandes/fiche?id=${o.id}`, rank: 2 });
        else if (o.status === 'open' && o.dueDate && o.dueDate < today) out.push({ key: `ord-${o.id}`, tone: 'danger', theme: 'atelier', icon: <ClipboardList />, title: `En retard : ${o.title}`, sub: clientName.get(o.clientId), href: `/commandes/fiche?id=${o.id}`, when: `prévue le ${fmtDate(o.dueDate, 'd MMM')}`, rank: 1 });
      }
      const answered = new Set(live(invoices).map((i) => i.quoteId).filter(Boolean));
      for (const q of live(invoices)) {
        if (q.kind === 'quote' && q.status === 'issued' && q.issuedAt && q.issuedAt <= addDays(today, -7) && !answered.has(q.id)) {
          out.push({ key: `quote-${q.id}`, tone: 'info', theme: 'ventes', icon: <FileText />, title: `Devis sans réponse : ${q.clientSnapshot?.name ?? ''}`, sub: `${q.number} · envoyé il y a ${daysBetween(q.issuedAt, today)} j`, href: `/factures/fiche?id=${q.id}`, rank: 5 });
        }
      }
    }
    if (alerts.length > 2) out.push({ key: 'mat', tone: 'warning', theme: 'atelier', icon: <Gem />, title: `Racheter ${alerts.length} matières`, sub: alerts.slice(0, 3).map((a) => materials.find((x) => x.id === a.materialId)?.name).filter(Boolean).join(' · ') + ' : sous le seuil', href: '/matieres?filtre=racheter', rank: 4 });
    else for (const a of alerts) {
      const m = materials.find((x) => x.id === a.materialId);
      out.push({ key: `mat-${a.materialId}`, tone: 'warning', theme: 'atelier', icon: <Gem />, title: `Racheter ${m?.name ?? 'une matière'}`, sub: `Reste ${m?.unit === 'mg' ? formatGrams(a.qty) : a.qty}, sous le seuil`, href: `/matieres/fiche?id=${a.materialId}`, rank: 4 });
    }
    if (!hidden.has('compta') && urssaf) {
      out.push({ key: 'urssaf', tone: urssaf.daysLeft <= 7 ? 'danger' : 'warning', theme: 'compta', icon: <CalendarClock />, title: `Déclarer ${urssaf.label} à l’URSSAF`, sub: 'Le montant est prêt dans Ma compta.', href: '/compta?onglet=urssaf', when: `avant le ${fmtDate(urssaf.deadline, 'd MMM')}`, rank: urssaf.daysLeft <= 7 ? 1 : 4 });
    }
    if (!hidden.has('compta')) {
      const live = liveBankLines(db(), bankLines);
      const pending = live.filter((l) => l.status === 'new').length;
      const last = live.reduce<string | undefined>((m, l) => (!m || l.date > m ? l.date : m), undefined);
      if (pending) out.push({ key: 'bank', tone: 'info', theme: 'compta', icon: <Landmark />, title: `Classer ${pending} opération${pending > 1 ? 's' : ''} du relevé`, sub: 'Paiements de factures, dépenses, versements : validez les propositions.', href: '/compta?onglet=releve', rank: 6 });
      else if (last && daysBetween(last, today) > 35) out.push({ key: 'bank', tone: 'info', theme: 'compta', icon: <Landmark />, title: 'Importer le relevé bancaire', sub: `Dernière opération importée le ${fmtDate(last, 'd MMM')}.`, href: '/compta?onglet=releve', rank: 7 });
    }
    if (w.preciousMetals) {
      const stale = (['au', 'ag'] as PreciousMetal[]).map((m) => byMetal[m]).filter((r) => r && r.source === MANUAL_SOURCE && daysBetween(r.date, today) > 3);
      if (stale.length) out.push({ key: 'prices', tone: 'info', theme: 'atelier', icon: <Coins />, title: 'Mettre à jour les cours', sub: `Saisis le ${fmtDate(stale[0]!.date, 'd MMM')} : les prix de rachat suggérés en dépendent.`, href: METAL_PRICES_HREF, rank: 7 });
    }
    // Pièces : manquantes à l'inventaire (à retrouver ou à sortir du stock), étiquettes à imprimer (nouvelles ou prix changé).
    if (kpi.missing) out.push({ key: 'missing', tone: 'danger', theme: 'atelier', icon: <PackageSearch />, title: `${kpi.missing} pièce${kpi.missing > 1 ? 's' : ''} manquante${kpi.missing > 1 ? 's' : ''}`, sub: 'Introuvable(s) à l’inventaire : retrouvez-les ou constatez la perte.', href: '/pieces?statut=missing', rank: 2 });
    if (kpi.toLabel) out.push({ key: 'labels', tone: 'info', theme: 'atelier', icon: <Printer />, title: `Imprimer ${kpi.toLabel} étiquette${kpi.toLabel > 1 ? 's' : ''}`, sub: 'Pièces nouvelles ou dont le prix a changé.', href: '/pieces?statut=etiquettes', rank: 6 });
    // Brouillons : rien n'est écrit au journal tant qu'ils ne sont pas validés.
    const draftLots = live(productionBatches).filter((b) => b.status === 'draft').length;
    if (draftLots) out.push({ key: 'lots', tone: 'info', theme: 'atelier', icon: <Hammer />, title: `Valider ${draftLots} lot${draftLots > 1 ? 's' : ''} de fabrication`, sub: 'En brouillon : les pièces et la matière ne sont pas encore au stock.', href: '/fabrication?statut=brouillon', rank: 5 });
    const draftMelts = hidden.has('fontes') ? 0 : live(meltBatches).filter((b) => b.status === 'draft').length;
    if (draftMelts) out.push({ key: 'melts', tone: 'info', theme: 'atelier', icon: <Hammer />, title: `Valider ${draftMelts} fonte${draftMelts > 1 ? 's' : ''}`, sub: 'En brouillon : rien n’est encore écrit au journal ni au livre de police.', href: '/fontes?statut=brouillon', rank: 5 });
    return out.sort((a, b) => a.rank - b.rank);
  }, [invoices, consignments, orders, alerts, materials, urssaf, hidden, clientName, today, w, byMetal, bankLines, expenses, kpi.missing, kpi.toLabel, productionBatches, meltBatches, fairs]);
  // Offre Site & boutique : commandes à expédier ou à régler, catalogue à republier (docs/17_SITE_BOUTIQUE.md §4.1).
  const siteOffer = useHasSiteOffer() && !isDemo();
  const siteTodos = useSiteTodos(siteOffer);
  const todos = useMemo(() => {
    const icon = { settle: <AlertTriangle />, ship: <Truck />, publish: <Send /> };
    const extra: Todo[] = siteTodos.map((t) => ({ key: t.key, tone: t.tone, theme: 'ventes', icon: icon[t.kind], title: t.title, sub: t.sub, href: t.href, rank: t.rank }));
    return extra.length ? [...baseTodos, ...extra].sort((a, b) => a.rank - b.rank) : baseTodos;
  }, [baseTodos, siteTodos]);
  const [theme, setTheme] = useUrlParam<Theme | 'tout'>('theme', 'tout');
  const [unfolded, setUnfolded] = useState(false);
  const themeCounts = useMemo(() => {
    const c = new Map<Theme, { n: number; urgent: number }>();
    for (const t of todos) { const x = c.get(t.theme) ?? { n: 0, urgent: 0 }; x.n += 1; if (t.tone === 'danger') x.urgent += 1; c.set(t.theme, x); }
    return c;
  }, [todos]);
  const themed = theme === 'tout' ? todos : todos.filter((t) => t.theme === theme);
  const visible = unfolded ? themed : themed.slice(0, FOLDED);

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
    // Gestes du téléphone d'abord (photo, achat, ticket), puis ceux de l'établi et du bureau.
    { href: '/salons/caisse', label: 'Vendre', icon: <Wallet />, show: true },
    { href: '/modeles?nouveau=1', label: 'Photographier un bijou', icon: <Camera />, show: true },
    { href: '/achats/nouveau?type=fournisseur', label: 'Achat de matière', icon: <PackagePlus />, show: true },
    { href: '/compta?onglet=depenses&nouveau=1', label: 'Ticket de dépense', icon: <Receipt />, show: !hidden.has('compta') },
    { href: '/achats/nouveau?type=particulier', label: 'Racheter de l’or', icon: <ShoppingBag />, show: w.preciousMetals },
    { href: '/fontes', label: 'Fondre', icon: <Flame />, show: w.preciousMetals && !hidden.has('fontes') },
    { href: '/fabrication/lot', label: 'Lancer un lot', icon: <Hammer />, show: true },
    { href: '/commandes/fiche?nouveau=1', label: 'Sur mesure', icon: <ClipboardList />, show: !hidden.has('commandes') },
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
      <nav aria-label="Actions rapides" className="-mx-3 sm:-mx-4 overflow-x-auto px-3 sm:px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        <div className="flex w-max gap-2 md:w-auto md:flex-wrap">
          {actions.filter((a) => a.show).map((a) => (
            <Link key={a.href} href={a.href} className="flex h-11 items-center gap-2 border bg-surface px-3.5 text-[13.5px] font-medium shadow-sheet hover:border-lav-300 hover:bg-lav-50 [&_svg]:size-4 [&_svg]:text-lav-600">
              {a.icon}{a.label}
            </Link>
          ))}
        </div>
      </nav>

      {/* Repères du mois */}
      <section aria-label={`Repères de ${MONTHS[Number(month.slice(5, 7)) - 1]}`} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={`Encaissé en ${MONTHS[Number(month.slice(5, 7)) - 1]}`} value={moneyRound(kpi.cash)} hint={kpi.cashPrev ? `${MONTHS[Number(prevMonth.slice(5, 7)) - 1]} entier : ${moneyRound(kpi.cashPrev)}` : undefined} delta={kpi.cashPrevToDate && kpi.cash ? Math.round(((kpi.cash - kpi.cashPrevToDate) / kpi.cashPrevToDate) * 100) : undefined} href="/compta" />
        <Kpi label="Pièces vendues ce mois" value={String(kpi.soldThisMonth)} href="/pieces?statut=sold" />
        <Kpi label="Pièces à l’atelier" value={String(kpi.atWorkshop)} hint="prêtes à vendre ou réservées" href="/pieces?statut=workshop" />
        {!hidden.has('confies') ? <Kpi label="En dépôt en boutique" value={String(kpi.onDeposit)} hint={kpi.onDeposit ? `${moneyRound(kpi.depositValue)} au prix public` : 'aucune pièce confiée'} href="/confies" /> : null}
      </section>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Colonne principale : à faire */}
        <Card className="min-w-0">
          <CardHeader title="À faire" icon={<CheckCircle2 />} description={todos.length ? 'Le plus urgent en premier.' : undefined} />
          {/* Pastilles par thème dès que la liste s'allonge ; le compteur rouge signale l'urgent du thème. */}
          {todos.length > 3 && themeCounts.size > 1 && (
            <div className="border-t px-5 py-2.5">
              <FilterChips label="Thème" value={theme} onChange={(v) => { setTheme(v); setUnfolded(false); }} options={[
                { value: 'tout' as const, label: 'Tout', count: todos.length, tone: urgent ? 'danger' as const : undefined },
                ...(Object.keys(THEME_LABEL) as Theme[]).filter((k) => themeCounts.has(k)).map((k) => ({ value: k, label: THEME_LABEL[k], count: themeCounts.get(k)!.n, tone: themeCounts.get(k)!.urgent ? 'danger' as const : undefined })),
              ]} />
            </div>
          )}
          {todos.length ? (
            <CardBody className="divide-y border-t p-0">
              {themed.length === 0 && <p className="px-5 py-4 text-[13.5px] text-muted-foreground">Rien dans ce thème. <button type="button" className="text-primary-strong hover:underline" onClick={() => setTheme('tout')}>Tout voir</button></p>}
              {visible.map((t) => (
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
              {themed.length > FOLDED && (
                <button type="button" onClick={() => setUnfolded(!unfolded)} aria-expanded={unfolded} className="flex w-full items-center justify-center gap-1.5 px-5 py-2.5 text-[13px] text-primary-strong hover:bg-muted/60 pointer-coarse:min-h-11">
                  {unfolded ? 'Replier' : `Voir les ${themed.length - FOLDED} autres`} <ChevronDown className={cn('size-4 transition-transform', unfolded && 'rotate-180')} />
                </button>
              )}
            </CardBody>
          ) : (
            <CardBody>
              <p className="flex items-center gap-2 text-[14px]"><Sparkles className="size-4 text-lav-600" /> Tout est à jour. Belle journée à l’établi.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!showcaseLive && !siteOffer && <Button asChild size="sm" variant="outline"><Link href="/vitrine"><Globe /> Publier ma vitrine</Link></Button>}
                <Button asChild size="sm" variant="outline"><Link href="/reglages?onglet=parrainage"><Gift /> Faire découvrir OrfèSync</Link></Button>
              </div>
            </CardBody>
          )}
        </Card>

        {/* Colonne activité */}
        <div className="min-w-0 space-y-5">
          {siteOffer && <SiteTodayCard />}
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

          {w.preciousMetals && metals.length === 0 && (
            <Card>
              <CardHeader title="Cours du jour" icon={<Coins />} description="Aucun cours sur cet appareil. Saisissez-le pour les prix de rachat suggérés." action={<Button asChild size="sm" variant="ghost"><Link href={METAL_PRICES_HREF}>Saisir</Link></Button>} />
            </Card>
          )}
          {w.preciousMetals && metals.length > 0 && (
            <Card>
              <CardHeader title="Cours du jour" icon={<Coins />} description="Gramme de métal pur, à vérifier avant un rachat." action={<Button asChild size="sm" variant="ghost"><Link href={METAL_PRICES_HREF}>Modifier</Link></Button>} />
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
