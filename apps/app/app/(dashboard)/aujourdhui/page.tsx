'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { AlertTriangle, CalendarClock, ClipboardList, Coins, Gem, Receipt, Store, Tent } from 'lucide-react';
import { formatGrams, METAL_LABEL, type PreciousMetal } from '@orfesync/metals';
import { stockAlerts } from '@orfesync/stock';
import { periodsFor } from '@orfesync/finance';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { hiddenModules, workshopName } from '@/lib/domain/workshop';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';

const addDays = (iso: string, n: number) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);

/** Ma journée (docs/4_UI_UX.md §5.2) : cartes empilées, une carte vide n'apparaît pas. */
export default function Today() {
  const w = useWorkshop();
  const hidden = hiddenModules(w);
  const today = localToday();
  const orders = useTable('orders');
  const clients = useTable('clients');
  const consignments = useTable('consignments');
  const invoices = useTable('invoices');
  const fairs = useTable('fairs');
  const materials = useTable('materials');
  const movements = useTable('movements');
  const { byMetal } = useMetalPrices();
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, [c.firstName, c.name].filter(Boolean).join(' ')])), [clients]);

  const openOrders = useMemo(() => orders.filter((o) => !o.deletedAt && (o.status === 'open' || o.status === 'ready')).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 6), [orders]);
  const deposits = useMemo(() => consignments.filter((c) => !c.deletedAt && c.status === 'active' && c.dueDate <= addDays(today, 14)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [consignments, today]);
  const unpaid = useMemo(() => invoices.filter((i) => !i.deletedAt && i.kind === 'invoice' && i.status === 'issued' && i.dueAt && i.dueAt < today).sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? '')), [invoices, today]);
  const nextFair = useMemo(() => fairs.filter((f) => !f.deletedAt && f.status !== 'closed' && f.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0], [fairs, today]);
  const alerts = useMemo(() => stockAlerts(materials.filter((m) => !m.deletedAt && !m.archived), movements.filter((m) => !m.deletedAt)), [materials, movements]);
  const matName = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const urssaf = useMemo(() => {
    if (w.statut !== 'micro') return null;
    const y = Number(today.slice(0, 4));
    const periods = [...periodsFor(y - 1, w.urssafFrequency), ...periodsFor(y, w.urssafFrequency)];
    const p = periods.find((x) => x.to < today && x.deadline >= today);
    if (!p) return null;
    const daysLeft = Math.round((new Date(p.deadline).getTime() - new Date(today).getTime()) / 864e5);
    return daysLeft <= 31 ? { ...p, daysLeft } : null;
  }, [w.statut, w.urssafFrequency, today]);
  const metals: PreciousMetal[] = ['au', 'ag', 'pt'];

  const hour = new Date().getHours();
  return (
    <div className="space-y-5">
      <PageHeader title={`${hour < 18 ? 'Bonjour' : 'Bonsoir'}, ${workshopName(w)}`} description={fmtDate(today, 'EEEE d MMMM yyyy')} />
      <div className="grid gap-5 lg:grid-cols-2">
        {!hidden.has('commandes') && openOrders.length > 0 && (
          <Card>
            <CardHeader title="Commandes à avancer" icon={<ClipboardList />} action={<Button asChild size="sm" variant="ghost"><Link href="/commandes">Tout voir</Link></Button>} />
            <CardBody className="divide-y p-0">
              {openOrders.map((o) => {
                const step = o.steps.find((s) => !s.done);
                return (
                  <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{o.title}</p>
                      <p className="truncate text-[12.5px] text-muted-foreground">{clientName.get(o.clientId)} · {o.status === 'ready' ? 'Prête à livrer' : step ? `Prochaine étape : ${step.label}` : 'À livrer'}</p>
                    </div>
                    {o.dueDate && <span className={cn('text-[12.5px]', o.dueDate < today ? 'font-medium text-danger' : 'text-muted-foreground')}>{fmtDate(o.dueDate, 'd MMM')}</span>}
                  </Link>
                );
              })}
            </CardBody>
          </Card>
        )}
        {!hidden.has('confies') && deposits.length > 0 && (
          <Card>
            <CardHeader title="Dépôts arrivant à échéance" icon={<Store />} action={<Button asChild size="sm" variant="ghost"><Link href="/confies">Confiés</Link></Button>} />
            <CardBody className="divide-y p-0">
              {deposits.map((c) => (
                <Link key={c.id} href={`/confies/depot?id=${c.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                  <span className="font-mono text-xs">{c.number}</span>
                  <span className="min-w-0 flex-1 truncate">{clientName.get(c.shopId)}</span>
                  <span className={cn('text-[12.5px]', c.dueDate < today ? 'font-medium text-danger' : 'text-muted-foreground')}>{c.dueDate < today ? 'Échu le ' : 'Le '}{fmtDate(c.dueDate, 'd MMM')}</span>
                </Link>
              ))}
            </CardBody>
          </Card>
        )}
        {unpaid.length > 0 && (
          <Card>
            <CardHeader title="Factures impayées" icon={<Receipt />} action={<Button asChild size="sm" variant="ghost"><Link href="/factures">Factures</Link></Button>} />
            <CardBody className="divide-y p-0">
              {unpaid.map((i) => (
                <Link key={i.id} href={`/factures/fiche?id=${i.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                  <span className="font-mono text-xs">{i.number}</span>
                  <span className="min-w-0 flex-1 truncate">{i.clientSnapshot?.name}</span>
                  <span className="text-[12.5px] font-medium text-danger">depuis le {fmtDate(i.dueAt, 'd MMM')}</span>
                </Link>
              ))}
            </CardBody>
          </Card>
        )}
        {!hidden.has('salons') && nextFair && (
          <Card>
            <CardHeader title="Prochain salon" icon={<Tent />} />
            <CardBody className="flex items-center gap-3">
              <div className="flex-1">
                <p className="font-medium">{nextFair.name}</p>
                <p className="text-[13px] text-muted-foreground">{fmtDate(nextFair.startDate)}{nextFair.place ? ` · ${nextFair.place}` : ''}{nextFair.status === 'planned' ? ' · lot à préparer' : ''}</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link href={`/salons/fiche?id=${nextFair.id}`}>Ouvrir</Link></Button>
            </CardBody>
          </Card>
        )}
        {alerts.length > 0 && (
          <Card>
            <CardHeader title="Matières sous le seuil" icon={<AlertTriangle />} />
            <CardBody className="divide-y p-0">
              {alerts.map((a) => {
                const m = matName.get(a.materialId);
                return (
                  <Link key={a.materialId} href={`/matieres/fiche?id=${a.materialId}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                    <Gem className="size-4 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{m?.name}</span>
                    <span className="font-mono text-[12.5px] text-danger">{m?.unit === 'mg' ? formatGrams(a.qty) : a.qty}</span>
                  </Link>
                );
              })}
            </CardBody>
          </Card>
        )}
        {w.preciousMetals && metals.some((m) => byMetal[m]) && (
          <Card>
            <CardHeader title="Cours du jour" icon={<Coins />} description="Prix du gramme de métal pur. Source indiquée ; à vérifier avant un rachat." />
            <CardBody className="grid grid-cols-3 gap-3">
              {metals.map((m) => {
                const r = byMetal[m];
                if (!r) return null;
                const delta = r.previousCents ? ((r.pricePerGramCents - r.previousCents) / r.previousCents) * 100 : null;
                return (
                  <div key={m} className="border p-3">
                    <p className="text-[12px] text-muted-foreground">{METAL_LABEL[m]}</p>
                    <p className="font-mono text-lg font-semibold">{money(r.pricePerGramCents)}<span className="text-xs font-normal text-muted-foreground"> /g</span></p>
                    {delta !== null && <p className={cn('text-[12px]', delta >= 0 ? 'text-success' : 'text-danger')}>{delta >= 0 ? '+' : ''}{delta.toFixed(1).replace('.', ',')} %</p>}
                    <p className="text-[11px] text-muted-foreground">{fmtDate(r.date, 'd MMM')} · {r.source}</p>
                  </div>
                );
              })}
            </CardBody>
          </Card>
        )}
        {!hidden.has('compta') && urssaf && (
          <Card>
            <CardHeader title="Déclaration URSSAF" icon={<CalendarClock />} />
            <CardBody className="flex items-center gap-3">
              <p className="flex-1 text-[14px]">{urssaf.label} : à déclarer avant le {fmtDate(urssaf.deadline, 'd MMMM')} ({urssaf.daysLeft} j).</p>
              <Button asChild size="sm"><Link href="/compta?onglet=urssaf">Préparer</Link></Button>
            </CardBody>
          </Card>
        )}
      </div>
      {materials.length === 0 && (
        <Card>
          <CardHeader title="Pour commencer" icon={<Gem />} />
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
