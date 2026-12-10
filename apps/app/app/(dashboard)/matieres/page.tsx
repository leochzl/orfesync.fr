'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Gem, Plus } from 'lucide-react';
import { fineWeightMg, formatGrams, isPrecious, METAL_LABEL, valueAtMarketCents, type PreciousMetal } from '@orfesync/metals';
import { WORKSHOP, stockByLocation, stockKey, type StockLine } from '@orfesync/stock';
import type { Material } from '@orfesync/db-local';
import { useTable } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { MetalBadge, StatusPill } from '@/components/metal';
import { MaterialDialog } from '@/features/materials/material-dialog';
import { FORM_LABEL, KIND_LABEL, formatQty } from '@/features/materials/labels';
import { cn, money } from '@/lib/utils';

type Row = { m: Material; total: StockLine; workshop: StockLine; valueCents: number; alert: boolean };

/** Matières : stock calculé (tous emplacements), poids fin, valeur au cours, alertes de seuil. */
export default function MaterialsPage() {
  const router = useRouter();
  const materials = useTable('materials');
  const movements = useTable('movements');
  const { prices, byMetal } = useMetalPrices();
  const [kind, setKind] = useState<Material['kind']>('metal');
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);

  const stock = useMemo(() => stockByLocation(movements), [movements]);
  const rows = useMemo<Row[]>(() => {
    const totals = new Map<string, StockLine>();
    for (const [key, line] of stock) {
      const id = key.split('::')[0]!;
      const t = totals.get(id) ?? { qty: 0, weightMg: 0 };
      totals.set(id, { qty: t.qty + line.qty, weightMg: t.weightMg + line.weightMg });
    }
    return materials.map((m) => {
      const total = totals.get(m.id) ?? { qty: 0, weightMg: 0 };
      const workshop = stock.get(stockKey(m.id, WORKSHOP)) ?? { qty: 0, weightMg: 0 };
      const valueCents = m.kind === 'metal' && m.metal && m.fineness ? valueAtMarketCents({ metal: m.metal, fineness: m.fineness, weightMg: Math.max(0, total.weightMg) }, prices) : 0;
      return { m, total, workshop, valueCents, alert: m.alertThreshold != null && workshop.qty <= m.alertThreshold };
    });
  }, [materials, stock, prices]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => r.m.kind === kind && (showArchived || !r.m.archived) && (!needle || r.m.name.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.alert) - Number(a.alert) || a.m.name.localeCompare(b.m.name, 'fr'));
  }, [rows, kind, q, showArchived]);

  const byMetalTotals = useMemo(() => {
    const out = new Map<string, { fineMg: number; valueCents: number }>();
    for (const r of rows) {
      if (r.m.kind !== 'metal' || !isPrecious(r.m.metal) || !r.m.fineness || r.m.archived && r.total.qty === 0) continue;
      const t = out.get(r.m.metal) ?? { fineMg: 0, valueCents: 0 };
      t.fineMg += fineWeightMg(Math.max(0, r.total.weightMg), r.m.fineness);
      t.valueCents += r.valueCents;
      out.set(r.m.metal, t);
    }
    return [...out.entries()];
  }, [rows]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Matières"
        description="Le stock se calcule à partir du journal : achats, fontes, fabrication, inventaires."
        actions={<><DataMenu entity="materials" /><Button onClick={() => setCreating(true)}><Plus /> Nouvelle matière</Button></>}
      />

      {byMetalTotals.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {byMetalTotals.map(([metal, t]) => (
            <Card key={metal} className="p-4">
              <p className="text-[12.5px] text-muted-foreground">{METAL_LABEL[metal as PreciousMetal]} fin en stock</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatGrams(t.fineMg)}</p>
              <p className="text-[12.5px] text-muted-foreground">
                {byMetal[metal as PreciousMetal] ? <>Valeur au cours <span className="font-mono text-foreground">{money(t.valueCents)}</span></> : 'Cours inconnu : Réglages › Mes prix'}
              </p>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b px-5 pt-2">
          <Tabs value={kind} onValueChange={(v) => setKind(v as Material['kind'])} className="min-w-0 flex-1">
            <TabsList className="border-b-0">
              {(Object.keys(KIND_LABEL) as Material['kind'][]).map((k) => <TabsTrigger key={k} value={k}>{KIND_LABEL[k]} <span className="ml-1 text-muted-foreground">{rows.filter((r) => r.m.kind === k && !r.m.archived).length}</span></TabsTrigger>)}
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-3 pb-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" className="h-8 w-44" />
            <Checkbox label="Archivées" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          </div>
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={<Gem />} title={q ? 'Aucune matière trouvée' : 'Aucune matière'} description="Ajoutez vos matières (Argent 925 en fil, Or 750 en plaque…) ou enregistrez un achat : la matière se crée au passage." action={<Button variant="outline" onClick={() => setCreating(true)}><Plus /> Nouvelle matière</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[13.5px]">
              <thead className="border-b text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-5 py-2 font-medium">Matière</th>
                  {kind === 'metal' && <th className="px-3 py-2 font-medium">Forme</th>}
                  <th className="px-3 py-2 text-right font-medium">Atelier</th>
                  <th className="px-3 py-2 text-right font-medium">Tous emplacements</th>
                  {kind === 'metal' && <th className="px-3 py-2 text-right font-medium">Poids fin</th>}
                  {kind === 'metal' && <th className="px-5 py-2 text-right font-medium">Valeur au cours</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map(({ m, total, workshop, valueCents, alert }) => (
                  <tr key={m.id} className="cursor-pointer hover:bg-muted/50" onClick={() => router.push(`/matieres/fiche?id=${m.id}`)}>
                    <td className="px-5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/matieres/fiche?id=${m.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{m.name}</Link>
                        {kind === 'metal' && <MetalBadge metal={m.metal} fineness={m.fineness} />}
                        {alert && <StatusPill tone="danger"><AlertTriangle className="mr-1 size-3" />Sous le seuil</StatusPill>}
                        {m.archived && <StatusPill>Archivée</StatusPill>}
                      </div>
                    </td>
                    {kind === 'metal' && <td className="px-3 py-2.5 text-muted-foreground">{m.form ? FORM_LABEL[m.form] : '—'}{m.dimensions ? ` · ${m.dimensions}` : ''}</td>}
                    <td className={cn('px-3 py-2.5 text-right font-mono tabular-nums', workshop.qty < 0 && 'text-danger')}>{formatQty(m.unit, workshop.qty)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{formatQty(m.unit, total.qty)}</td>
                    {kind === 'metal' && <td className="px-3 py-2.5 text-right font-mono tabular-nums">{m.fineness ? formatGrams(fineWeightMg(total.weightMg, m.fineness)) : '—'}</td>}
                    {kind === 'metal' && <td className="px-5 py-2.5 text-right font-mono tabular-nums">{valueCents ? money(valueCents) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-[12.5px] text-muted-foreground">La matière confiée par les clientes n’est pas comptée ici : elle reste visible sur chaque fiche.</p>
      <MaterialDialog open={creating} onOpenChange={setCreating} defaults={{ kind, ...(kind === 'metal' ? {} : { unit: 'piece', metal: undefined, fineness: undefined, form: undefined }) }} onSaved={(id) => router.push(`/matieres/fiche?id=${id}`)} />
    </div>
  );
}
