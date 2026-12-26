'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/ui/confirm';
import { netPriceCents, reconcileReturn } from '@orfesync/consignment';
import { db } from '@/lib/data';
import { useById, useRecord } from '@/lib/hooks';
import { startReturn, validateReturn } from '@/lib/domain/consignments';
import { refreshPortal } from '@/lib/domain/portal';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import { money } from '@/lib/utils';
import { ConsignmentStatusPill } from './status';
import { ScanChecklist, useScanList } from './scan-list';
import { usePortalSync } from './use-portal-sync';

/** Inventaire de retour d'un dépôt : scan, rapprochement (revenues / vendues / manquantes), aperçu, validation. */
export function ReturnView({ id }: { id: string }) {
  usePortalSync();
  const router = useRouter();
  const c = useRecord('consignments', id);
  const shop = useRecord('clients', c?.shopId);
  const pieces = useById('pieces');
  const scan = useScanList(`retour-${id}`);
  /** Pièces non revenues que la boutique dit avoir vendues (sinon : manquantes). */
  const [soldAtReturn, setSoldAtReturn] = useState<Set<string>>(new Set());

  const rec = useMemo(() => (c ? reconcileReturn(c, scan.scanned, c.declarations) : null), [c, scan.scanned]);

  if (!c || !rec) return <Card><EmptyState title="Dépôt introuvable" action={<Button asChild variant="outline"><Link href="/confies">Confiés</Link></Button>} /></Card>;
  if (c.status !== 'active' && c.status !== 'returning') {
    return (
      <Card>
        <EmptyState title={`Dépôt ${c.number} : pas de retour en attente`} action={<Button asChild variant="outline"><Link href={`/confies/depot?id=${c.id}`}>Ouvrir le dépôt</Link></Button>} />
      </Card>
    );
  }

  const label = (pid: string) => {
    const p = pieces.get(pid);
    return p ? `${p.label} (${p.ref})` : c.pieces.find((x) => x.pieceId === pid)?.ref ?? pid;
  };
  const missing = rec.missing.filter((pid) => !soldAtReturn.has(pid));
  const soldNow = rec.missing.filter((pid) => soldAtReturn.has(pid));
  const soldAll = [...rec.sold, ...soldNow];
  const dueCents = soldAll.reduce((n, pid) => n + netPriceCents(c.pieces.find((p) => p.pieceId === pid)!, c.terms), 0);
  const expected = c.pieces.map((p) => ({ pieceId: p.pieceId, ref: p.ref, piece: pieces.get(p.pieceId) })).filter((e) => !rec.sold.includes(e.pieceId) || rec.conflicts.includes(e.pieceId));

  async function validate() {
    if (missing.length) {
      const names = missing.slice(0, 5).map(label).join(', ') + (missing.length > 5 ? `… (+${missing.length - 5})` : '');
      const ok = await confirmDialog({
        title: `Noter ${missing.length} pièce${missing.length > 1 ? 's' : ''} manquante${missing.length > 1 ? 's' : ''} ?`,
        description: `${names}. Elles sortent du stock (mouvement « manquante ») ; si l’une réapparaît, vous la remettrez en stock depuis sa fiche. Vendue sans déclaration ? Basculez-la sur « Vendue » avant de valider.`,
        confirmLabel: 'Valider le retour',
        cancelLabel: 'Revoir',
      });
      if (!ok) return;
    }
    try {
      await doValidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function doValidate() {
    const store = db();
    if (c!.status === 'active') await startReturn(store, c!.id);
    await validateReturn(store, c!.id, { returned: rec!.returned, conflicts: rec!.conflicts, soldAtReturn: soldNow, missing, unexpected: rec!.unexpected });
    scan.clear();
    void refreshPortal(store, c!.id);
    toast.success('Retour validé : le stock est à jour');
    router.push(`/confies/depot?id=${c!.id}`);
  }

  return (
    <div className="space-y-5">
      <Link href={`/confies/depot?id=${c.id}`} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Dépôt {c.number}</Link>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">Retour du dépôt <ConsignmentStatusPill status={c.status} /></span>} description={`${shop?.name ?? ''} · ${c.number} · ${c.pieces.length} pièce(s) remise(s), ${rec.sold.length} déclarée(s) vendue(s)`} />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Pièces revenues" description="Scannez chaque pièce rapportée de la boutique." />
          <CardBody>
            <ScanChecklist expected={expected} scanned={scan.scanned} onAdd={scan.add} onRemove={scan.remove} />
          </CardBody>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Rapprochement" />
            <CardBody className="space-y-4 text-[13.5px]">
              <Group title={`Revenues (${rec.returned.length})`} ids={rec.returned} label={label} />
              <Group title={`Vendues, déclarées (${rec.sold.length})`} ids={rec.sold} label={label} />
              {rec.missing.length > 0 && (
                <div>
                  <p className="mb-1.5 font-medium">Non revenues, non déclarées ({rec.missing.length})</p>
                  <p className="mb-2 text-[12.5px] text-muted-foreground">Vendue par la boutique sans déclaration ? Basculez-la : sinon elle sera notée manquante.</p>
                  <ul className="divide-y border">
                    {rec.missing.map((pid) => (
                      <li key={pid} className="flex items-center gap-3 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate">{label(pid)}</span>
                        <Switch checked={soldAtReturn.has(pid)} onCheckedChange={(v) => setSoldAtReturn((cur) => { const n = new Set(cur); if (v) n.add(pid); else n.delete(pid); return n; })} label={<span className="w-16 text-[12.5px]">{soldAtReturn.has(pid) ? 'Vendue' : 'Manquante'}</span>} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {rec.conflicts.length > 0 && (
                <p className="flex gap-2 text-warning"><AlertTriangle className="size-4 shrink-0" /> Déclarées vendues mais revenues : la vente sera annulée (contre-mouvement) — {rec.conflicts.map(label).join(', ')}.</p>
              )}
              {rec.unexpected.length > 0 && (
                <p className="flex gap-2 text-warning"><AlertTriangle className="size-4 shrink-0" /> Scans hors de ce dépôt (ignorés) : {rec.unexpected.join(', ')}.</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Aperçu avant validation" />
            <CardBody className="space-y-3">
              <p className="text-[15px]">
                <strong>{rec.returned.length}</strong> pièce{rec.returned.length > 1 ? 's' : ''} revien{rec.returned.length > 1 ? 'nent' : 't'} à l’atelier,{' '}
                <strong>{soldAll.length}</strong> vendue{soldAll.length > 1 ? 's' : ''} → facture de <strong className="font-mono">{money(dueCents)}</strong>
                {missing.length > 0 && <>, <strong className="text-danger">{missing.length}</strong> manquante{missing.length > 1 ? 's' : ''}</>}.
              </p>
              <p className="text-[12.5px] text-muted-foreground">Valider crée les mouvements (retours, ventes non déclarées, manquantes), clôt le dépôt et retire le lien du portail.</p>
              <Button onClick={validate}>Valider le retour</Button>
            </CardBody>
          </Card>
        </div>
      </div>
      {/* Téléphone / iPad : le bilan et la validation restent sous le pouce pendant le scan. */}
      <div className="sticky bottom-0 z-10 -mx-3 sm:-mx-4 flex items-center gap-3 border-t bg-surface/95 px-3 sm:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:-mx-6 md:px-6 lg:hidden">
        <p className="min-w-0 flex-1 text-[13px]">
          <strong className="font-mono">{rec.returned.length}</strong> revenue{rec.returned.length > 1 ? 's' : ''} · <strong className="font-mono">{soldAll.length}</strong> vendue{soldAll.length > 1 ? 's' : ''}
          {missing.length > 0 && <> · <strong className="text-danger">{missing.length}</strong> manquante{missing.length > 1 ? 's' : ''}</>}
        </p>
        <Button onClick={validate}>Valider</Button>
      </div>
    </div>
  );
}

function Group({ title, ids, label }: { title: string; ids: string[]; label: (id: string) => string }) {
  if (!ids.length) return null;
  return (
    <div>
      <p className="mb-1 font-medium">{title}</p>
      <ul className="list-inside list-disc text-muted-foreground">
        {ids.map((id) => <li key={id} className="truncate">{label(id)}</li>)}
      </ul>
    </div>
  );
}
