'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Banknote, CreditCard, Landmark, MoreHorizontal, Plus, Printer, Receipt, ShoppingBag, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentMethod } from '@orfesync/stock';
import type { Piece, PosSale } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { canSell, daySummary, paidCents, PAYMENT_LABEL, POS_METHODS, recordPosSale, ticketDiscountCents } from '@/lib/domain/pos';
import { fairPieceIds } from '@/lib/domain/fairs';
import { ME, creatorName, partnerStock } from '@/lib/domain/stand';
import { FilterChips } from '@/components/ui/filter-chips';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input, NativeSelect } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { MoneyInput } from '@/components/metal';
import { BlobImage } from '@/components/photo-picker';
import { cn, fmtDate, fmtTime, money, today as localToday } from '@/lib/utils';
import { RefInput } from '@/features/consignment/ref-input';
import { SearchInput, matches } from '@/components/ui/search-input';
import { TicketRow, askCancelTicket } from './ticket-row';

const ICON: Record<PaymentMethod, React.ReactNode> = { cash: <Banknote />, card: <CreditCard />, transfer: <Landmark />, cheque: <Landmark />, other: <MoreHorizontal /> };

interface Line { pieceId: string; priceCents: number }
/** Ligne d'une partenaire du stand (pièce de sa liste ou vente libre). `key` : identifiant local du panier. */
interface PLine { key: string; partnerId: string; itemId?: string; label: string; priceCents: number }
let seq = 0;

/** Caisse de salon (téléphone, hors ligne) : panier, remise, encaissement, ticket, clôture de journée. */
export function Register({ fairId, preset }: { fairId?: string; preset: string[] }) {
  const fair = useRecord('fairs', fairId);
  const pieces = useById('pieces');
  const movements = useTable('movements');
  const allSales = useTable('posSales');
  const todaySum = useMemo(() => daySummary(allSales, localToday(), fairId), [allSales, fairId]);
  const [tab, setTab] = useState('caisse');
  const [cart, setCart] = useState<Line[]>([]);
  const [pcart, setPcart] = useState<PLine[]>([]);
  const [who, setWho] = useState<string>('all');
  const [freeSale, setFreeSale] = useState(false);
  const partners = fair?.partners ?? [];
  const shared = partners.length > 0;
  const [discount, setDiscount] = useState<number | undefined>();
  const [discountPct, setDiscountPct] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [email, setEmail] = useState('');
  const [last, setLast] = useState<PosSale | null>(null);
  const [presetDone, setPresetDone] = useState(false);
  const [lotQ, setLotQ] = useState('');
  const [cashIn, setCashIn] = useState<number | undefined>();

  const lot = useMemo(() => (fair ? fairPieceIds(db(), fair).map((id) => pieces.get(id)).filter((p): p is Piece => !!p) : []), [fair, pieces, movements]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pièces des partenaires encore sur le stand (moins celles déjà dans le panier).
  const partnerItems = useMemo(() => (fair ? partners.flatMap((p) => partnerStock(db(), fair, p.id).map((x) => ({ ...x, partner: p }))) : []), [fair, allSales]); // eslint-disable-line react-hooks/exhaustive-deps
  const leftOf = (itemId: string) => (partnerItems.find((x) => x.item.id === itemId)?.left ?? 0) - pcart.filter((l) => l.itemId === itemId).length;
  const addItem = (itemId: string) => {
    const x = partnerItems.find((i) => i.item.id === itemId);
    if (!x) return;
    if (leftOf(itemId) <= 0) return void toast.info(`${x.item.label} : plus aucune sur le stand`);
    try { navigator.vibrate?.(30); } catch {}
    setPcart((c) => [...c, { key: `p${++seq}`, partnerId: x.partner.id, itemId, label: x.item.label, priceCents: x.item.priceCents }]);
  };

  const add = (refs: string[]) => {
    const store = db();
    const next = [...cart];
    for (const r of refs) {
      const p = pieces.get(r) ?? [...pieces.values()].find((x) => !x.deletedAt && x.ref.toUpperCase() === r.toUpperCase());
      const pItem = !p ? partnerItems.find((x) => x.item.ref && x.item.ref.toUpperCase() === r.trim().toUpperCase()) : undefined;
      if (pItem) { addItem(pItem.item.id); continue; }
      if (!p) { toast.error(`Référence inconnue : ${r}`); continue; }
      if (next.some((l) => l.pieceId === p.id)) { toast.info(`${p.ref} est déjà dans le panier`); continue; }
      const err = canSell(store, p, fair?.locationId);
      if (err) { toast.error(err); continue; }
      try { navigator.vibrate?.(30); } catch {}
      next.push({ pieceId: p.id, priceCents: p.pricePublicCents });
    }
    setCart(next);
  };

  useEffect(() => {
    if (presetDone || !preset.length || !pieces.size) return;
    setPresetDone(true);
    add(preset);
  }, [preset, pieces, presetDone]); // eslint-disable-line react-hooks/exhaustive-deps

  const available = who === 'all' || who === ME ? lot.filter((p) => !cart.some((l) => l.pieceId === p.id)) : [];
  const availableItems = partnerItems.filter((x) => (who === 'all' || who === x.partner.id) && leftOf(x.item.id) > 0);
  const gridCount = available.length + availableItems.length;
  const count = cart.length + pcart.length;
  const subtotal = cart.reduce((n, l) => n + l.priceCents, 0) + pcart.reduce((n, l) => n + l.priceCents, 0);
  const discountCents = Math.min(subtotal, discountPct ? Math.round((subtotal * (discount ?? 0)) / 10_000) : discount ?? 0);
  const total = subtotal - discountCents;

  async function checkout() {
    try {
      const sale = await recordPosSale(db(), { fairId: fair?.id, lines: cart, partnerLines: pcart.map(({ key: _k, ...l }) => l), discountCents, method, receiptEmail: email.trim() || undefined });
      setLast(sale);
      setCart([]);
      setPcart([]);
      setDiscount(undefined);
      setEmail('');
      setCashIn(undefined);
      toast.success(`Ticket ${sale.number} : ${money(paidCents(sale))}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 md:max-w-3xl lg:max-w-6xl">
      {/* Caisse de l'atelier : ouverte depuis le menu, pas de retour vers Salons */}
      {fair && <Link href={`/salons/fiche?id=${fair.id}`} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {fair.name}</Link>}
      <PageHeader
        title="Caisse"
        description={<>{fair ? fair.name : 'Vente directe depuis l’atelier'} · fonctionne sans réseau{todaySum.tickets > 0 && <> · <span className="text-foreground">aujourd’hui {todaySum.tickets} ticket{todaySum.tickets > 1 ? 's' : ''}, <span className="font-mono">{money(todaySum.totalCents)}</span></span></>}</>}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="caisse">Encaisser</TabsTrigger>
          <TabsTrigger value="cloture">Clôture de journée</TabsTrigger>
        </TabsList>
        {/* iPad paysage et ordinateur : catalogue à gauche, panier et encaissement à droite ; iPad portrait et téléphone : l'un sous l'autre. */}
        <TabsContent value="caisse" className="mt-4 space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:items-start lg:gap-5 lg:space-y-0">
          <div className="min-w-0 space-y-4">
          {last && <Ticket sale={last} onClose={() => setLast(null)} />}
          <Card>
            <CardBody className="space-y-3 pt-4">
              <RefInput autoFocus onRefs={add} placeholder="Scannez l’étiquette ou tapez la référence" />
              {shared && (
                <div className="flex flex-wrap items-center gap-2">
                  <FilterChips label="Créatrice" value={who} onChange={setWho} options={[
                    { value: 'all', label: 'Tout le stand' },
                    { value: ME, label: 'Moi' },
                    ...partners.map((p) => ({ value: p.id, label: p.name })),
                  ]} />
                  <Button size="sm" variant="outline" className="ml-auto" onClick={() => setFreeSale(true)}><Plus /> Vente libre</Button>
                </div>
              )}
              {gridCount > 0 && (
                <>
                  {gridCount > 8 && <SearchInput value={lotQ} onChange={setLotQ} slash={false} placeholder={`Chercher parmi les ${gridCount} pièces…`} />}
                  <div className="grid max-h-[38vh] grid-cols-3 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] lg:max-h-[calc(100dvh-20rem)]">
                    {available.filter((p) => matches(`${p.ref} ${p.label}`, lotQ)).map((p) => (
                      <button key={p.id} type="button" onClick={() => add([p.id])} className="flex min-h-24 flex-col items-center gap-1 border p-1.5 text-center hover:bg-muted/60 active:bg-primary-soft md:min-h-28 md:p-2">
                        <BlobImage id={p.photoBlobIds[0]} thumb className="size-14 border object-cover md:size-16" />
                        <span className="w-full truncate text-[11.5px]">{p.label}</span>
                        <span className="font-mono text-[11.5px]">{money(p.pricePublicCents)}</span>
                      </button>
                    ))}
                    {availableItems.filter((x) => matches(`${x.item.label} ${x.item.ref ?? ''} ${x.partner.name}`, lotQ)).map((x) => (
                      <button key={x.item.id} type="button" onClick={() => addItem(x.item.id)} className="flex min-h-24 flex-col items-center justify-center gap-1 border border-dashed p-1.5 text-center hover:bg-muted/60 active:bg-primary-soft md:min-h-28 md:p-2">
                        <span className="w-full truncate text-[11px] text-muted-foreground">{x.partner.name}</span>
                        <span className="line-clamp-2 w-full text-[11.5px]">{x.item.label}</span>
                        <span className="font-mono text-[11.5px]">{money(x.item.priceCents)}{leftOf(x.item.id) > 1 ? ` · ×${leftOf(x.item.id)}` : ''}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </CardBody>
          </Card>
          </div>
          <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Panier" icon={<ShoppingBag />} description={count ? `${count} pièce${count > 1 ? 's' : ''}` : 'Scannez ou touchez une pièce pour l’ajouter.'} action={count > 1 && <Button size="sm" variant="ghost" onClick={() => { setCart([]); setPcart([]); setDiscount(undefined); }}>Vider</Button>} />
            {count > 0 && (
              <CardBody className="space-y-3">
                {cart.map((l) => {
                  const p = pieces.get(l.pieceId);
                  return (
                    <div key={l.pieceId} className="flex items-center gap-2">
                      <BlobImage id={p?.photoBlobIds[0]} thumb className="size-10 shrink-0 border object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p?.label}</p>
                        <p className="font-mono text-[12px] text-muted-foreground">{p?.ref}{p && l.priceCents !== p.pricePublicCents ? ` · au lieu de ${money(p.pricePublicCents)}` : ''}</p>
                      </div>
                      <MoneyInput valueCents={l.priceCents} onChangeCents={(v) => setCart(cart.map((x) => (x.pieceId === l.pieceId ? { ...x, priceCents: v ?? 0 } : x)))} className="w-28" />
                      <Button size="icon-sm" variant="ghost" aria-label="Retirer du panier" onClick={() => setCart(cart.filter((x) => x.pieceId !== l.pieceId))}><Trash2 /></Button>
                    </div>
                  );
                })}
                {pcart.map((l) => (
                  <div key={l.key} className="flex items-center gap-2">
                    <span className="flex size-10 shrink-0 items-center justify-center border border-dashed text-[10px] text-muted-foreground">{initials(creatorName(fair, l.partnerId))}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.label}</p>
                      <p className="text-[12px] text-muted-foreground">{creatorName(fair, l.partnerId)}{l.itemId ? '' : ' · vente libre'}</p>
                    </div>
                    <MoneyInput valueCents={l.priceCents} onChangeCents={(v) => setPcart(pcart.map((x) => (x.key === l.key ? { ...x, priceCents: v ?? 0 } : x)))} className="w-28" />
                    <Button size="icon-sm" variant="ghost" aria-label="Retirer du panier" onClick={() => setPcart(pcart.filter((x) => x.key !== l.key))}><Trash2 /></Button>
                  </div>
                ))}
                <div className="flex items-center gap-2 border-t pt-3">
                  <span className="flex-1 text-sm">Remise{pcart.length > 0 && cart.length > 0 ? <span className="block text-[12px] text-muted-foreground">répartie sur toutes les pièces</span> : null}</span>
                  <Button size="sm" variant={discountPct ? 'ghost' : 'soft'} onClick={() => { setDiscountPct(false); setDiscount(undefined); }}>€</Button>
                  <Button size="sm" variant={discountPct ? 'soft' : 'ghost'} onClick={() => { setDiscountPct(true); setDiscount(undefined); }}>%</Button>
                  {discountPct ? (
                    <Input inputMode="decimal" className="w-28 text-right font-mono" placeholder="0" value={discount === undefined ? '' : String(discount / 100).replace('.', ',')}
                      onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); setDiscount(Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 100) : undefined); }} />
                  ) : (
                    <MoneyInput valueCents={discount} onChangeCents={setDiscount} className="w-28" />
                  )}
                </div>
                <Field label="Ticket par e-mail (facultatif)" hint="Envoyé dès que le téléphone retrouve le réseau.">
                  <Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@exemple.fr" />
                </Field>
              </CardBody>
            )}
          </Card>
          {count > 0 && (
            // Encaissement toujours sous le pouce : total, mode de paiement, bouton (collé en bas pendant qu'on fait défiler le panier).
            <div className="sticky bottom-0 z-10 -mx-3 sm:-mx-4 space-y-3 border-t bg-surface/95 px-3 sm:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:mx-0 md:border md:px-4">
              <div className="flex items-end justify-between gap-3">
                <span className="text-[13px] text-muted-foreground">{discountCents > 0 ? <>Sous-total {money(subtotal)} · remise −{money(discountCents)}</> : `${count} pièce${count > 1 ? 's' : ''}`}</span>
                <span className="display font-mono text-[32px] leading-none">{money(total)}</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {POS_METHODS.map((m) => (
                  <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={cn('flex min-h-14 flex-col items-center justify-center gap-1 border text-[12.5px] [&_svg]:size-5', method === m ? 'border-primary bg-primary-soft font-medium text-primary-strong' : 'bg-surface hover:bg-muted/60')}>
                    {ICON[m]}{PAYMENT_LABEL[m]}
                  </button>
                ))}
              </div>
              {method === 'card' && <p className="text-[12.5px] text-muted-foreground">Encaissez sur votre terminal, puis validez ici.</p>}
              {method === 'cash' && (
                <div className="flex items-center gap-2 text-[13.5px]">
                  <span>Reçu</span>
                  <MoneyInput valueCents={cashIn} onChangeCents={setCashIn} className="w-28" />
                  {cashIn !== undefined && cashIn >= total && <span className="ml-auto">À rendre <strong className="font-mono text-[16px]">{money(cashIn - total)}</strong></span>}
                  {cashIn !== undefined && cashIn < total && <span className="ml-auto text-danger">Manque {money(total - cashIn)}</span>}
                </div>
              )}
              <Button size="lg" className="h-14 w-full text-[16px] pointer-coarse:h-14" onClick={checkout}>Encaisser {money(total)}</Button>
            </div>
          )}
          </div>
        </TabsContent>
        <TabsContent value="cloture" className="mt-4">
          <DayClose fairId={fair?.id} />
        </TabsContent>
      </Tabs>
      {freeSale && fair && <FreeSaleDialog partners={partners} initial={who !== 'all' && who !== ME ? who : partners[0]!.id} onAdd={(l) => setPcart((c) => [...c, { key: `p${++seq}`, ...l }])} onClose={() => setFreeSale(false)} />}
    </div>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** Vente libre d'une partenaire (sans liste préparée) : montant, créatrice, libellé facultatif. */
function FreeSaleDialog({ partners, initial, onAdd, onClose }: { partners: { id: string; name: string }[]; initial: string; onAdd: (l: Omit<PLine, 'key'>) => void; onClose: () => void }) {
  const [partnerId, setPartnerId] = useState(initial);
  const [amount, setAmount] = useState<number | undefined>();
  const [label, setLabel] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Vente libre" description="Une pièce d’une partenaire qui n’est pas dans sa liste.">
        <form className="grid gap-3 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); if (!amount) return; onAdd({ partnerId, label: label.trim() || 'Vente libre', priceCents: amount }); onClose(); }}>
          <Field label="Créatrice">
            <NativeSelect value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Montant"><MoneyInput valueCents={amount} onChangeCents={setAmount} /></Field>
          <Field label="Libellé (facultatif)"><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bague argent" /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!amount}>Ajouter au panier</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Ticket({ sale, onClose }: { sale: PosSale; onClose: () => void }) {
  const fair = useRecord('fairs', sale.fairId);
  const discount = ticketDiscountCents(sale);
  return (
    <Card className="border-success/40 print:border-0 print:shadow-none">
      <CardHeader title={`Ticket ${sale.number}`} description={`${fmtDate(sale.at)} ${fmtTime(sale.at)} · ${PAYMENT_LABEL[sale.method]}${sale.receiptEmail ? ` · e-mail à ${sale.receiptEmail}` : ''}`} />
      <CardBody className="space-y-1 text-[13.5px]">
        {sale.lines.map((l) => <p key={l.pieceId} className="flex justify-between gap-3"><span className="truncate">{l.label}</span><span className="font-mono">{money(l.priceCents)}</span></p>)}
        {(sale.partnerLines ?? []).map((l, i) => <p key={`p${i}`} className="flex justify-between gap-3"><span className="truncate">{l.label} <span className="text-muted-foreground">· {creatorName(fair, l.partnerId)}</span></span><span className="font-mono">{money(l.priceCents)}</span></p>)}
        {discount > 0 && <p className="flex justify-between"><span>Remise</span><span className="font-mono">−{money(discount)}</span></p>}
        <p className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span className="font-mono">{money(paidCents(sale))}</span></p>
        {sale.partnerTotalCents ? <p className="text-[12.5px] text-muted-foreground">Dont {money(sale.partnerTotalCents)} encaissés pour vos partenaires.</p> : null}
        <div className="flex gap-2 pt-2 print:hidden">
          <Button size="sm" variant="outline" onClick={() => window.print()}><Printer /> Imprimer</Button>
          <Button size="sm" variant="ghost" onClick={onClose}>Nouvelle vente</Button>
          <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={async () => { if (await askCancelTicket(sale)) onClose(); }}><Undo2 /> Annuler le ticket</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function DayClose({ fairId }: { fairId?: string }) {
  const sales = useTable('posSales');
  const fair = useRecord('fairs', fairId);
  const [date, setDate] = useState(localToday());
  const sum = useMemo(() => daySummary(sales, date, fairId), [sales, date, fairId]);
  return (
    <Card>
      <CardHeader title="Clôture de journée" description="Total par mode de paiement, à rapprocher de votre caisse et de votre terminal." action={<Button size="sm" variant="ghost" className="print:hidden" onClick={() => window.print()}><Printer /> Imprimer</Button>} />
      <CardBody className="space-y-3 text-[14px]">
        <Field label="Jour" className="max-w-48 print:hidden"><DateInput value={date} onValueChange={(v) => v && setDate(v)} clearable={false} /></Field>
        <p className="font-medium">{fmtDate(date, 'EEEE d MMMM yyyy')}</p>
        {sum.tickets === 0 && sum.refunds.length === 0 ? <p className="text-muted-foreground">Aucun ticket ce jour.</p> : (
          <>
            {sum.byMethod.map((m) => (
              <div key={m.method}>
                <p className="flex justify-between"><span>{PAYMENT_LABEL[m.method]} ({m.count} ticket{m.count > 1 ? 's' : ''})</span><span className="font-mono">{money(m.totalCents)}</span></p>
                {sum.partners.size > 0 && [...sum.partners.entries()].filter(([, p]) => p.byMethod[m.method]).map(([pid, p]) => (
                  <p key={pid} className="flex justify-between pl-3 text-[12.5px] text-muted-foreground"><span>dont {creatorName(fair, pid)}</span><span className="font-mono">{money(p.byMethod[m.method])}</span></p>
                ))}
              </div>
            ))}
            {sum.refunds.length > 0 && <p className="text-[12.5px] text-muted-foreground">Dont rendu pour {sum.refunds.length} ticket{sum.refunds.length > 1 ? 's' : ''} d’un jour précédent annulé{sum.refunds.length > 1 ? 's' : ''} ce jour : −{money(sum.refunds.reduce((n, r) => n + r.totalCents, 0))} ({sum.refunds.map((r) => r.number).join(', ')})</p>}
            <p className="flex justify-between border-t pt-2 text-[16px] font-semibold"><span>Total ({sum.tickets} ticket{sum.tickets > 1 ? 's' : ''}, {sum.pieces} pièce{sum.pieces > 1 ? 's' : ''})</span><span className="font-mono">{money(sum.totalCents)}</span></p>
            {sum.partners.size > 0 && <p className="flex justify-between text-[13px]"><span>Dont vos ventes</span><span className="font-mono">{money(sum.mineCents)}</span></p>}
            {sum.partners.size > 0 && [...sum.partners.entries()].map(([pid, p]) => <p key={pid} className="flex justify-between text-[13px] text-muted-foreground"><span>Dont {creatorName(fair, pid)}</span><span className="font-mono">{money(p.totalCents)}</span></p>)}
            {sum.discountCents > 0 && <p className="text-[12.5px] text-muted-foreground">Dont remises accordées : {money(sum.discountCents)}</p>}
            {sum.cancelled > 0 && <p className="text-[12.5px] text-muted-foreground">{sum.cancelled} ticket{sum.cancelled > 1 ? 's' : ''} annulé{sum.cancelled > 1 ? 's' : ''} ce jour, hors total.</p>}
          </>
        )}
      </CardBody>
      {sum.sales.length > 0 && (
        <>
          <CardHeader title="Tickets du jour" icon={<Receipt />} description="Une erreur, une pièce rendue ? « … » › Annuler le ticket." className="border-t print:hidden" />
          <CardBody className="divide-y p-0 print:hidden">
            {sum.sales.map((t) => <TicketRow key={t.id} ticket={t} showDate={false} />)}
          </CardBody>
        </>
      )}
    </Card>
  );
}
