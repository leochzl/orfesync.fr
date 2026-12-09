'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Tent } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { createFair, FAIR_STATUS_LABEL } from '@/lib/domain/fairs';
import { Card, CardBody, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { StatusPill } from '@/components/metal';
import { fmtDate, money, today as localToday } from '@/lib/utils';

/** Salons : à venir, en cours, passés ; chiffre d'affaires par salon. */
export function FairList() {
  const router = useRouter();
  const fairs = useTable('fairs');
  const sales = useTable('posSales');
  const [creating, setCreating] = useState(false);
  const today = localToday();
  const revenue = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sales) if (s.fairId && !s.deletedAt) m.set(s.fairId, (m.get(s.fairId) ?? 0) + s.totalCents);
    return m;
  }, [sales]);
  const live = fairs.filter((f) => !f.deletedAt);
  const upcoming = live.filter((f) => f.status !== 'closed' && f.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = live.filter((f) => !upcoming.includes(f)).sort((a, b) => b.startDate.localeCompare(a.startDate));

  const section = (title: string, list: typeof live) =>
    list.length > 0 && (
      <Card>
        <h3 className="border-b px-5 py-3 text-[15.5px] font-semibold">{title}</h3>
        <CardBody className="divide-y p-0">
          {list.map((f) => (
            <Link key={f.id} href={`/salons/fiche?id=${f.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 hover:bg-muted/60">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="text-[12.5px] text-muted-foreground">{fmtDate(f.startDate)}{f.endDate !== f.startDate ? ` → ${fmtDate(f.endDate)}` : ''}{f.place ? ` · ${f.place}` : ''}</span>
              </span>
              {revenue.get(f.id) ? <span className="font-mono text-[13px]">{money(revenue.get(f.id))}</span> : null}
              <StatusPill tone={f.status === 'closed' ? 'success' : f.status === 'running' ? 'primary' : 'neutral'}>{FAIR_STATUS_LABEL[f.status]}</StatusPill>
            </Link>
          ))}
        </CardBody>
      </Card>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Salons"
        description="Lot emporté, caisse hors ligne au téléphone, inventaire au retour, bilan."
        actions={
          <>
            <Button asChild variant="outline"><Link href="/salons/caisse">Caisse sans salon</Link></Button>
            <Button onClick={() => setCreating(true)}><Plus /> Nouveau salon</Button>
          </>
        }
      />
      {live.length === 0 ? (
        <Card><EmptyState icon={<Tent />} title="Aucun salon" description="Créez un salon pour préparer le lot de pièces et encaisser sur place, même sans réseau." action={<Button variant="outline" onClick={() => setCreating(true)}>Créer un salon</Button>} /></Card>
      ) : (
        <>
          {section('À venir et en cours', upcoming)}
          {section('Passés', past)}
        </>
      )}
      <NewFairDialog open={creating} onOpenChange={setCreating} onCreated={(id) => router.push(`/salons/fiche?id=${id}`)} />
    </div>
  );
}

function NewFairDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');
  const [start, setStart] = useState(localToday());
  const [end, setEnd] = useState(localToday());
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Nouveau salon">
        <div className="space-y-3">
          <Field label="Nom"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Marché des créateurs de printemps" autoFocus /></Field>
          <Field label="Lieu"><Input value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Du"><DateInput value={start} onValueChange={(v) => { if (!v) return; setStart(v); if (end < v) setEnd(v); }} clearable={false} /></Field>
            <Field label="Au"><DateInput value={end} onValueChange={(v) => v && setEnd(v)} min={start} clearable={false} /></Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button disabled={!name.trim()} onClick={async () => {
              try {
                const id = await createFair(db(), { name, place: place || undefined, startDate: start, endDate: end });
                onOpenChange(false);
                onCreated(id);
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Créer</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
