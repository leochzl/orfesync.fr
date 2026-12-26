'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, ShoppingBag, Tent } from 'lucide-react';
import { daysBetween } from '@orfesync/consignment';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { createFair, FAIR_STATUS_LABEL } from '@/lib/domain/fairs';
import { Badge, Card, CardBody, EmptyState, PageHeader } from '@/components/ui/card';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { pieceStates } from '@/lib/domain/pieces';
import { useRememberList } from '@/lib/url-state';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { StatusPill } from '@/components/metal';
import { fmtDate, money, today as localToday } from '@/lib/utils';

type View = 'avenir' | 'encours' | 'aclore' | 'passes' | 'tous';

/** Phase d'un salon d'après ses dates et son statut (jamais saisie). */
function phase(f: { status: string; startDate: string; endDate: string }, today: string): Exclude<View, 'tous'> {
  if (f.status === 'closed') return 'passes';
  if (f.endDate < today) return 'aclore';
  if (f.startDate <= today) return 'encours';
  return 'avenir';
}

/** Salons : à venir, en cours, à clore (inventaire de retour), passés ; lot, chiffre d'affaires et action suivante par ligne. */
export function FairList() {
  useRememberList('/salons');
  const router = useRouter();
  const fairs = useTable('fairs');
  const sales = useTable('posSales');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const locations = useTable('locations');
  const [creating, setCreating] = useState(false);
  const [view, setView] = useUrlParam<View>('vue', 'avenir');
  const [q, setQ] = useState('');
  const today = localToday();
  const revenue = useMemo(() => {
    const m = new Map<string, { cents: number; tickets: number }>();
    for (const s of sales) if (s.fairId && !s.deletedAt && !s.cancelledAt) {
      const cur = m.get(s.fairId) ?? { cents: 0, tickets: 0 };
      m.set(s.fairId, { cents: cur.cents + s.totalCents, tickets: cur.tickets + 1 });
    }
    return m;
  }, [sales]);
  // Pièces actuellement à l'emplacement de chaque salon : une passe sur le journal.
  const lotByLocation = useMemo(() => {
    const live = pieces.filter((p) => !p.deletedAt);
    const states = pieceStates(movements.filter((m) => !m.deletedAt), live, locations);
    const m = new Map<string, number>();
    for (const st of states.values()) if (st.status === 'fair' && st.locationId) m.set(st.locationId, (m.get(st.locationId) ?? 0) + 1);
    return m;
  }, [pieces, movements, locations]);

  const live = useMemo(() => fairs.filter((f) => !f.deletedAt), [fairs]);
  const counts = { avenir: 0, encours: 0, aclore: 0, passes: 0 };
  for (const f of live) counts[phase(f, today)]++;
  // Vue par défaut vide mais salon en cours ou à clore : on n'affiche pas une liste vide.
  const shown = live
    .filter((f) => (view === 'tous' || phase(f, today) === view || (view === 'avenir' && phase(f, today) === 'encours')) && matches(`${f.name} ${f.place ?? ''} ${f.number ?? ''}`, q))
    .sort((a, b) => (view === 'passes' || view === 'tous' ? b.startDate.localeCompare(a.startDate) : a.startDate.localeCompare(b.startDate)));
  const shownRevenue = shown.reduce((n, f) => n + (revenue.get(f.id)?.cents ?? 0), 0);

  const next = (f: (typeof live)[number]) => {
    const ph = phase(f, today);
    const lot = lotByLocation.get(f.locationId) ?? 0;
    if (ph === 'aclore') return { label: lot > 0 ? 'Inventaire de retour à faire' : 'À clore', tone: lot > 0 ? 'danger' as const : 'warning' as const };
    if (ph === 'avenir' && lot === 0) return { label: 'Lot à préparer', tone: 'warning' as const };
    return null;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Salons"
        description="Lot emporté, caisse hors ligne au téléphone, inventaire au retour, bilan."
        actions={
          <>
            <Button asChild variant="outline"><Link href="/salons/caisse"><ShoppingBag /> Caisse sans salon</Link></Button>
            <Button onClick={() => setCreating(true)}><Plus /> Nouveau salon</Button>
          </>
        }
      />
      {live.length === 0 ? (
        <Card><EmptyState icon={<Tent />} title="Aucun salon" description="Créez un salon pour préparer le lot de pièces emportées et encaisser sur place, même sans réseau." action={<Button onClick={() => setCreating(true)}><Plus /> Créer un salon</Button>} /></Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <FilterChips label="Salons" value={view} onChange={setView} options={[
              { value: 'avenir', label: 'À venir', count: counts.avenir + counts.encours, tone: counts.encours ? 'primary' : undefined },
              { value: 'encours', label: 'En cours', count: counts.encours, tone: 'primary' },
              { value: 'aclore', label: 'À clore', count: counts.aclore, tone: 'danger', title: 'Salon terminé : inventaire de retour pas encore fait' },
              { value: 'passes', label: 'Passés', count: counts.passes },
              { value: 'tous', label: 'Tous', count: live.length },
            ]} />
            {live.length > 6 && <SearchInput value={q} onChange={setQ} placeholder="Nom, lieu…" className="min-w-48 flex-1" />}
          </div>
          {shown.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Tent />}
                title={q ? 'Aucun résultat' : view === 'avenir' ? 'Aucun salon à venir' : 'Rien dans ce filtre'}
                description={!q && view === 'avenir' ? 'Ajoutez votre prochain salon pour préparer le lot à l’avance.' : undefined}
                action={q || view !== 'avenir'
                  ? <Button variant="outline" onClick={() => { setQ(''); setView('tous'); }}>Effacer les filtres</Button>
                  : <Button variant="outline" onClick={() => setCreating(true)}><Plus /> Nouveau salon</Button>}
              />
            </Card>
          ) : (
            <Card>
              <CardBody className="divide-y p-0">
                {shown.map((f) => {
                  const ph = phase(f, today);
                  const lot = lotByLocation.get(f.locationId) ?? 0;
                  const rev = revenue.get(f.id);
                  const todo = next(f);
                  const inDays = daysBetween(today, f.startDate);
                  return (
                    <Link key={f.id} href={`/salons/fiche?id=${f.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 hover:bg-muted/60 pointer-coarse:py-3">
                      <span className="min-w-[min(100%,14rem)] flex-1">
                        <span className="block truncate font-medium">{f.name}</span>
                        <span className="text-[12.5px] text-muted-foreground">
                          {fmtDate(f.startDate)}{f.endDate !== f.startDate ? ` → ${fmtDate(f.endDate)}` : ''}{f.place ? ` · ${f.place}` : ''}
                          {ph === 'avenir' && <> · {inDays === 1 ? 'demain' : `dans ${inDays} j`}</>}
                          {ph !== 'passes' && lot > 0 && <> · {lot} pièce{lot > 1 ? 's' : ''} dans le lot</>}
                          {ph === 'passes' && (f.missingIds?.length ?? 0) > 0 && <> · <span className="text-danger">{f.missingIds!.length} manquante{f.missingIds!.length > 1 ? 's' : ''}</span></>}
                        </span>
                      </span>
                      {todo && <Badge tone={todo.tone}>{todo.label}</Badge>}
                      {rev ? <span className="text-right font-mono text-[13px]">{money(rev.cents)}<span className="block text-[11.5px] text-muted-foreground">{rev.tickets} ticket{rev.tickets > 1 ? 's' : ''}</span></span> : null}
                      <StatusPill tone={f.status === 'closed' ? 'success' : ph === 'encours' ? 'primary' : 'neutral'}>{ph === 'encours' && f.status !== 'closed' ? 'En cours' : FAIR_STATUS_LABEL[f.status]}</StatusPill>
                    </Link>
                  );
                })}
              </CardBody>
            </Card>
          )}
          {shown.length > 0 && (
            <p className="text-[12.5px] text-muted-foreground">
              {shown.length} salon{shown.length > 1 ? 's' : ''}{shownRevenue > 0 && <> · <span className="font-mono">{money(shownRevenue)}</span> encaissés</>}
            </p>
          )}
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
