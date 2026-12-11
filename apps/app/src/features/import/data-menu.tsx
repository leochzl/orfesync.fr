'use client';
import { Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowDownUp, ClipboardPaste, Download, FileSpreadsheet, FileText, FileUp, Globe, ShoppingBag } from 'lucide-react';
import { ENTITIES, looksTabular, readPaste, type AnyRecord, type ImportTable } from '@orfesync/import';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/overlay';
import { useData } from '@/lib/data';
import { downloadTemplate, exportEntity } from './export';
import { exportForEshop, eshopExportOpts } from './eshop';
import { useWorkshop } from '@/lib/hooks';
import { entityForPath, useImportWizard } from './store';

// Assistant (et SheetJS) chargés à la première ouverture seulement
const ImportWizard = dynamic(() => import('./import-wizard').then((m) => m.ImportWizard), { ssr: false });

/** Bouton « Importer / Exporter » des en-têtes de listes. `records` : exporter la liste affichée (filtres compris). */
export function DataMenu({ entity, records, label = true }: { entity: ImportTable; records?: AnyRecord[]; label?: boolean }) {
  const open = useImportWizard((s) => s.openWizard);
  const w = useWorkshop();
  const spec = ENTITIES[entity];
  const doExport = async (format: 'xlsx' | 'csv') => {
    const n = await exportEntity(entity, format, records);
    if (!n) toast.info('Rien à exporter pour le moment.');
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="outline" aria-label={spec.exportOnly ? 'Exporter' : 'Importer ou exporter'}>
          <ArrowDownUp /> {label && <span className="max-sm:hidden">{spec.exportOnly ? 'Exporter' : 'Importer / Exporter'}</span>}
        </Button>
      </MenuTrigger>
      <MenuContent className="w-64">
        {!spec.exportOnly && (
          <>
            <MenuLabel>Importer : {spec.plural.toLowerCase()}</MenuLabel>
            <MenuItem onSelect={() => open({ entity, mode: 'file' })}><FileUp /> Depuis un fichier Excel ou CSV</MenuItem>
            <MenuItem onSelect={() => open({ entity, mode: 'paste' })}><ClipboardPaste /> Coller un tableau</MenuItem>
            {entity === 'catalog' && <MenuItem onSelect={() => open({ entity, mode: 'shop' })}><Globe /> Depuis ma boutique en ligne</MenuItem>}
            <MenuItem onSelect={() => void downloadTemplate(entity)}><Download /> Modèle Excel à remplir</MenuItem>
            <MenuSeparator />
          </>
        )}
        <MenuLabel>Exporter{records ? ' la liste affichée' : ''}</MenuLabel>
        <MenuItem onSelect={() => void doExport('xlsx')}><FileSpreadsheet /> Excel (.xlsx)</MenuItem>
        <MenuItem onSelect={() => void doExport('csv')}><FileText /> CSV (point-virgule)</MenuItem>
        {entity === 'catalog' && (
          <>
            <MenuSeparator />
            <MenuLabel>Vers ma boutique en ligne (prix et stock)</MenuLabel>
            {(['squarespace', 'shopify'] as const).map((pl) => (
              <MenuItem key={pl} onSelect={() => { if (!exportForEshop(pl, eshopExportOpts(w))) toast.info('Aucun modèle à exporter.'); }}>
                <ShoppingBag /> Fichier produits {pl === 'shopify' ? 'Shopify' : 'Squarespace'}
              </MenuItem>
            ))}
          </>
        )}
      </MenuContent>
    </Menu>
  );
}

/** Monté une fois dans le tableau de bord : l'assistant et le collage direct d'un tableau sur une liste. */
export function ImportHost() {
  const opened = useImportWizard((s) => s.session > 0);
  return (
    <>
      {opened && <ImportWizard />}
      <Suspense><PasteTrigger /></Suspense>
    </>
  );
}

function PasteTrigger() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const store = useData((s) => s.store);
  const { openWizard, open } = useImportWizard();
  useEffect(() => {
    const entity = entityForPath(path, search);
    if (!entity) return;
    const onPaste = (e: ClipboardEvent) => {
      if (open || !store || store.isReadOnly()) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]') || t.isContentEditable)) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      const html = e.clipboardData?.getData('text/html') || undefined;
      if (!looksTabular(text, html)) return;
      const table = readPaste(text, html);
      if (!table?.rows.length) return;
      e.preventDefault();
      openWizard({ entity, initial: { tables: [table] } });
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [open, store, path, search, openWizard]);
  return null;
}
