'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, MapPin, MoreHorizontal, Pencil, Phone, Plus, Receipt, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import type { Counterparty } from '@orfesync/db-local';
import { norm } from '@orfesync/import';
import { db } from '@/lib/data';
import { useRecord, useTable } from '@/lib/hooks';
import { removeWithUndo } from '@/lib/undo';
import { PARTY_KIND_LABEL, partyDeleteBlock, partyName, partyStats, type PartyKind } from '@/lib/domain/suppliers';
import { PartyDialog } from '@/features/suppliers/party-dialog';
import { BackToList } from '@/components/ui/list-tools';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/metal';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><PartySheet /></Suspense>;
}

function PartySheet() {
  const id = useSearchParams().get('id');
  const rec = useRecord('counterparties', id);
  const party = rec && !rec.deletedAt && (rec.kind === 'supplier' || rec.kind === 'individual') ? rec : undefined;
  const all = useTable('counterparties');
  if (!id || (!party && all.length > 0)) {
    return <Card><EmptyState icon={<Truck />} title="Fiche introuvable" action={<Button asChild variant="outline"><Link href="/fournisseurs">Retour aux fournisseurs</Link></Button>} /></Card>;
  }
  if (!party) return null;
  return <PartyDetail party={party} />;
}

function PartyDetail({ party }: { party: Counterparty }) {
  const router = useRouter();
  const purchases = useTable('purchases');
  const expenses = useTable('expenses');
  const [editing, setEditing] = useState(false);
  const kind = party.kind as PartyKind;
  const individual = kind === 'individual';
  const name = partyName(party);

  const s = useMemo(() => partyStats([party], purchases, expenses).get(party.id)!, [party, purchases, expenses]);
  const mine = useMemo(() => purchases.filter((p) => p.counterpartyId === party.id).sort((a, b) => b.at.localeCompare(a.at)), [purchases, party.id]);
  const myExpenses = useMemo(() => (individual ? [] : expenses.filter((e) => !e.purchaseId && norm(e.supplier) === norm(party.name)).sort((a, b) => b.date.localeCompare(a.date))), [expenses, party.name, individual]);
  const newPurchase = `/achats/nouveau?type=${individual ? 'particulier' : 'fournisseur'}&contrepartie=${party.id}`;

  const remove = async () => {
    const block = partyDeleteBlock(db(), party.id);
    if (block) return void toast.error(`Impossible de supprimer « ${name} » : ${block}.`, { duration: 10_000 });
    await removeWithUndo('counterparties', party.id, `« ${name} » supprimé`);
    router.push(`/fournisseurs${individual ? '?type=individual' : ''}`);
  };

  const address = [party.address?.line1, party.address?.line2, [party.address?.postalCode, party.address?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  return (
    <div className="space-y-5">
      <BackToList path="/fournisseurs" label="Fournisseurs" />
      <PageHeader
        title={name}
        description={PARTY_KIND_LABEL[kind]}
        actions={<>
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Modifier</Button>
          <Button asChild><Link href={newPurchase}><Plus /> {individual ? 'Nouveau rachat' : 'Nouvel achat'}</Link></Button>
          <Menu>
            <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Plus d’actions"><MoreHorizontal /></Button></MenuTrigger>
            <MenuContent>
              <MenuItem className="text-danger" onSelect={() => void remove()}><Trash2 />Supprimer la fiche</MenuItem>
            </MenuContent>
          </Menu>
        </>}
      />

      <div className="grid grid-cols-2 gap-px border bg-border sm:grid-cols-4">
        {[
          { label: 'Achats', value: String(s.purchases), href: `/achats?contrepartie=${party.id}` },
          { label: 'Total acheté', value: money(s.totalCents), mono: true },
          ...(individual ? [] : [{ label: 'Dépenses à son nom', value: s.expenses ? money(s.expenseCents) : '—', mono: true }]),
          { label: 'Dernier achat', value: s.lastAt ? fmtDate(s.lastAt.slice(0, 10)) : '—' },
        ].map((k) => {
          const body = (
            <>
              <p className="text-[12.5px] text-muted-foreground">{k.label}</p>
              <p className={k.mono ? 'mt-1 font-mono text-lg tabular-nums' : 'mt-1 text-lg'}>{k.value}</p>
            </>
          );
          return k.href ? <Link key={k.label} href={k.href} className="bg-surface p-4 hover:bg-muted/50">{body}</Link> : <div key={k.label} className="bg-surface p-4">{body}</div>;
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardHeader title="Coordonnées" action={<Button size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil /> Modifier</Button>} />
          <CardBody className="space-y-2 text-[13.5px]">
            {party.email ? <p className="flex items-center gap-2"><Mail className="size-4 text-muted-foreground" /><a className="hover:underline" href={`mailto:${party.email}`}>{party.email}</a></p> : null}
            {party.phone ? <p className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" /><a className="hover:underline" href={`tel:${party.phone.replace(/\s/g, '')}`}>{party.phone}</a></p> : null}
            {address ? <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{address}</p> : null}
            {individual && party.idDocument?.number && <p className="text-muted-foreground">Pièce d’identité n° <span className="font-mono text-foreground">{party.idDocument.number}</span></p>}
            {!party.email && !party.phone && !address && <p className="text-muted-foreground">Aucune coordonnée. <button type="button" className="underline hover:text-foreground" onClick={() => setEditing(true)}>Compléter</button></p>}
            <p className="pt-2 text-[12px] text-muted-foreground">Modifier cette fiche ne change pas le livre de police : chaque écriture garde les informations du jour de l’achat.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={individual ? 'Rachats' : 'Achats'} icon={<ShoppingBag />} action={mine.length > 0 ? <Button asChild size="sm" variant="ghost"><Link href={`/achats?contrepartie=${party.id}`}>Tout voir</Link></Button> : undefined} />
          {mine.length === 0 ? (
            <EmptyState title={individual ? 'Aucun rachat' : 'Aucun achat'} action={<Button asChild variant="outline"><Link href={newPurchase}><Plus /> {individual ? 'Nouveau rachat' : 'Nouvel achat'}</Link></Button>} />
          ) : (
            <ul className="divide-y">
              {mine.slice(0, 20).map((p) => (
                <li key={p.id}>
                  <Link href={`/achats/fiche?id=${p.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13.5px] hover:bg-muted/50 sm:px-5">
                    <span className="w-24 shrink-0 text-muted-foreground">{fmtDate(p.at.slice(0, 10))}</span>
                    <span className="min-w-0 flex-1 truncate"><span className="font-mono text-[12.5px]">{p.number}</span> · {p.lines.map((l) => l.designation).filter(Boolean).join(', ') || `${p.lines.length} ligne${p.lines.length > 1 ? 's' : ''}`}</span>
                    {p.cancelledAt && <StatusPill>Annulé</StatusPill>}
                    <span className={p.cancelledAt ? 'font-mono tabular-nums text-muted-foreground line-through' : 'font-mono tabular-nums'}>{money(p.totalCents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {!individual && myExpenses.length > 0 && (
        <Card>
          <CardHeader title="Dépenses à son nom" icon={<Receipt />} description="Saisies dans Ma compta avec ce nom de fournisseur." />
          <ul className="divide-y">
            {myExpenses.slice(0, 20).map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-[13.5px] sm:px-5">
                <span className="w-24 shrink-0 text-muted-foreground">{fmtDate(e.date)}</span>
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                <span className="font-mono tabular-nums">{money(e.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <PartyDialog open={editing} onOpenChange={setEditing} kind={kind} party={party} />
    </div>
  );
}
