'use client';
import { useId, useMemo } from 'react';
import { useTable } from '@/lib/hooks';
import { collectionsOf, type GroupView } from '@/lib/domain/catalog-groups';
import { Input } from '@/components/ui/input';

/** Options d'un sélecteur de catégorie : les actives, plus celle déjà choisie. À appeler comme fonction (le sélecteur lit ses `<option>` directes). */
export const CategoryOptions = ({ categories, current }: { categories: GroupView[]; current?: string }) => [
  ...categories.filter((c) => !c.hidden || c.key === current).map((c) => <option key={c.key} value={c.key}>{c.name}</option>),
  ...(current && !categories.some((c) => c.key === current) ? [<option key={current} value={current}>Autre</option>] : []),
];

/** Collection : saisie libre, avec les collections actives proposées (une nouvelle se crée en la tapant). */
export function CollectionInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = useId();
  const groups = useTable('catalogGroups');
  const models = useTable('models');
  const list = useMemo(() => collectionsOf(groups, models).filter((c) => !c.hidden && !c.past), [groups, models]);
  return (
    <>
      <Input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" />
      <datalist id={id}>{list.map((c) => <option key={c.key} value={c.name} />)}</datalist>
    </>
  );
}
