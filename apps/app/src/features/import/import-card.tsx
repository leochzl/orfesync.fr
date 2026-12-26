'use client';
import { Download, FileSpreadsheet, FileUp, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { ENTITIES, IMPORTABLE, type ImportTable } from '@orfesync/import';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { undoImport } from '@/lib/domain/import';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fmtRelative } from '@/lib/utils';
import { downloadTemplate, exportEntity } from './export';
import { useImportWizard } from './store';
import { confirmDialog } from '@/components/ui/confirm';

const EXPORT_ONLY: ImportTable[] = ['orders', 'invoices'];

/** Réglages → Import & export : chaque liste, ses modèles, ses exports, et les imports récents (annulables). */
export function ImportCard() {
  const open = useImportWizard((s) => s.openWizard);
  const batches = useTable('importBatches');
  const recent = batches.filter((b) => !b.deletedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 8);
  const exp = async (e: ImportTable) => {
    if (!(await exportEntity(e, 'xlsx'))) toast.info('Rien à exporter pour le moment.');
  };
  return (
    <Card>
      <CardHeader title="Importer et exporter vos listes" icon={<FileSpreadsheet />}
        description="Depuis Excel, Numbers, Google Sheets ou un CSV : vous choisissez à quel champ correspond chaque colonne et vous voyez le résultat avant d’importer. Un import s’annule."
        action={<Button onClick={() => open({ mode: 'file' })}><FileUp /> Importer un fichier</Button>} />
      <CardBody className="space-y-5 text-[14px]">
        <div className="divide-y border">
          {[...IMPORTABLE, ...EXPORT_ONLY].map((e) => {
            const spec = ENTITIES[e];
            return (
              <div key={e} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium">{spec.plural}</p>
                  <p className="text-[12.5px] text-muted-foreground">{spec.description}</p>
                </div>
                {!spec.exportOnly && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => void downloadTemplate(e)} title="Modèle Excel à remplir"><Download /> Modèle</Button>
                    <Button size="sm" variant="outline" onClick={() => open({ entity: e, mode: 'file' })}><FileUp /> Importer</Button>
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => exp(e)}><FileSpreadsheet /> Exporter</Button>
              </div>
            );
          })}
        </div>
        <p className="text-[12.5px] text-muted-foreground">
          Astuce : sur une liste (clients, modèles, pièces, matières), collez directement un tableau copié depuis Excel (⌘ V ou Ctrl V). Le stock ne se tape jamais : un stock de départ importé entre au journal comme un inventaire.
        </p>
        {recent.length > 0 && (
          <div className="border-t pt-3">
            <p className="mb-1 text-[12.5px] font-medium text-muted-foreground">Imports récents</p>
            {recent.map((b) => {
              const n = b.created.filter((c) => c.table !== 'movements' && c.table !== 'models').length || b.created.length;
              const what = b.entity && b.entity in ENTITIES ? ENTITIES[b.entity as ImportTable].plural : 'Import';
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-2 py-1 text-[13px]">
                  <span className="min-w-[min(100%,14rem)] flex-1">{what} · {b.source} · {n} élément{n > 1 ? 's' : ''}{b.updated ? `, ${b.updated} complété${b.updated > 1 ? 's' : ''}` : ''} · {fmtRelative(b.startedAt)}</span>
                  {b.undoneAt ? <span className="text-muted-foreground">annulé</span> : b.created.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={async () => {
                      if (!(await confirmDialog({ title: 'Annuler cet import ?', description: 'Les éléments importés sont retirés. Ce qui a été modifié ou utilisé depuis (pièce vendue, matière consommée) est gardé.', confirmLabel: 'Annuler l’import', cancelLabel: 'Garder', danger: true }))) return;
                      const r = await undoImport(db(), b.id);
                      toast.success(`${r.removed} élément${r.removed > 1 ? 's' : ''} retiré${r.removed > 1 ? 's' : ''}${r.kept ? `, ${r.kept} gardé${r.kept > 1 ? 's' : ''}` : ''}.`);
                    }}><Undo2 /> Annuler</Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
