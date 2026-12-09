'use client';
import { useState } from 'react';
import { FileUp, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { applyImport, parseCsv, planCatalog, planClients, type CatalogRow, type ClientRow, type ImportPlan } from '@/lib/domain/csv-import';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { undoImport } from '@/lib/domain/csv-import';
import { fmtRelative, money } from '@/lib/utils';

type Kind = 'catalog' | 'clients';

/** Import CSV (export d'un tableur ou d'une boutique en ligne) : aperçu, puis import annulable. */
export function CsvImportCard() {
  const w = useWorkshop();
  const batches = useTable('importBatches');
  const [kind, setKind] = useState<Kind>('catalog');
  const [file, setFile] = useState<string>('');
  const [plan, setPlan] = useState<ImportPlan<CatalogRow> | ImportPlan<ClientRow> | null>(null);
  const read = async (f: File) => {
    const table = parseCsv(await f.text());
    setFile(f.name);
    setPlan(kind === 'catalog' ? planCatalog(table, w.pricing.coefPublic ? w.pricing.coefPro / w.pricing.coefPublic : 0.5) : planClients(table));
  };
  const run = async () => {
    if (!plan) return;
    const n = await applyImport(db(), file, kind === 'catalog' ? { catalog: plan.rows as CatalogRow[] } : { clients: plan.rows as ClientRow[] });
    toast.success(`${n} élément${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}. Vous pouvez annuler cet import ci-dessous.`);
    setPlan(null);
  };
  const recent = batches.filter((b) => !b.deletedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);
  return (
    <Card>
      <CardHeader title="Importer un fichier CSV" icon={<FileUp />} description="Votre catalogue (modèles, déclinaisons, prix) ou vos clients, depuis un tableur ou l’export d’une boutique en ligne. Les colonnes sont reconnues automatiquement ; vous voyez le résultat avant d’importer." />
      <CardBody className="space-y-4 text-[14px]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <NativeSelect value={kind} onChange={(e) => { setKind(e.target.value as Kind); setPlan(null); }}>
              <option value="catalog">Catalogue</option>
              <option value="clients">Clients</option>
            </NativeSelect>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 border px-3 py-2 text-[13px] hover:bg-muted">
            <FileUp className="size-4" /> Choisir un fichier .csv
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ''; }} />
          </label>
        </div>
        <p className="text-[12.5px] text-muted-foreground">
          {kind === 'catalog' ? 'Colonnes reconnues : Nom, Collection, Catégorie, Déclinaison, Matière, Titre, Poids, Prix, Prix pro. Une ligne par déclinaison ; les lignes de même nom forment un modèle.' : 'Colonnes reconnues : Nom, Prénom, E-mail, Téléphone, Adresse, Code postal, Ville, Type (particulier / boutique), SIRET, Notes. Un e-mail déjà connu n’est pas importé deux fois.'}
        </p>
        {plan && (
          <div className="space-y-3 border p-3">
            <p className="font-medium">{file} : {plan.rows.length} ligne{plan.rows.length > 1 ? 's' : ''} à importer{plan.skipped.length ? `, ${plan.skipped.length} ignorée${plan.skipped.length > 1 ? 's' : ''}` : ''}</p>
            <div className="max-h-56 overflow-auto text-[13px]">
              <table className="w-full">
                <tbody className="divide-y">
                  {plan.rows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      {'variant' in r ? (
                        <><td className="py-1 pr-2">{r.name}</td><td className="pr-2 text-muted-foreground">{r.variant}</td><td className="pr-2 text-muted-foreground">{r.metal ?? ''} {r.fineness ?? ''}</td><td className="text-right font-mono">{money(r.pricePublicCents)}</td></>
                      ) : (
                        <><td className="py-1 pr-2">{[r.firstName, r.name].filter(Boolean).join(' ')}</td><td className="pr-2 text-muted-foreground">{r.email}</td><td className="text-muted-foreground">{r.kind === 'b2b' ? 'Boutique / pro' : 'Particulier'}</td></>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {plan.skipped.length > 0 && <ul className="text-[12.5px] text-muted-foreground">{plan.skipped.slice(0, 5).map((s) => <li key={s.line}>Ligne {s.line} : {s.reason}</li>)}</ul>}
            <div className="flex gap-2">
              <Button disabled={!plan.rows.length} onClick={run}>Importer</Button>
              <Button variant="ghost" onClick={() => setPlan(null)}>Annuler</Button>
            </div>
          </div>
        )}
        {recent.length > 0 && (
          <div className="border-t pt-3">
            <p className="mb-1 text-[12.5px] font-medium text-muted-foreground">Imports récents</p>
            {recent.map((b) => (
              <div key={b.id} className="flex items-center gap-2 py-1 text-[13px]">
                <span className="flex-1">{b.source} · {b.created.length} élément{b.created.length > 1 ? 's' : ''} · {fmtRelative(b.startedAt)}</span>
                {b.undoneAt ? <span className="text-muted-foreground">annulé</span> : (
                  <Button size="sm" variant="ghost" onClick={async () => {
                    if (!confirm('Annuler cet import ? Ce qui a été modifié depuis est gardé.')) return;
                    const r = await undoImport(db(), b.id);
                    toast.success(`${r.removed} élément${r.removed > 1 ? 's' : ''} retiré${r.removed > 1 ? 's' : ''}${r.kept ? `, ${r.kept} gardé${r.kept > 1 ? 's' : ''} (modifiés depuis)` : ''}.`);
                  }}><Undo2 /> Annuler</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
