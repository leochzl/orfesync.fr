'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BellRing, ClipboardList, FileText, Gem, MoreHorizontal, Plus, ShoppingCart, Store, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import type { Client } from '@orfesync/db-local';
import type { ConsignmentTerms } from '@orfesync/consignment';
import { db } from '@/lib/data';
import { useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { clientActivity, clientName, saveClient } from '@/lib/domain/clients';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, daysLate, invoiceSummaries, isoDay } from '@/lib/domain/invoices';
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, ORDER_TYPE_LABEL, dueLabel, isActiveOrder, orderProgress } from '@/lib/domain/orders';
import { removeWithUndo } from '@/lib/undo';
import { ClientFields, formToClient } from '@/features/clients/client-form';
import { BackToList } from '@/components/ui/list-tools';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Checkbox, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Fiche /></Suspense>;
}

function Fiche() {
  const id = useSearchParams().get('id');
  const c = useRecord('clients', id);
  if (!c) {
    return (
      <div>
        <Back />
        <EmptyState title="Client introuvable" description="Il a peut-être été supprimé, ou n’est pas encore synchronisé sur cet appareil." />
      </div>
    );
  }
  return <ClientSheet key={c.id} c={c} />;
}

const Back = () => <BackToList path="/clients" label="Clients" className="mb-2" />;

type DocFilter = 'tous' | 'du' | 'devis' | 'factures' | 'avoirs';

function ClientSheet({ c }: { c: Client }) {
  const router = useRouter();
  const w = useWorkshop();
  const invoices = useTable('invoices');
  const orders = useTable('orders');
  const pieces = useTable('pieces');
  const consignments = useTable('consignments');
  const posSales = useTable('posSales');
  const [form, setForm] = useState<Partial<Client> & { ringText?: string }>(c);
  const [dirty, setDirty] = useState(false);
  const [docFilter, setDocFilter] = useState<DocFilter>('tous');
  const [allOrders, setAllOrders] = useState(false);
  useEffect(() => {
    if (!dirty) setForm(c);
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = isoDay();
  const summaries = useMemo(() => invoiceSummaries(invoices, w, today), [invoices, w, today]);
  const docs = useMemo(() => invoices.filter((r) => !r.deletedAt && r.clientId === c.id).sort((a, b) => (b.issuedAt ?? b.createdAt).localeCompare(a.issuedAt ?? a.createdAt)), [invoices, c.id]);
  const myOrders = useMemo(
    () => orders.filter((o) => !o.deletedAt && o.clientId === c.id).sort((a, b) => Number(isActiveOrder(b)) - Number(isActiveOrder(a)) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.createdAt.localeCompare(a.createdAt)),
    [orders, c.id],
  );
  const act = useMemo(() => clientActivity(docs, myOrders, summaries, today).get(c.id), [docs, myOrders, summaries, today, c.id]);
  const bought = useMemo(() => {
    const byId = new Map(pieces.map((p) => [p.id, p]));
    return docs
      .filter((r) => r.kind === 'invoice' && r.status !== 'draft')
      .flatMap((r) => r.lines.map((l) => ({ l, r, p: l.pieceId ? byId.get(l.pieceId) : undefined })))
      .filter((x) => x.l.nature === 'sale');
  }, [docs, pieces]);
  const deposits = useMemo(() => consignments.filter((x) => !x.deletedAt && x.shopId === c.id), [consignments, c.id]);
  /** Achats en caisse ou en ligne (commandes de la boutique importées, docs/11_ESHOP.md §4). */
  const tickets = useMemo(() => posSales.filter((x) => !x.deletedAt && x.clientId === c.id && !x.cancelledAt).sort((a, b) => b.at.localeCompare(a.at)), [posSales, c.id]);
  const b2b = form.kind === 'b2b';

  // « À faire » pour ce client : impayés, commandes prêtes ou en retard, devis sans réponse.
  const unpaid = docs.filter((r) => (r.kind === 'invoice' || r.kind === 'deposit') && (summaries.get(r.id)?.balanceCents ?? 0) > 0 && r.status !== 'draft' && r.status !== 'cancelled');
  const ready = myOrders.filter((o) => o.status === 'ready');
  const lateOrders = myOrders.filter((o) => o.status === 'open' && orderProgress(o, today).late);
  const pendingQuotes = docs.filter((r) => r.kind === 'quote' && summaries.get(r.id)?.status === 'quote');
  const drafts = docs.filter((r) => r.status === 'draft');
  const todo = unpaid.length + ready.length + lateOrders.length + pendingQuotes.length + drafts.length;

  const DOC_MATCH: Record<DocFilter, (r: (typeof docs)[number]) => boolean> = {
    tous: () => true,
    du: (r) => unpaid.includes(r),
    devis: (r) => r.kind === 'quote',
    factures: (r) => r.kind === 'invoice' || r.kind === 'deposit',
    avoirs: (r) => r.kind === 'credit_note',
  };
  const shownDocs = docs.filter(DOC_MATCH[docFilter]);
  const activeOrders = myOrders.filter(isActiveOrder);
  const shownOrders = allOrders || activeOrders.length === 0 ? myOrders : activeOrders;

  async function save() {
    try {
      await saveClient(db(), c.id, formToClient(form));
      setDirty(false);
      toast.success('Fiche enregistrée');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function remove() {
    if (docs.some((r) => r.status !== 'draft') || myOrders.length || deposits.length) return void toast.error('Ce client a des documents, commandes ou dépôts : il reste dans l’historique.');
    await removeWithUndo('clients', c.id, `${clientName(c)} supprimé`);
    router.replace('/clients');
  }

  const summary = [
    c.kind === 'b2b' ? 'Boutique' : 'Particulier',
    act?.spentCents ? `${money(act.spentCents)} facturés` : '',
    act?.lastPurchaseAt ? `dernier achat le ${fmtDate(act.lastPurchaseAt)}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className="min-w-0">
      <Back />
      <PageHeader title={clientName(c)} description={summary}
        actions={<>
          <Button asChild variant="outline"><Link href={`/commandes/fiche?nouveau=1&client=${c.id}`}><ClipboardList />Commande</Link></Button>
          <Button asChild variant="outline"><Link href={`/factures/fiche?nouveau=1&type=quote&client=${c.id}`}><FileText />Devis</Link></Button>
          <Button asChild><Link href={`/factures/fiche?nouveau=1&client=${c.id}`}><Plus />Facture</Link></Button>
          <Menu>
            <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Plus d’actions"><MoreHorizontal /></Button></MenuTrigger>
            <MenuContent>
              <MenuItem className="text-danger" onSelect={() => void remove()}><Trash2 />Supprimer le client</MenuItem>
            </MenuContent>
          </Menu>
        </>} />

      {todo > 0 && (
        <Card className="mb-5 border-primary/30">
          <CardHeader title="À faire" icon={<BellRing />} description={act?.dueCents ? `Reste dû : ${money(act.dueCents)}` : undefined} />
          <CardBody className="divide-y p-0">
            {unpaid.map((r) => {
              const s = summaries.get(r.id)!;
              const late = daysLate(r.dueAt, today);
              return (
                <TodoRow key={r.id} href={`/factures/fiche?id=${r.id}`} icon={<Wallet />} tone={late ? 'danger' : 'warning'}
                  title={`${KIND_LABEL[r.kind]} ${r.number ?? ''} : ${money(s.balanceCents)} à encaisser`}
                  sub={late ? `Échue depuis ${late} j${(r.remindersSent?.length ?? 0) ? ` · ${r.remindersSent!.length} relance(s) envoyée(s)` : ' · à relancer'}` : r.dueAt ? `Échéance le ${fmtDate(r.dueAt)}` : `Émise le ${fmtDate(r.issuedAt)}`}
                  action={late ? 'Relancer' : 'Encaisser'} />
              );
            })}
            {ready.map((o) => <TodoRow key={o.id} href={`/commandes/fiche?id=${o.id}`} icon={<ClipboardList />} tone="primary" title={`Commande prête à remettre : ${o.title}`} sub={`${o.number}${o.dueDate ? ` · promise pour le ${fmtDate(o.dueDate, 'd MMM')}` : ''}`} action="Ouvrir" />)}
            {lateOrders.map((o) => <TodoRow key={o.id} href={`/commandes/fiche?id=${o.id}`} icon={<ClipboardList />} tone="danger" title={`Commande en retard : ${o.title}`} sub={`${o.number} · ${dueLabel(orderProgress(o, today).daysLeft)}${orderProgress(o, today).next ? ` · prochaine étape : ${orderProgress(o, today).next}` : ''}`} action="Ouvrir" />)}
            {pendingQuotes.map((r) => <TodoRow key={r.id} href={`/factures/fiche?id=${r.id}`} icon={<FileText />} tone="muted" title={`Devis ${r.number} en attente de réponse`} sub={`${money(summaries.get(r.id)!.totalCents)} · envoyé le ${fmtDate(r.issuedAt)}${r.dueAt ? ` · valable jusqu’au ${fmtDate(r.dueAt)}` : ''}`} action="Voir" />)}
            {drafts.map((r) => <TodoRow key={r.id} href={`/factures/fiche?id=${r.id}`} icon={<FileText />} tone="muted" title={`${KIND_LABEL[r.kind]} en brouillon`} sub={`${money(summaries.get(r.id)?.totalCents)} · à terminer et émettre`} action="Reprendre" />)}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="grid content-start gap-5">
          <Card>
            <CardHeader title="Coordonnées" action={dirty && <Button size="sm" onClick={save}>Enregistrer</Button>} />
            <CardBody>
              <ClientFields value={form} onChange={(v) => { setForm(v); setDirty(true); }} />
              <div className="mt-4 flex justify-end">
                <Button onClick={save} disabled={!dirty}>Enregistrer</Button>
              </div>
            </CardBody>
          </Card>
          {b2b && <ConsignmentDefaults c={c} />}
        </div>

        <div className="grid content-start gap-5">
          <Card>
            <CardHeader title="Commandes" icon={<ClipboardList />}
              description={myOrders.length ? `${activeOrders.length} en cours sur ${myOrders.length}` : undefined}
              action={<Button asChild size="sm" variant="ghost"><Link href={`/commandes/fiche?nouveau=1&client=${c.id}`}><Plus />Nouvelle</Link></Button>} />
            <CardBody className="divide-y p-0">
              {myOrders.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucune commande.</p>}
              {shownOrders.map((o) => {
                const p = orderProgress(o, today);
                return (
                  <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <span className="font-mono text-[12px]">{o.number}</span>
                    <span className="min-w-0 flex-1 truncate">{o.title} <span className="text-[12px] text-muted-foreground">· {ORDER_TYPE_LABEL[o.type]}</span>
                      {p.daysLeft !== undefined && <span className={cn('block text-[12px]', p.late ? 'font-medium text-danger' : 'text-muted-foreground')}>{dueLabel(p.daysLeft)} · {p.done}/{p.total} étapes</span>}
                    </span>
                    <StatusPill tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</StatusPill>
                  </Link>
                );
              })}
              {activeOrders.length > 0 && activeOrders.length < myOrders.length && (
                <button type="button" className="w-full px-5 py-2.5 text-left text-[13px] text-primary-strong hover:bg-muted/60 pointer-coarse:py-3.5" onClick={() => setAllOrders((v) => !v)}>
                  {allOrders ? 'Seulement les commandes en cours' : `Voir aussi les ${myOrders.length - activeOrders.length} commande(s) terminée(s)`}
                </button>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Devis et factures" icon={<FileText />} description={docs.length ? `${docs.length} document${docs.length > 1 ? 's' : ''}` : undefined} />
            {docs.length > 3 && (
              <div className="px-5 pb-3">
                <FilterChips<DocFilter> label="Filtrer les documents" value={docFilter} onChange={setDocFilter} options={[
                  { value: 'tous', label: 'Tous', count: docs.length },
                  { value: 'du', label: 'À encaisser', count: unpaid.length, tone: 'danger' },
                  { value: 'devis', label: 'Devis', count: docs.filter(DOC_MATCH.devis).length },
                  { value: 'factures', label: 'Factures', count: docs.filter(DOC_MATCH.factures).length },
                  { value: 'avoirs', label: 'Avoirs', count: docs.filter(DOC_MATCH.avoirs).length },
                ]} />
              </div>
            )}
            <CardBody className="divide-y p-0">
              {docs.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucun document.</p>}
              {docs.length > 0 && shownDocs.length === 0 && <p className="px-5 py-4 text-[13.5px] text-muted-foreground">Rien dans ce filtre.</p>}
              {shownDocs.map((r) => {
                const s = summaries.get(r.id);
                if (!s) return null;
                return (
                  <Link key={r.id} href={`/factures/fiche?id=${r.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <span className="w-32 font-mono text-[12px]">{r.number ?? 'Brouillon'}<span className="block text-[11px] text-muted-foreground">{KIND_LABEL[r.kind]}</span></span>
                    <span className="flex-1 text-[12.5px] text-muted-foreground">{r.issuedAt ? fmtDate(r.issuedAt) : ''}</span>
                    <span className="text-right font-mono text-[13px]">{money(r.kind === 'credit_note' ? -s.totalCents : s.totalCents)}{s.balanceCents > 0 && s.balanceCents !== s.totalCents && r.kind !== 'credit_note' && <span className="block text-[11.5px] text-muted-foreground">reste {money(s.balanceCents)}</span>}</span>
                    <StatusPill tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</StatusPill>
                  </Link>
                );
              })}
            </CardBody>
          </Card>
          {tickets.length > 0 && (
            <Card>
              <CardHeader title="Achats en ligne et en caisse" icon={<ShoppingCart />} description={`${tickets.length} achat${tickets.length > 1 ? 's' : ''} · ${money(tickets.reduce((n, t) => n + t.totalCents, 0))}`} />
              <CardBody className="divide-y p-0">
                {tickets.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{t.lines.map((l) => l.label).join(', ') || 'Ticket'}</p>
                      <p className="text-[12px] text-muted-foreground">{fmtDate(t.at, 'd MMM yyyy')} · {t.channel === 'eshop' ? `en ligne${t.externalRef ? ` n° ${t.externalRef}` : ''}` : `ticket ${t.number}`}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[13px] tabular">{money(t.totalCents)}</span>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
          {bought.length > 0 && (
            <Card>
              <CardHeader title="Bijoux achetés" icon={<Gem />} description={`${bought.length} ligne${bought.length > 1 ? 's' : ''}`} />
              <CardBody className="divide-y p-0">
                {bought.map(({ l, r, p }, i) => (
                  <div key={`${r.id}-${i}`} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{l.label}{p && <Link href={`/pieces/fiche?id=${p.id}`} className="ml-2 font-mono text-[12px] text-muted-foreground hover:underline">{p.ref}</Link>}</span>
                    {p && <MetalBadge metal={p.metal} fineness={p.fineness} />}
                    <span className="text-[12.5px] text-muted-foreground">{fmtDate(r.issuedAt, 'MMM yyyy')}</span>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
          {b2b && (
            <Card>
              <CardHeader title="Dépôts" icon={<Store />} action={<Button asChild size="sm" variant="ghost"><Link href="/confies">Confiés</Link></Button>} />
              <CardBody className="divide-y p-0">
                {deposits.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucun dépôt chez cette boutique.</p>}
                {deposits.map((d) => (
                  <Link key={d.id} href={`/confies/depot?id=${d.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <span className="font-mono text-[12px]">{d.number}</span>
                    <span className="flex-1 text-[13px] text-muted-foreground">{fmtDate(d.startDate)} → {fmtDate(d.dueDate)}</span>
                    <span className="text-[12.5px]">{d.pieces.length} pièce(s)</span>
                  </Link>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function TodoRow({ href, icon, title, sub, action, tone }: { href: string; icon: React.ReactNode; title: string; sub: string; action: string; tone: 'danger' | 'warning' | 'primary' | 'muted' }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60 pointer-coarse:py-3.5">
      <span className={cn('shrink-0 [&_svg]:size-4', tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : tone === 'primary' ? 'text-primary-strong' : 'text-muted-foreground')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[14px]', tone === 'danger' && 'font-medium')}>{title}</span>
        <span className="block truncate text-[12.5px] text-muted-foreground">{sub}</span>
      </span>
      <span className="shrink-0 text-[13px] font-medium text-primary-strong">{action} ›</span>
    </Link>
  );
}

type Defaults = NonNullable<Client['consignment']>;

/** Conditions de dépôt par défaut d'une boutique (reprises à la préparation d'un dépôt). */
function ConsignmentDefaults({ c }: { c: Client }) {
  const [v, setV] = useState<Defaults>(c.consignment ?? { terms: { mode: 'commission', ratePct: 40 }, defaultDays: 90, statementEvery: 'monthly' });
  const set = (p: Partial<Defaults>) => setV((x) => ({ ...x, ...p }));
  const terms = v.terms;
  return (
    <Card>
      <CardHeader title="Conditions de dépôt par défaut" icon={<Store />} description="Proposées à chaque nouveau dépôt chez cette boutique ; modifiables dépôt par dépôt." />
      <CardBody className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mode">
            <NativeSelect value={terms.mode} onChange={(e) => set({ terms: (e.target.value === 'wholesale' ? { mode: 'wholesale' } : { mode: 'commission', ratePct: 40 }) as ConsignmentTerms })}>
              <option value="commission">Commission sur le prix public</option>
              <option value="wholesale">Prix pro (la boutique paie le prix pro)</option>
            </NativeSelect>
          </Field>
          {terms.mode === 'commission' && (
            <Field label="Commission de la boutique (%)"><Input inputMode="decimal" value={String(terms.ratePct).replace('.', ',')} onChange={(e) => set({ terms: { mode: 'commission', ratePct: Number(e.target.value.replace(',', '.')) || 0 } })} /></Field>
          )}
          <Field label="Durée du dépôt (jours)"><Input inputMode="numeric" value={v.defaultDays} onChange={(e) => set({ defaultDays: Number(e.target.value) || 0 })} /></Field>
          <Field label="Relevé des ventes">
            <NativeSelect value={v.statementEvery ?? 'monthly'} onChange={(e) => set({ statementEvery: e.target.value as Defaults['statementEvery'] })}>
              <option value="monthly">Chaque mois</option>
              <option value="on_demand">À la demande</option>
            </NativeSelect>
          </Field>
        </div>
        <Checkbox checked={!!v.publicPriceImposed} onChange={(e) => set({ publicPriceImposed: e.target.checked })} label="Prix public imposé à la boutique" />
        <Field label="Conditions particulières"><Textarea value={v.conditions ?? ''} onChange={(e) => set({ conditions: e.target.value })} placeholder="Assurance, vitrine dédiée, casse…" /></Field>
        <div className="flex justify-end"><Button variant="outline" onClick={async () => { await db().update('clients', c.id, { consignment: v }); toast.success('Conditions enregistrées'); }}>Enregistrer les conditions</Button></div>
      </CardBody>
    </Card>
  );
}
