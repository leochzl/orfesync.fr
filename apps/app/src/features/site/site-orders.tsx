'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, MapPin, PackageCheck, RefreshCw, RotateCcw, ShoppingBag, Truck } from 'lucide-react';
import { toast } from 'sonner';
import type { SiteOrder } from '@orfesync/site-kit';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { siteApi } from '@/lib/site-api';
import { integrateSiteOrder, needsReturn, planSiteOrder, sellableUnits, siteOrderSale } from '@/lib/domain/site-orders';
import { Badge, Card, EmptyState } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/overlay';
import { confirmDialog } from '@/components/ui/confirm';
import { cn, fmtDate, fmtTime, money } from '@/lib/utils';
import { runSiteOrdersSync } from './use-my-site';
import { useSiteActivity } from './use-site-activity';

const STRIPE_PAYMENTS = 'https://dashboard.stripe.com/payments';
const CARRIERS = ['Lettre suivie', 'Colissimo', 'Mondial Relay', 'Chronopost', 'Autre'] as const;

/** Commandes du site (docs/17_SITE_BOUTIQUE.md §6) : à régler, à expédier, puis expédiées. */
export function SiteOrdersTab() {
  const [all, setAll] = useState<SiteOrder[] | null>(null);
  const [pending, setPending] = useState<SiteOrder[]>([]);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const sales = useTable('posSales'); // relit l'écran quand une vente est intégrée
  const pieces = useTable('pieces');
  const movements = useTable('movements');

  const refresh = useCallback(async (withSync = true) => {
    setLoading(true);
    setError(undefined);
    try {
      if (withSync) await runSiteOrdersSync(db());
      const [a, p] = await Promise.all([siteApi.orders(false), siteApi.orders(true)]);
      setAll(a.orders);
      setPending(p.orders);
      useSiteActivity.setState({ status: 'ready', orders: a.orders, pending: p.orders, loadedAt: Date.now() });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const groups = useMemo(() => {
    const store = db();
    const toSettle = pending.filter((o) => (o.status === 'paid' || o.status === 'shipped') && !siteOrderSale(store, o)).sort((a, b) => a.number - b.number);
    const settleIds = new Set(toSettle.map((o) => o.id));
    const list = all ?? [];
    const returns = list.filter((o) => needsReturn(store, o));
    const toShip = list.filter((o) => o.status === 'paid' && !settleIds.has(o.id)).sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
    const shipped = list.filter((o) => o.status === 'shipped').sort((a, b) => (b.shippedAt ?? '').localeCompare(a.shippedAt ?? '')).slice(0, 30);
    return { toSettle, returns, toShip, shipped };
  }, [all, pending, sales, pieces, movements]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!all && loading) return <div className="grid min-h-40 place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>;
  if (!all && error) return <Card><EmptyState title="Commandes illisibles" description={error} action={<Button variant="outline" onClick={() => void refresh()}><RefreshCw /> Réessayer</Button>} /></Card>;

  const onShipped = (o: SiteOrder) => {
    setAll((l) => (l ?? []).map((x) => (x.id === o.id ? o : x)));
    useSiteActivity.setState((st) => ({ orders: st.orders.map((x) => (x.id === o.id ? o : x)) }));
  };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">Chaque commande payée devient une vente dans OrfèSync (stock, livre de police, compta).</p>
        <Button variant="ghost" size="sm" disabled={loading} onClick={() => void refresh()} aria-label="Actualiser">{loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}<span className="max-sm:sr-only">Actualiser</span></Button>
      </div>

      {groups.toSettle.length > 0 && (
        <Section title="À régler" count={groups.toSettle.length} tone="danger">
          {groups.toSettle.map((o) => <SettleCard key={o.id} order={o} onDone={() => void refresh(false)} />)}
        </Section>
      )}

      {groups.returns.length > 0 && (
        <Section title="Retour de pièce à enregistrer" count={groups.returns.length} tone="warning">
          {groups.returns.map((o) => {
            const sale = needsReturn(db(), o)!;
            return (
              <OrderCard key={o.id} order={o} tone="warning">
                <p className="flex gap-2 text-[13px]"><RotateCcw className="mt-0.5 size-4 shrink-0 text-warning" /> Commande {o.status === 'refunded' ? 'remboursée' : 'annulée'} après son enregistrement (ticket {sale.number}). Si la pièce revient à l’atelier, annulez le ticket pour la remettre en stock ; rien n’est fait automatiquement.</p>
              </OrderCard>
            );
          })}
        </Section>
      )}

      <Section title="À expédier" count={groups.toShip.length}>
        {groups.toShip.length === 0
          ? <Card><EmptyState icon={<PackageCheck />} title="Rien à expédier" description="Les nouvelles commandes payées arrivent ici." /></Card>
          : groups.toShip.map((o) => <OrderCard key={o.id} order={o} action={<ShipButton order={o} onShipped={onShipped} />} />)}
      </Section>

      {groups.shipped.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-medium text-muted-foreground hover:text-foreground">
            <Truck className="size-4" /> Expédiées récemment ({groups.shipped.length})
          </summary>
          <div className="mt-3 space-y-3">{groups.shipped.map((o) => <OrderCard key={o.id} order={o} compact />)}</div>
        </details>
      )}
    </div>
  );
}

function Section({ title, count, tone, children }: { title: string; count: number; tone?: 'danger' | 'warning'; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className={cn('flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.12em]', tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-muted-foreground')}>
        {title} <Badge tone={tone ?? 'neutral'}>{count}</Badge>
      </h2>
      {children}
    </section>
  );
}

function OrderCard({ order: o, action, children, tone, compact }: { order: SiteOrder; action?: React.ReactNode; children?: React.ReactNode; tone?: 'danger' | 'warning'; compact?: boolean }) {
  const a = o.address;
  const at = o.paidAt ?? o.createdAt;
  return (
    <Card className={cn('@container', tone === 'danger' && 'border-danger/40', tone === 'warning' && 'border-warning/50')}>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-[15px] font-semibold">n° {o.number} <span className="font-normal text-muted-foreground">· {fmtDate(at, 'd MMM')} {fmtTime(at)}</span></p>
          <p className="font-mono text-[15px] font-medium">{money(o.totalCents)}</p>
        </div>
        <div className="grid gap-3 @[34rem]:grid-cols-2">
          <div className="text-[13.5px]">
            <p className="font-medium">{o.customer.name || a?.name || 'Cliente'}</p>
            {!compact && (o.customer.email || o.customer.phone) && (
              <p className="text-muted-foreground">
                {o.customer.email && <a className="hover:underline" href={`mailto:${o.customer.email}`}>{o.customer.email}</a>}
                {o.customer.email && o.customer.phone && ' · '}
                {o.customer.phone && <a className="hover:underline" href={`tel:${o.customer.phone}`}>{o.customer.phone}</a>}
              </p>
            )}
            {o.shipping.pickup
              ? <p className="mt-1 inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-muted-foreground" /> {o.shipping.label}</p>
              : a && (
                <address className="mt-1 not-italic text-muted-foreground">
                  {a.name && a.name !== o.customer.name && <>{a.name}<br /></>}
                  {a.line1}{a.line2 ? <><br />{a.line2}</> : null}<br />
                  {[a.postalCode, a.city].filter(Boolean).join(' ')}{a.country && a.country !== 'FR' ? ` · ${a.country}` : ''}
                </address>
              )}
          </div>
          <div className="text-[13.5px]">
            <ul className="space-y-0.5">
              {o.lines.map((l, i) => (
                <li key={i} className="flex gap-2"><span className="min-w-0 flex-1">{l.qty > 1 && <b>{l.qty} × </b>}{l.name}{l.variantLabel ? <span className="text-muted-foreground"> — {l.variantLabel}</span> : null}</span><span className="font-mono text-muted-foreground">{money(l.unitCents * l.qty)}</span></li>
              ))}
            </ul>
            <p className="mt-1 flex gap-2 text-muted-foreground"><span className="flex-1">{o.shipping.pickup ? 'Retrait' : o.shipping.label}</span><span className="font-mono">{o.shippingCents ? money(o.shippingCents) : 'offert'}</span></p>
            {o.status === 'shipped' && (
              <p className="mt-1 text-[12.5px] text-success">
                {o.shipping.pickup ? 'Remise' : 'Expédiée'} le {fmtDate(o.shippedAt)}{o.carrier ? ` · ${o.carrier}` : ''}
                {o.tracking && (o.trackingUrl ? <> · <a href={o.trackingUrl} target="_blank" rel="noreferrer" className="underline">{o.tracking}</a></> : ` · ${o.tracking}`)}
              </p>
            )}
          </div>
        </div>
        {children}
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ expédition

function ShipButton({ order, onShipped }: { order: SiteOrder; onShipped: (o: SiteOrder) => void }) {
  const [open, setOpen] = useState(false);
  const [carrier, setCarrier] = useState<string>(order.shipping.pickup ? '' : /colissimo/i.test(order.shipping.label) ? 'Colissimo' : /lettre/i.test(order.shipping.label) ? 'Lettre suivie' : /mondial/i.test(order.shipping.label) ? 'Mondial Relay' : /chrono/i.test(order.shipping.label) ? 'Chronopost' : '');
  const [other, setOther] = useState('');
  const [tracking, setTracking] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const c = carrier === 'Autre' ? other.trim() || 'Autre' : carrier || undefined;
      const r = await siteApi.ship(order.id, c, tracking.trim() || undefined);
      onShipped(r.order);
      setOpen(false);
      toast.success(order.shipping.pickup ? 'Commande marquée remise.' : 'Commande marquée expédiée : la cliente reçoit un e-mail.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const pickup = !!order.shipping.pickup;
  return (
    <>
      <Button className="w-full @[34rem]:w-auto pointer-coarse:h-12" onClick={() => setOpen(true)}><Truck /> {pickup ? 'Marquer remise' : 'Marquer expédiée'}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={pickup ? `Commande n° ${order.number} remise` : `Expédier la commande n° ${order.number}`} description={pickup ? 'La cliente reçoit un e-mail de confirmation.' : 'La cliente reçoit un e-mail avec le lien de suivi, s’il y en a un.'}>
          <form className="space-y-4 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            {!pickup && (
              <>
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-[13px] font-medium">Transporteur</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {CARRIERS.map((c) => (
                      <button key={c} type="button" aria-pressed={carrier === c} onClick={() => setCarrier(c)}
                        className={cn('min-h-12 border px-3 text-left text-[14px]', carrier === c ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>{c}</button>
                    ))}
                  </div>
                  {carrier === 'Autre' && <Input placeholder="Nom du transporteur" value={other} onChange={(e) => setOther(e.target.value)} />}
                </fieldset>
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium">Numéro de suivi <span className="font-normal text-muted-foreground">(facultatif)</span></span>
                  <Input className="font-mono" inputMode="text" autoCapitalize="characters" autoCorrect="off" value={tracking} onChange={(e) => setTracking(e.target.value)} />
                </label>
              </>
            )}
            <div data-slot="dialog-footer" className="sticky bottom-0 flex gap-2 bg-surface pt-2 pb-[max(0rem,env(safe-area-inset-bottom))]">
              <Button type="button" variant="ghost" className="flex-1 sm:flex-none" onClick={() => setOpen(false)}>Annuler</Button>
              <Button type="submit" className="flex-1 pointer-coarse:h-12" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Truck />} {pickup ? 'Confirmer' : 'Marquer expédiée'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ------------------------------------------------------------------ commande à régler

function SettleCard({ order, onDone }: { order: SiteOrder; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const plan = planSiteOrder(db(), order);
  const settleElsewhere = async () => {
    const ok = await confirmDialog({
      title: 'Commande réglée autrement ?',
      description: 'La commande sort de la liste sans vente ni sortie de stock. Si vous remboursez la cliente, faites-le depuis votre tableau de bord Stripe (aucun remboursement automatique).',
      confirmLabel: 'Oui, retirer de la liste',
    });
    if (!ok) return;
    try {
      await siteApi.consume([order.id]);
      toast.success(`Commande n° ${order.number} retirée de la liste.`);
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <OrderCard order={order} tone="danger">
      <div className="space-y-1 border-l-2 border-danger/50 bg-danger-soft/50 px-3 py-2 text-[13px]">
        <p className="flex items-start gap-2 font-medium"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" /> Payée, mais pas enregistrée : une pièce a été vendue entre-temps (salon, boutique, hors connexion).</p>
        {!plan.ok && <ul className="list-disc pl-10 text-muted-foreground">{plan.missing.map((m, i) => <li key={i}>{m.line.name}{m.line.variantLabel ? ` — ${m.line.variantLabel}` : ''} : {m.have} disponible{m.have > 1 ? 's' : ''} sur {m.need}</li>)}</ul>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setOpen(true)}>Choisir une autre pièce</Button>
        <Button size="sm" variant="outline" asChild><Link href="/commandes/fiche?nouveau=1">Fabriquer (commande atelier)</Link></Button>
        <Button size="sm" variant="outline" onClick={() => void settleElsewhere()}>Je l’ai réglée autrement</Button>
        <Button size="sm" variant="ghost" asChild><a href={STRIPE_PAYMENTS} target="_blank" rel="noreferrer"><ExternalLink /> Rembourser sur Stripe</a></Button>
      </div>
      <PickPiecesDialog order={order} open={open} onOpenChange={setOpen} onDone={onDone} />
    </OrderCard>
  );
}

/** Choix des pièces à la main (même déclinaison) : pièces réservées comprises, signalées. */
function PickPiecesDialog({ order, open, onOpenChange, onDone }: { order: SiteOrder; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [picked, setPicked] = useState<Record<number, string[]>>({});
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => (open ? order.lines.map((l) => sellableUnits(db(), l.variantId, { includeReserved: true })) : []), [open, order]);
  const complete = order.lines.every((l, i) => (picked[i]?.length ?? 0) === l.qty);
  const toggle = (i: number, pieceId: string, units: number) => setPicked((p) => {
    const cur = p[i] ?? [];
    const n = cur.filter((x) => x === pieceId).length;
    const line = order.lines[i]!;
    if (n < units && cur.length < line.qty) return { ...p, [i]: [...cur, pieceId] };
    return { ...p, [i]: cur.filter((x) => x !== pieceId) };
  });
  const integrate = async () => {
    setBusy(true);
    try {
      const lines = order.lines.flatMap((l, i) => (picked[i] ?? []).map((pieceId) => ({ pieceId, priceCents: l.unitCents })));
      const sale = await integrateSiteOrder(db(), order, lines);
      await siteApi.consume([order.id]).catch(() => { /* rejoué à la prochaine synchro (ticket déjà là) */ });
      toast.success(`Commande n° ${order.number} enregistrée (ticket ${sale.number}).`);
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Commande n° ${order.number} : choisir les pièces`} description="Pièces de la même déclinaison, à l’atelier. Une pièce au salon ou en dépôt doit d’abord revenir à l’atelier.">
        <div className="space-y-5 p-4 sm:p-6">
          {order.lines.map((l, i) => (
            <section key={i} className="space-y-2">
              <h4 className="text-[14px] font-medium">{l.name}{l.variantLabel ? ` — ${l.variantLabel}` : ''} <span className="font-normal text-muted-foreground">({picked[i]?.length ?? 0}/{l.qty})</span></h4>
              {options[i]?.length ? (
                <ul className="divide-y border">
                  {options[i]!.map((u) => {
                    const n = (picked[i] ?? []).filter((x) => x === u.piece.id).length;
                    return (
                      <li key={u.piece.id}>
                        <button type="button" onClick={() => toggle(i, u.piece.id, u.units)} aria-pressed={n > 0}
                          className={cn('flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-[13.5px]', n > 0 ? 'bg-primary-soft' : 'hover:bg-muted')}>
                          <span className="font-mono text-[12.5px]">{u.piece.ref}</span>
                          <span className="min-w-0 flex-1 truncate">{u.piece.label}</span>
                          {u.piece.seriesQty ? <span className="text-[12px] text-muted-foreground">{u.units} en stock</span> : null}
                          {u.reserved && <Badge tone="warning">réservée</Badge>}
                          {n > 0 && <Badge tone="primary">{u.piece.seriesQty ? `× ${n}` : 'choisie'}</Badge>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-muted-foreground">Aucune pièce de cette déclinaison à l’atelier. Faites revenir une pièce (salon, dépôt), fabriquez-en une, ou réglez la commande autrement.</p>
              )}
            </section>
          ))}
          <div data-slot="dialog-footer" className="sticky bottom-0 flex gap-2 bg-surface pt-2">
            <Button type="button" variant="ghost" className="flex-1 sm:flex-none" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button className="flex-1" disabled={!complete || busy} onClick={() => void integrate()}>{busy ? <Loader2 className="animate-spin" /> : <ShoppingBag />} Enregistrer la vente</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
