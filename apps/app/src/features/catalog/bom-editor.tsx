'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { finenessLabel } from '@orfesync/metals';
import type { BomLine, Material } from '@orfesync/db-local';
import { useTable } from '@/lib/hooks';
import { WeightInput } from '@/components/metal';
import { Input, Select, type SelectOption } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const UNIT_SHORT: Record<Material['unit'], string> = { mg: 'g', piece: 'pce', cm: 'cm' };
const KIND_GROUP: Record<Material['kind'], string> = { metal: 'Métaux', supply: 'Fournitures', packaging: 'Emballages' };

/** Options de matières (métaux, fournitures, emballages), archivées exclues. */
export function useMaterialOptions(): { options: SelectOption[]; byId: Map<string, Material> } {
  const materials = useTable('materials');
  return useMemo(() => {
    const active = materials.filter((m) => !m.deletedAt && !m.archived);
    return {
      byId: new Map(materials.map((m) => [m.id, m])),
      options: active
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'fr'))
        .map((m) => ({ value: m.id, label: m.name, group: KIND_GROUP[m.kind], hint: m.metal ? finenessLabel(m.metal, m.fineness) : undefined })),
    };
  }, [materials]);
}

/** Quantité de matière : grammes (mg en interne) pour un métal, nombre entier sinon. */
export function MaterialQtyInput({ material, value, onChange }: { material: Material | undefined; value: number; onChange: (q: number) => void }) {
  if (material?.unit === 'mg') return <WeightInput valueMg={value || undefined} onChangeMg={(mg) => onChange(mg ?? 0)} />;
  return (
    <div className="relative">
      <Input inputMode="numeric" className="pr-10 text-right font-mono tabular-nums" value={value || ''} onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value.replace(',', '.')) || 0)))} />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 grid place-items-center text-xs text-muted-foreground">{material ? UNIT_SHORT[material.unit] : ''}</span>
    </div>
  );
}

/**
 * Nomenclature : matières et fournitures pour UNE pièce (poids de métal en g, fournitures à l'unité).
 * Sert au prix calculé et aux quantités suggérées d'un lot ; la consommation réelle se pèse au lot.
 */
export function BomEditor({ value, onChange }: { value: BomLine[]; onChange: (bom: BomLine[]) => void }) {
  const { options, byId } = useMaterialOptions();
  if (!options.length) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Aucune matière enregistrée. <Link href="/matieres" className="text-primary-strong underline-offset-4 hover:underline">Ajouter mes matières</Link> pour décrire la nomenclature.
      </p>
    );
  }
  const set = (i: number, patch: Partial<BomLine>) => onChange(value.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      {value.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_7.5rem_auto] items-center gap-2">
          <Select value={l.materialId} onValueChange={(v) => set(i, { materialId: v, qty: 0 })} options={options} placeholder="Matière" />
          <MaterialQtyInput material={byId.get(l.materialId)} value={l.qty} onChange={(qty) => set(i, { qty })} />
          <Button type="button" variant="ghost" size="icon" aria-label="Retirer" onClick={() => onChange(value.filter((_, k) => k !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { materialId: '', qty: 0 }])}><Plus /> Ajouter une matière</Button>
    </div>
  );
}

/** Nomenclature nettoyée (lignes complètes seulement). */
export const cleanBom = (bom: BomLine[]) => bom.filter((l) => l.materialId && l.qty > 0);
