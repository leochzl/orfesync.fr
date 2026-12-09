'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ClipboardList, FileText, Gem, Plus, Store, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Client } from '@orfesync/db-local';
import type { ConsignmentTerms } from '@orfesync/consignment';
import { db } from '@/lib/data';
import { useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { clientName, saveClient } from '@/lib/domain/clients';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, displayStatus, totalsOf } from '@/lib/domain/invoices';
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, ORDER_TYPE_LABEL } from '@/lib/domain/orders';
import { ClientFields, formToClient } from '@/features/clients/client-form';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Checkbox, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { MetalBadge, StatusPill } from '@/components/metal';
import { fmtDate, money } from '@/lib/utils';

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

const Back = () => <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2"><Link href="/clients"><ChevronLeft />Clients</Link></Button>;

function ClientSheet({ c }: { c: Client }) {
  const router = useRouter();
  const w = useWorkshop();
  const invoices = useTable('invoices');
  const orders = useTable('orders');
  const pieces = useTable('pieces');
  const consignments = useTable('consignments');
  const [form, setForm] = useState<Partial<Client> & { ringText?: string }>(c);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setForm(c);
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  const docs = useMemo(() => invoices.filter((r) => !r.deletedAt && r.clientId === c.id).sort((a, b) => (b.issuedAt ?? b.createdAt).localeCompare(a.issuedAt ?? a.createdAt)), [invoices, c.id]);
  const myOrders = useMemo(() => orders.filter((o) => !o.deletedAt && o.clientId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [orders, c.id]);
  const bought = useMemo(() => {
    const byId = new Map(pieces.map((p) => [p.id, p]));
    return docs
      .filter((r) => r.kind === 'invoice' && r.status !== 'draft')
      .flatMap((r) => r.lines.map((l) => ({ l, r, p: l.pieceId ? byId.get(l.pieceId) : undefined })))
      .filter((x) => x.l.nature === 'sale');
  }, [docs, pieces]);
  const deposits = useMemo(() => consignments.filter((x) => !x.deletedAt && x.shopId === c.id), [consignments, c.id]);
  const spent = docs.filter((r) => r.status !== 'draft' && (r.kind === 'invoice' || r.kind === 'credit_note')).reduce((s, r) => s + (r.kind === 'credit_note' ? -1 : 1) * totalsOf(r, w).ttcCents, 0);
  const b2b = form.kind === 'b2b';

  async function save() {
    try {
      await saveClient(db(), c.id, formToClient(form));
      setDirty(false);
      toast.success('Fiche enregistrée');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="min-w-0">
      <Back />
      <PageHeader title={clientName(c)} description={`${c.kind === 'b2b' ? 'Boutique' : 'Particulier'}${spent ? ` · ${money(spent)} facturés` : ''}`}
        actions={<>
          <Button asChild variant="outline"><Link href={`/commandes/fiche?nouveau=1&client=${c.id}`}><ClipboardList />Commande</Link></Button>
          <Button asChild variant="outline"><Link href={`/factures/fiche?nouveau=1&type=quote&client=${c.id}`}><FileText />Devis</Link></Button>
          <Button asChild><Link href={`/factures/fiche?nouveau=1&client=${c.id}`}><Plus />Facture</Link></Button>
        </>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="grid content-start gap-5">
          <Card>
            <CardHeader title="Coordonnées" action={dirty && <Button size="sm" onClick={save}>Enregistrer</Button>} />
            <CardBody>
              <ClientFields value={form} onChange={(v) => { setForm(v); setDirty(true); }} />
              <div className="mt-4 flex justify-between">
                <Button variant="ghost" className="text-danger" onClick={async () => {
                  if (docs.some((r) => r.status !== 'draft') || myOrders.length || deposits.length) return void toast.error('Ce client a des documents, commandes ou dépôts : il reste dans l’historique.');
                  if (!confirm('Supprimer ce client ?')) return;
                  await db().remove('clients', c.id);
                  router.replace('/clients');
                }}><Trash2 />Supprimer</Button>
                <Button onClick={save} disabled={!dirty}>Enregistrer</Button>
              </div>
            </CardBody>
          </Card>
          {b2b && <ConsignmentDefaults c={c} />}
        </div>

        <div className="grid content-start gap-5">
          <Card>
            <CardHeader title="Commandes" icon={<ClipboardList />} action={<Button asChild size="sm" variant="ghost"><Link href={`/commandes/fiche?nouveau=1&client=${c.id}`}><Plus />Nouvelle</Link></Button>} />
            <CardBody className="divide-y p-0">
              {myOrders.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucune commande.</p>}
              {myOrders.map((o) => (
                <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                  <span className="font-mono text-[12px]">{o.number}</span>
                  <span className="min-w-0 flex-1 truncate">{o.title} <span className="text-[12px] text-muted-foreground">· {ORDER_TYPE_LABEL[o.type]}</span></span>
                  <StatusPill tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</StatusPill>
                </Link>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Devis et factures" icon={<FileText />} />
            <CardBody className="divide-y p-0">
              {docs.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucun document.</p>}
              {docs.map((r) => {
                const s = displayStatus(r, invoices, w);
                return (
                  <Link key={r.id} href={`/factures/fiche?id=${r.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <span className="w-32 font-mono text-[12px]">{r.number ?? 'Brouillon'}<span className="block text-[11px] text-muted-foreground">{KIND_LABEL[r.kind]}</span></span>
                    <span className="flex-1 text-[12.5px] text-muted-foreground">{r.issuedAt ? fmtDate(r.issuedAt) : ''}</span>
                    <span className="font-mono text-[13px]">{money(totalsOf(r, w).ttcCents)}</span>
                    <StatusPill tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</StatusPill>
                  </Link>
                );
              })}
            </CardBody>
          </Card>
          {bought.length > 0 && (
            <Card>
              <CardHeader title="Bijoux achetés" icon={<Gem />} />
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
