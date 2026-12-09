'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Banknote, CreditCard, Landmark, MoreHorizontal, Printer, ShoppingBag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentMethod } from '@orfesync/stock';
import type { Piece, PosSale } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { canSell, daySummary, PAYMENT_LABEL, POS_METHODS, recordPosSale } from '@/lib/domain/pos';
import { fairPieceIds } from '@/lib/domain/fairs';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { MoneyInput } from '@/components/metal';
import { BlobImage } from '@/components/photo-picker';
import { cn, fmtDate, fmtTime, money, today as localToday } from '@/lib/utils';
import { RefInput } from '@/features/consignment/ref-input';

const ICON: Record<PaymentMethod, React.ReactNode> = { cash: <Banknote />, card: <CreditCard />, transfer: <Landmark />, cheque: <Landmark />, other: <MoreHorizontal /> };

interface Line { pieceId: string; priceCents: number }

/** Caisse de salon (téléphone, hors ligne) : panier, remise, encaissement, ticket, clôture de journée. */
export function Register({ fairId, preset }: { fairId?: string; preset: string[] }) {
  const fair = useRecord('fairs', fairId);
  const pieces = useById('pieces');
  const movements = useTable('movements');
  const [tab, setTab] = useState('caisse');
  const [cart, setCart] = useState<Line[]>([]);
  const [discount, setDiscount] = useState<number | undefined>();
  const [discountPct, setDiscountPct] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [email, setEmail] = useState('');
  const [last, setLast] = useState<PosSale | null>(null);
  const [presetDone, setPresetDone] = useState(false);

  const lot = useMemo(() => (fair ? fairPieceIds(db(), fair).map((id) => pieces.get(id)).filter((p): p is Piece => !!p) : []), [fair, pieces, movements]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (refs: string[]) => {
    const store = db();
    const next = [...cart];
    for (const r of refs) {
      const p = pieces.get(r) ?? [...pieces.values()].find((x) => !x.deletedAt && x.ref.toUpperCase() === r.toUpperCase());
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

  const subtotal = cart.reduce((n, l) => n + l.priceCents, 0);
  const discountCents = Math.min(subtotal, discountPct ? Math.round((subtotal * (discount ?? 0)) / 10_000) : discount ?? 0);
  const total = subtotal - discountCents;

  async function checkout() {
    try {
      const sale = await recordPosSale(db(), { fairId: fair?.id, lines: cart, discountCents, method, receiptEmail: email.trim() || undefined });
      setLast(sale);
      setCart([]);
      setDiscount(undefined);
      setEmail('');
      toast.success(`Ticket ${sale.number} : ${money(sale.totalCents)}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href={fair ? `/salons/fiche?id=${fair.id}` : '/salons'} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {fair ? fair.name : 'Salons'}</Link>
      <PageHeader title="Caisse" description={fair ? `${fair.name} · fonctionne sans réseau` : 'Vente directe depuis l’atelier · fonctionne sans réseau'} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="caisse">Encaisser</TabsTrigger>
          <TabsTrigger value="cloture">Clôture de journée</TabsTrigger>
        </TabsList>
        <TabsContent value="caisse" className="mt-4 space-y-4">
          {last && <Ticket sale={last} onClose={() => setLast(null)} />}
          <Card>
            <CardBody className="space-y-3 pt-4">
              <RefInput autoFocus onRefs={add} placeholder="Scannez l’étiquette ou tapez la référence" />
              {lot.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {lot.filter((p) => !cart.some((l) => l.pieceId === p.id)).map((p) => (
                    <button key={p.id} type="button" onClick={() => add([p.id])} className="flex w-24 shrink-0 flex-col items-center gap-1 border p-1.5 text-center hover:bg-muted/60">
                      <BlobImage id={p.photoBlobIds[0]} thumb className="size-14 border object-cover" />
                      <span className="w-full truncate text-[11.5px]">{p.label}</span>
                      <span className="font-mono text-[11.5px]">{money(p.pricePublicCents)}</span>
                    </button>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Panier" icon={<ShoppingBag />} description={cart.length ? `${cart.length} pièce(s)` : 'Vide'} />
            <CardBody className="space-y-3">
              {cart.map((l) => {
                const p = pieces.get(l.pieceId);
                return (
                  <div key={l.pieceId} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p?.label}</p>
                      <p className="font-mono text-[12px] text-muted-foreground">{p?.ref}</p>
                    </div>
                    <MoneyInput valueCents={l.priceCents} onChangeCents={(v) => setCart(cart.map((x) => (x.pieceId === l.pieceId ? { ...x, priceCents: v ?? 0 } : x)))} className="w-28" />
                    <Button size="icon-sm" variant="ghost" aria-label="Retirer" onClick={() => setCart(cart.filter((x) => x.pieceId !== l.pieceId))}><Trash2 /></Button>
                  </div>
                );
              })}
              {cart.length > 0 && (
                <>
                  <div className="flex items-center gap-2 border-t pt-3">
                    <span className="flex-1 text-sm">Remise</span>
                    <Button size="sm" variant={discountPct ? 'ghost' : 'soft'} onClick={() => { setDiscountPct(false); setDiscount(undefined); }}>€</Button>
                    <Button size="sm" variant={discountPct ? 'soft' : 'ghost'} onClick={() => { setDiscountPct(true); setDiscount(undefined); }}>%</Button>
                    {discountPct ? (
                      <Input inputMode="decimal" className="w-28 text-right font-mono" placeholder="0" value={discount === undefined ? '' : String(discount / 100).replace('.', ',')}
                        onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); setDiscount(Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 100) : undefined); }} />
                    ) : (
                      <MoneyInput valueCents={discount} onChangeCents={setDiscount} className="w-28" />
                    )}
                  </div>
                  <div className="flex items-end justify-between border-t pt-3">
                    <span className="text-sm text-muted-foreground">{discountCents > 0 && <>Sous-total {money(subtotal)} · remise −{money(discountCents)}</>}</span>
                    <span className="display font-mono text-[32px] leading-none">{money(total)}</span>
                  </div>
                </>
              )}
            </CardBody>
          </Card>
          {cart.length > 0 && (
            <Card>
              <CardBody className="space-y-3 pt-4">
                <div className="grid grid-cols-4 gap-2">
                  {POS_METHODS.map((m) => (
                    <button key={m} type="button" onClick={() => setMethod(m)} className={cn('flex flex-col items-center gap-1 border py-3 text-[12.5px] [&_svg]:size-5', method === m ? 'border-primary bg-primary-soft font-medium text-primary-strong' : 'hover:bg-muted/60')}>
                      {ICON[m]}{PAYMENT_LABEL[m]}
                    </button>
                  ))}
                </div>
                {method === 'card' && <p className="text-[12.5px] text-muted-foreground">Encaissez sur votre terminal, puis validez ici.</p>}
                <Field label="Ticket par e-mail (facultatif)" hint="Envoyé dès que le téléphone retrouve le réseau.">
                  <Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@exemple.fr" />
                </Field>
                <Button size="lg" className="w-full" onClick={checkout}>Encaisser {money(total)}</Button>
              </CardBody>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="cloture" className="mt-4">
          <DayClose fairId={fair?.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Ticket({ sale, onClose }: { sale: PosSale; onClose: () => void }) {
  return (
    <Card className="border-success/40 print:border-0 print:shadow-none">
      <CardHeader title={`Ticket ${sale.number}`} description={`${fmtDate(sale.at)} ${fmtTime(sale.at)} · ${PAYMENT_LABEL[sale.method]}${sale.receiptEmail ? ` · e-mail à ${sale.receiptEmail}` : ''}`} />
      <CardBody className="space-y-1 text-[13.5px]">
        {sale.lines.map((l) => <p key={l.pieceId} className="flex justify-between gap-3"><span className="truncate">{l.label}</span><span className="font-mono">{money(l.priceCents)}</span></p>)}
        {sale.discountCents > 0 && <p className="flex justify-between"><span>Remise</span><span className="font-mono">−{money(sale.discountCents)}</span></p>}
        <p className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span className="font-mono">{money(sale.totalCents)}</span></p>
        <div className="flex gap-2 pt-2 print:hidden">
          <Button size="sm" variant="outline" onClick={() => window.print()}><Printer /> Imprimer</Button>
          <Button size="sm" variant="ghost" onClick={onClose}>Nouvelle vente</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function DayClose({ fairId }: { fairId?: string }) {
  const sales = useTable('posSales');
  const [date, setDate] = useState(localToday());
  const sum = useMemo(() => daySummary(sales, date, fairId), [sales, date, fairId]);
  return (
    <Card>
      <CardHeader title="Clôture de journée" description="Total par mode de paiement, à rapprocher de votre caisse et de votre terminal." action={<Button size="sm" variant="ghost" className="print:hidden" onClick={() => window.print()}><Printer /> Imprimer</Button>} />
      <CardBody className="space-y-3 text-[14px]">
        <Field label="Jour" className="max-w-48 print:hidden"><DateInput value={date} onValueChange={(v) => v && setDate(v)} clearable={false} /></Field>
        <p className="font-medium">{fmtDate(date, 'EEEE d MMMM yyyy')}</p>
        {sum.tickets === 0 ? <p className="text-muted-foreground">Aucun ticket ce jour.</p> : (
          <>
            {sum.byMethod.map((m) => (
              <p key={m.method} className="flex justify-between"><span>{PAYMENT_LABEL[m.method]} ({m.count} ticket{m.count > 1 ? 's' : ''})</span><span className="font-mono">{money(m.totalCents)}</span></p>
            ))}
            <p className="flex justify-between border-t pt-2 text-[16px] font-semibold"><span>Total ({sum.tickets} tickets, {sum.pieces} pièces)</span><span className="font-mono">{money(sum.totalCents)}</span></p>
            {sum.discountCents > 0 && <p className="text-[12.5px] text-muted-foreground">Dont remises accordées : {money(sum.discountCents)}</p>}
          </>
        )}
      </CardBody>
    </Card>
  );
}
