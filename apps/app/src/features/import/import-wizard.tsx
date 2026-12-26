'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardPaste, Download, FileSpreadsheet, FileUp, Globe, Loader2, Printer, Sparkles, Undo2 } from 'lucide-react';
import {
  ENTITIES, IMPORTABLE, autoMap, detectEntity, headerHash, importFields, readFile, readPaste, prepareTable,
  type ColumnMapping, type ImportTable, type PreparedRow, type PreparedTable, type RawTable, detectEshop, normalizeEshopTable } from '@orfesync/import';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Select, type SelectOption } from '@/components/ui/select';
import { Textarea } from '@/components/ui/input';
import { db } from '@/lib/data';
import { buildContext, checkAgainstStore, commitImport, existingKeys, modelPhotoUrls, undoImport, type DuplicateMode, type ImportResult } from '@/lib/domain/import';
import { fetchModelPhotos } from '@/lib/domain/import-photos';
import { useWorkshop } from '@/lib/hooks';
import { Input } from '@/components/ui/input';
import { PLATFORM_GUIDE, readEshopCatalog } from './eshop';
import { cn } from '@/lib/utils';
import { downloadGrid, downloadTemplate } from './export';
import { ENTITY_ROUTE, useImportWizard, type StartMode } from './store';
import { exitDemo, useDemo } from '@/features/demo/demo';

type Step = 'source' | 'sheet' | 'mapping' | 'preview' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'source', label: 'Fichier' },
  { id: 'mapping', label: 'Colonnes' },
  { id: 'preview', label: 'Vérification' },
  { id: 'done', label: 'Terminé' },
];
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
const MAP_KEY = 'ofs-import-map:';

function rememberedMapping(entity: ImportTable, t: RawTable): ColumnMapping | undefined {
  try {
    const raw = localStorage.getItem(MAP_KEY + headerHash(entity, t.headers));
    return raw ? (JSON.parse(raw) as ColumnMapping) : undefined;
  } catch {
    return undefined;
  }
}

/** Assistant d'import : monté une fois dans le tableau de bord, ouvert par `useImportWizard().openWizard`. */
export function ImportWizard() {
  const { open, close, session, entity } = useImportWizard();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent wide className="sm:max-w-5xl" title={entity ? `Importer : ${ENTITIES[entity].plural.toLowerCase()}` : 'Importer depuis Excel'} description="Votre fichier reste sur cet appareil : rien n’est envoyé avant que vous validiez.">
        <DemoImportNotice />
        <Wizard key={session} />
      </DialogContent>
    </Dialog>
  );
}

/** En démonstration, un import reste dans l'atelier fictif : jamais synchronisé, perdu en quittant la démo. */
function DemoImportNotice() {
  if (!useDemo()) return null;
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-danger/40 bg-danger/5 px-3.5 py-2.5 text-[13.5px]">
      <AlertTriangle className="size-4 shrink-0 text-danger" />
      <p className="min-w-[min(100%,14rem)] flex-1"><b>Vous êtes en démonstration.</b> Ce que vous importez ici reste dans l’atelier fictif : rien n’est synchronisé avec vos autres appareils. Pour votre vrai catalogue, quittez d’abord la démonstration.</p>
      <Button size="sm" onClick={exitDemo}>Quitter la démonstration</Button>
    </div>
  );
}

function Wizard() {
  const router = useRouter();
  const { entity: hint, mode: startMode, initial, close } = useImportWizard();
  const [step, setStep] = useState<Step>('source');
  const [entity, setEntity] = useState<ImportTable | undefined>(hint);
  const [tables, setTables] = useState<RawTable[]>([]);
  const [table, setTable] = useState<RawTable>();
  const [fileName, setFileName] = useState<string>();
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [remembered, setRemembered] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateMode>('skip');
  const [result, setResult] = useState<ImportResult>();
  const [prepared, setPrepared] = useState<PreparedTable>();
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState(false);
  /** Photos de modèle en cours de téléchargement (catalogue d'une boutique en ligne). */
  const [photoProgress, setPhotoProgress] = useState<{ done: number; total: number }>();
  const [photosFailed, setPhotosFailed] = useState(0);

  const chooseTable = (raw: RawTable, e = entity) => {
    // Annonces Etsy : une ligne par annonce → une ligne par déclinaison
    const t = normalizeEshopTable(raw);
    const target = e ?? (t.platform ? (detectEntity(t).entity === 'eshopOrders' ? 'eshopOrders' : 'catalog') : detectEntity(t).entity) ?? undefined;
    // Catalogue venu d'une boutique : les modèles déjà présents sont complétés (liens vers la boutique)
    if (target === 'catalog' && (t.platform || detectEshop(t.headers))) setDuplicates('fill');
    setTable(t);
    setEntity(target);
    if (!target) return setStep('mapping');
    const mem = rememberedMapping(target, t);
    setRemembered(!!mem);
    setMapping(autoMap(t, target, mem));
    setStep('mapping');
  };

  const load = (list: RawTable[], name?: string) => {
    setError(undefined);
    setTables(list);
    setFileName(name);
    if (list.length === 1) return chooseTable(list[0]!);
    // Plusieurs feuilles : la plus probable pour la liste demandée en premier
    setStep('sheet');
  };

  useEffect(() => {
    if (initial) load(initial.tables, initial.fileName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFile = async (file: File) => {
    setReading(true);
    setError(undefined);
    try {
      load(await readFile(file), file.name);
    } catch (e) {
      setError((e as Error).message);
    }
    setReading(false);
  };

  const changeEntity = (e: ImportTable) => {
    setEntity(e);
    if (table) {
      const mem = rememberedMapping(e, table);
      setRemembered(!!mem);
      setMapping(autoMap(table, e, mem));
    }
  };

  const prepare = () => {
    if (!table || !entity) return;
    const store = db();
    try {
      localStorage.setItem(MAP_KEY + headerHash(entity, table.headers), JSON.stringify(mapping));
    } catch {}
    setPrepared(checkAgainstStore(store, prepareTable(table, entity, mapping, buildContext(store), existingKeys(store, entity))));
    setStep('preview');
  };

  const run = async () => {
    if (!prepared || photoProgress) return;
    try {
      const store = db();
      // Images de chaque modèle (boutique en ligne) : téléchargées avant l’écriture, pour faire partie de l’import
      const urls = modelPhotoUrls(store, prepared);
      let photos: Map<string, string[]> | undefined;
      if (urls.size) {
        const got = await fetchModelPhotos(store, urls, (done, total) => setPhotoProgress({ done, total }));
        photos = got.photos;
        setPhotosFailed(got.failed);
      }
      const r = await commitImport(store, prepared, { duplicates, source: fileName ?? 'Tableau collé', photos });
      setResult(r);
      setStep('done');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPhotoProgress(undefined);
    }
  };

  const spec = entity ? ENTITIES[entity] : undefined;
  const current = step === 'sheet' ? 'source' : step;

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <ol className="flex gap-1 overflow-x-auto whitespace-nowrap border-b px-4 py-2.5 text-[12.5px] [scrollbar-width:none] sm:px-6" aria-label="Étapes">
        {STEPS.map((s, i) => {
          const idx = STEPS.findIndex((x) => x.id === current);
          return (
            <li key={s.id} className={cn('flex items-center gap-1.5', i > 0 && 'before:mx-1 before:text-muted-foreground before:content-["›"]', i === idx ? 'font-medium text-foreground' : i < idx ? 'text-primary-strong' : 'text-muted-foreground')}>
              {i < idx ? <Check className="size-3.5" /> : <span className="grid size-4 place-items-center rounded-full border text-[10px]">{i + 1}</span>}
              {s.label}
            </li>
          );
        })}
      </ol>

      <div className="flex-1 px-4 py-5 sm:px-6">
        {step === 'source' && (
          <SourceStep entity={entity} setEntity={setEntity} fixed={!!hint} startMode={startMode} reading={reading} error={error} onFile={onFile}
            onShop={async (url) => {
              setReading(true);
              setError(undefined);
              try {
                const t = await readEshopCatalog(url);
                setEntity('catalog');
                setTables([t]);
                setFileName(t.name);
                chooseTable(t, 'catalog');
              } catch (e) {
                setError((e as Error).message);
              }
              setReading(false);
            }}
            onPaste={(text, html) => {
              const t = readPaste(text, html);
              if (!t || !t.rows.length) return setError('Ce contenu ne ressemble pas à un tableau. Copiez des cellules depuis Excel, Numbers ou Google Sheets (en-têtes compris).');
              load([t]);
            }} />
        )}
        {step === 'sheet' && (
          <div className="space-y-3">
            <p className="text-[14px]">Ce classeur contient plusieurs feuilles. Laquelle importer ?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {tables.map((t) => {
                const d = detectEntity(t, entity);
                return (
                  <button key={t.name} type="button" onClick={() => chooseTable(t)} className="flex items-center gap-3 border p-3 text-left hover:border-primary hover:bg-primary-soft/40">
                    <FileSpreadsheet className="size-5 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.name}</span>
                      <span className="block text-[12.5px] text-muted-foreground">{plural(t.rows.length, 'ligne', 'lignes')} · {t.headers.slice(0, 4).join(', ')}{t.headers.length > 4 ? '…' : ''}</span>
                    </span>
                    {!entity && d.entity && <Badge tone="primary">{ENTITIES[d.entity].plural}</Badge>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {step === 'mapping' && table && (
          <MappingStep table={table} entity={entity} fixed={!!hint} onEntity={changeEntity} mapping={mapping} setMapping={setMapping} remembered={remembered} />
        )}
        {step === 'preview' && prepared && spec && <PreviewStep prepared={prepared} duplicates={duplicates} setDuplicates={setDuplicates} />}
        {step === 'done' && result && entity && (
          <DoneStep result={result} photosFailed={photosFailed} entity={entity} prepared={prepared} table={table} fileName={fileName}
            onOpen={() => { close(); router.push(ENTITY_ROUTE[entity]); }}
            onLabels={(href) => { close(); router.push(href); }}
            onUndo={async () => {
              if (!result.batchId) return;
              const r = await undoImport(db(), result.batchId);
              toast.success(`Import annulé : ${plural(r.removed, 'élément retiré', 'éléments retirés')}${r.kept ? `, ${r.kept} gardé${r.kept > 1 ? 's' : ''} (modifiés ou utilisés depuis)` : ''}.`);
              close();
            }} />
        )}
      </div>

      <DialogFooter className="sticky bottom-0 border-t bg-surface px-4 py-3 sm:px-6">
        {step === 'mapping' && <Button variant="ghost" className="mr-auto" onClick={() => setStep(tables.length > 1 ? 'sheet' : 'source')}><ArrowLeft /> Retour</Button>}
        {step === 'sheet' && <Button variant="ghost" className="mr-auto" onClick={() => setStep('source')}><ArrowLeft /> Retour</Button>}
        {step === 'preview' && <Button variant="ghost" className="mr-auto" onClick={() => setStep('mapping')}><ArrowLeft /> Colonnes</Button>}
        {step === 'source' && entity && <Button variant="link" className="mr-auto" onClick={() => void downloadTemplate(entity)}><Download /> Modèle Excel à remplir</Button>}
        {step !== 'done' && <Button variant="outline" onClick={close}>Fermer</Button>}
        {step === 'mapping' && <MappingNext entity={entity} mapping={mapping} onNext={prepare} />}
        {step === 'preview' && prepared && <ImportButton prepared={prepared} duplicates={duplicates} label={spec?.plural.toLowerCase() ?? ''} onRun={run} progress={photoProgress} />}
        {step === 'done' && <Button onClick={close}>Terminer</Button>}
      </DialogFooter>
    </div>
  );
}

// =================================================================== 1. source
function SourceStep({ entity, setEntity, fixed, startMode, reading, error, onFile, onPaste, onShop }: {
  entity?: ImportTable; setEntity(e: ImportTable): void; fixed: boolean; startMode: StartMode; reading: boolean; error?: string;
  onFile(f: File): void; onPaste(text: string, html?: string): void; onShop(url: string): Promise<void>;
}) {
  const [drag, setDrag] = useState(false);
  const [mode, setMode] = useState<StartMode>(startMode);
  const paste = mode === 'paste';
  const w = useWorkshop();
  const [shopUrl, setShopUrl] = useState(w.eshop?.url ?? '');
  const shopOk = (!entity || entity === 'catalog') && (!w.eshop?.platform || PLATFORM_GUIDE[w.eshop.platform].readsUrl);
  const [text, setText] = useState('');
  const html = useRef<string | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const spec = entity ? ENTITIES[entity] : undefined;
  return (
    <div className="space-y-5">
      {!fixed && (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-muted-foreground">Que voulez-vous importer ?</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {IMPORTABLE.map((e) => (
              <button key={e} type="button" onClick={() => setEntity(e)} aria-pressed={entity === e}
                className={cn('border p-3 text-left text-[13px]', entity === e ? 'border-primary bg-primary-soft' : 'hover:bg-muted')}>
                <span className="block text-[14px] font-medium">{ENTITIES[e].plural}</span>
                <span className="text-muted-foreground">{ENTITIES[e].description}</span>
              </button>
            ))}
          </div>
          <p className="text-[12.5px] text-muted-foreground">Pas sûre ? Déposez votre fichier : OrfèSync reconnaît la liste d’après ses colonnes.</p>
        </div>
      )}
      {fixed && spec && <p className="text-[14px]"><span className="font-medium">{spec.plural}</span> — {spec.description}</p>}

      <div className="flex gap-1 border-b text-[13.5px]">
        {([['file', 'Fichier Excel ou CSV', FileUp], ['paste', 'Coller un tableau', ClipboardPaste], ...(shopOk ? [['shop', 'Ma boutique en ligne', Globe]] : [])] as [StartMode, string, typeof FileUp][]).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setMode(k)}
            className={cn('-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2', k === mode ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {mode === 'shop' ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void onShop(shopUrl); }}>
          <p className="text-[13.5px]">Adresse de la page boutique de votre site (Squarespace) ou de votre boutique (Shopify). OrfèSync lit ce que tout visiteur voit : produits, déclinaisons, prix, stock affiché. Aucun mot de passe n’est demandé.</p>
          <div className="flex flex-wrap gap-2">
            <Input className="min-w-64 flex-1" type="url" inputMode="url" placeholder="https://votre-boutique.fr/shop" value={shopUrl} onChange={(e) => setShopUrl(e.target.value)} />
            <Button type="submit" disabled={!shopUrl.trim() || reading}>{reading ? <Loader2 className="animate-spin" /> : <Globe />} Lire le catalogue</Button>
          </div>
          <p className="text-[12.5px] text-muted-foreground">Le métal, le titre et le poids n’apparaissent pas sur une boutique en ligne : vous les compléterez ensuite sur les modèles. Les références et identifiants de la boutique sont gardés pour lui renvoyer prix et stock.</p>
        </form>
      ) : !paste ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
          className={cn('grid place-items-center gap-3 border-2 border-dashed px-4 py-12 text-center transition-colors', drag ? 'border-primary bg-primary-soft/50' : 'border-border')}
        >
          {reading ? <Loader2 className="size-8 animate-spin text-muted-foreground" /> : <FileSpreadsheet className="size-9 text-muted-foreground" />}
          <div>
            <p className="text-[15px] font-medium">Glissez votre fichier ici</p>
            <p className="text-[13px] text-muted-foreground">Excel (.xlsx, .xls), CSV, OpenDocument (.ods). Depuis Numbers : Fichier → Exporter vers → Excel.</p>
          </div>
          <Button variant="outline" onClick={() => input.current?.click()} disabled={reading}><FileUp /> Choisir un fichier</Button>
          <input ref={input} type="file" className="hidden" accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt,.numbers"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        </div>
      ) : (
        <div className="space-y-2">
          <Textarea autoFocus rows={8} value={text} placeholder="Sélectionnez les cellules dans Excel (en-têtes compris), copiez (⌘ C ou Ctrl C), puis collez ici."
            onPaste={(e) => { html.current = e.clipboardData.getData('text/html') || undefined; }}
            onChange={(e) => setText(e.target.value)} className="font-mono text-[12.5px]" />
          <Button disabled={!text.trim()} onClick={() => onPaste(text, html.current)}>Lire le tableau <ArrowRight /></Button>
        </div>
      )}
      {error && <p role="alert" className="flex items-start gap-2 border border-danger/30 bg-danger-soft px-3 py-2 text-[13.5px]"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" /> {error}</p>}

      {spec && (
        <div className="text-[12.5px] text-muted-foreground">
          <p className="mb-1.5">Colonnes reconnues (l’ordre et l’orthographe n’ont pas d’importance) :</p>
          <div className="flex flex-wrap gap-1">
            {importFields(spec.table).filter((f) => f.key !== '_fullName').map((f) => (
              <span key={f.key} className={cn('border px-1.5 py-0.5', f.required && 'border-primary/40 text-foreground')}>{f.label}{f.required && ' *'}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// =================================================================== 2. colonnes
function MappingStep({ table, entity, fixed, onEntity, mapping, setMapping, remembered }: {
  table: RawTable; entity?: ImportTable; fixed: boolean; onEntity(e: ImportTable): void; mapping: ColumnMapping; setMapping(m: ColumnMapping): void; remembered: boolean;
}) {
  const fields = entity ? importFields(entity) : [];
  const used = new Map(Object.entries(mapping).filter(([, k]) => k).map(([h, k]) => [k, h]));
  const options: SelectOption[] = [
    { value: '', label: 'Ne pas importer', hint: 'Colonne ignorée' },
    ...fields.map((f) => ({
      value: f.key,
      label: `${f.label}${f.required ? ' *' : ''}`,
      hint: used.has(f.key) ? `Déjà lié à « ${used.get(f.key)} »` : f.hint,
      keywords: f.synonyms,
    })),
  ];
  const sample = (i: number) => table.rows.map((r) => r[i]).filter((v) => v !== '' && v !== undefined).slice(0, 3).map((v) => (v instanceof Date ? v.toLocaleDateString('fr-FR') : String(v)));
  const mapped = Object.values(mapping).filter(Boolean).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[14px]"><span className="font-medium">{table.name}</span> · {plural(table.rows.length, 'ligne', 'lignes')} · {plural(table.headers.length, 'colonne', 'colonnes')}</p>
        {!fixed && (
          <div className="ml-auto w-56">
            <Select value={entity ?? ''} onValueChange={(v) => onEntity(v as ImportTable)} placeholder="Importer comme…" aria-label="Liste à importer"
              options={IMPORTABLE.map((e) => ({ value: e, label: ENTITIES[e].plural }))} />
          </div>
        )}
      </div>
      {!entity ? (
        <p className="border border-warning/40 bg-warning-soft px-3 py-2 text-[13.5px]">Choisissez ce que contient ce tableau (clients, catalogue…).</p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Sparkles className="size-4 text-primary" />
            {remembered ? 'Réglage repris de votre dernier import de ce fichier.' : `${plural(mapped, 'colonne reconnue', 'colonnes reconnues')} automatiquement.`} Vérifiez et corrigez si besoin.
          </p>
          <div className="divide-y border">
            <div className="hidden grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] gap-3 bg-muted/50 px-3 py-2 text-[12px] font-medium text-muted-foreground sm:grid">
              <span>Colonne de votre fichier</span><span /><span>Champ OrfèSync</span>
            </div>
            {table.headers.map((h, i) => {
              const key = mapping[h] ?? '';
              const field = fields.find((f) => f.key === key);
              return (
                <div key={h} className={cn('grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] sm:items-center sm:gap-3', !key && 'bg-muted/25')}>
                  <div className="min-w-0">
                    <p className={cn('truncate text-[14px] font-medium', !key && 'text-muted-foreground')}>{h}</p>
                    <p className="truncate text-[12.5px] text-muted-foreground">{sample(i).join(' · ') || 'vide'}</p>
                  </div>
                  <ArrowRight className={cn('hidden size-4 sm:block', key ? 'text-primary' : 'text-muted-foreground/40')} />
                  <div>
                    <Select value={key} onValueChange={(v) => {
                      const next = { ...mapping, [h]: v };
                      // Un champ (hors texte) n'a qu'une colonne : l'ancienne est libérée
                      const f = fields.find((x) => x.key === v);
                      if (v && f && f.type !== 'text' && f.type !== 'longtext') for (const [oh, ok] of Object.entries(next)) if (oh !== h && ok === v) next[oh] = '';
                      setMapping(next);
                    }} options={options} searchable aria-label={`Champ pour ${h}`} />
                    {field?.hint && <p className="mt-1 text-[12px] text-muted-foreground">{field.hint}</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <MissingRequired entity={entity} mapping={mapping} />
        </>
      )}
    </div>
  );
}

function missingRequired(entity: ImportTable, mapping: ColumnMapping) {
  const keys = new Set(Object.values(mapping));
  return importFields(entity).filter((f) => f.required && !keys.has(f.key) && !(f.key === 'name' && entity === 'clients' && (keys.has('_fullName') || keys.has('email'))));
}

function MissingRequired({ entity, mapping }: { entity: ImportTable; mapping: ColumnMapping }) {
  const missing = missingRequired(entity, mapping);
  if (!missing.length) return null;
  return (
    <p className="flex items-start gap-2 border border-warning/40 bg-warning-soft px-3 py-2 text-[13.5px]">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
      Associez une colonne à : {missing.map((f) => `« ${f.label} »`).join(', ')}.
    </p>
  );
}

function MappingNext({ entity, mapping, onNext }: { entity?: ImportTable; mapping: ColumnMapping; onNext(): void }) {
  const ok = !!entity && !missingRequired(entity, mapping).length && Object.values(mapping).some(Boolean);
  return <Button disabled={!ok} onClick={onNext}>Vérifier <ArrowRight /></Button>;
}

// =================================================================== 3. vérification
type Filter = 'all' | 'ok' | 'errors' | 'duplicates';

function rowState(r: PreparedRow): 'error' | 'duplicate' | 'warning' | 'ok' {
  if (r.errors.length) return 'error';
  if (r.duplicateOf) return 'duplicate';
  return r.warnings.length ? 'warning' : 'ok';
}

function PreviewStep({ prepared, duplicates, setDuplicates }: { prepared: PreparedTable; duplicates: DuplicateMode; setDuplicates(d: DuplicateMode): void }) {
  const spec = ENTITIES[prepared.entity];
  const [filter, setFilter] = useState<Filter>('all');
  const counts = useMemo(() => {
    const c = { ok: 0, errors: 0, duplicates: 0, warnings: 0, existing: 0 };
    for (const r of prepared.rows) {
      const s = rowState(r);
      if (s === 'error') c.errors++;
      else if (s === 'duplicate') { c.duplicates++; if (r.duplicateOf !== 'file') c.existing++; }
      else c.ok++;
      if (r.warnings.length) c.warnings++;
    }
    return c;
  }, [prepared]);
  const shown = prepared.rows.filter((r) => filter === 'all' || (filter === 'errors' ? r.errors.length : filter === 'duplicates' ? !r.errors.length && r.duplicateOf : rowState(r) === 'ok' || rowState(r) === 'warning'));
  // Première colonne : le libellé de la ligne (nom, modèle · déclinaison…), puis les champs importés
  const titleKeys: string[] = ({ clients: ['name', 'firstName'], catalog: ['label', 'size'], pieces: ['ref', 'label'], materials: ['name'], expenses: ['label'], suppliers: ['name'], orders: [], invoices: [] } as Record<string, string[]>)[prepared.entity] ?? [];
  const cols = prepared.fields.filter((f) => !f.key.startsWith('_') && !titleKeys.includes(f.key)).slice(0, 5);
  const ready = prepared.rows.filter((r) => !r.errors.length && !r.duplicateOf);
  const stock = prepared.entity === 'materials' ? ready.filter((r) => r.meta.initialQty).length : prepared.entity === 'pieces' ? counts.ok : prepared.entity === 'catalog' ? ready.reduce((n, r) => n + Number(r.meta.stock ?? 0), 0) : 0;
  const orders = prepared.entity === 'eshopOrders' ? new Set(ready.map((r) => r.record.externalRef)).size : 0;
  const cell = (r: PreparedRow, key: string) => {
    const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], r.record);
    const f = spec.fields.find((x) => x.key === key)!;
    if (v === undefined || v === '') return '';
    if (f.type === 'money') return (Number(v) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
    if (f.type === 'weight') return `${(Number(v) / 1000).toLocaleString('fr-FR')} g`;
    if (f.type === 'fineness') return `${v} ‰`;
    if (f.type === 'bool') return v ? 'Oui' : 'Non';
    if (f.type === 'date') return String(v).split('-').reverse().join('/');
    if (f.type === 'enum') return f.options?.find((o) => o.value === v)?.label ?? String(v);
    if (Array.isArray(v)) return v.join(', ');
    return String(v);
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat tone="success" n={counts.ok} label={`prête${counts.ok > 1 ? 's' : ''} à importer`} />
        <Stat tone="warning" n={counts.duplicates} label={`déjà présente${counts.duplicates > 1 ? 's' : ''}`} />
        <Stat tone="danger" n={counts.errors} label={`en erreur (ignorée${counts.errors > 1 ? 's' : ''})`} />
      </div>
      {counts.duplicates > 0 && prepared.entity === 'eshopOrders' && (
        <p className="border border-warning/30 bg-warning-soft/50 px-3 py-2 text-[13px]">{plural(counts.duplicates, 'ligne déjà importée', 'lignes déjà importées')} (même n° de commande et même article) : ignorée{counts.duplicates > 1 ? 's' : ''}, aucune vente n’est enregistrée deux fois.</p>
      )}
      {counts.duplicates > 0 && prepared.entity !== 'eshopOrders' && (
        <fieldset className="space-y-1.5 border p-3">
          <legend className="px-1 text-[13px] font-medium">Lignes déjà présentes ({spec.plural.toLowerCase()} de même {prepared.entity === 'clients' ? 'e-mail ou nom' : prepared.entity === 'pieces' ? 'référence' : prepared.entity === 'expenses' ? 'date, montant et libellé' : prepared.entity === 'catalog' ? 'modèle et déclinaison, référence ou identifiant de la boutique' : 'nom'})</legend>
          {([
            ['skip', 'Les ignorer', 'Recommandé : rien n’est modifié.'],
            ['fill', 'Compléter les fiches existantes', 'Seuls les champs vides sont remplis ; rien n’est écrasé.'],
            ['import', 'Les importer quand même', 'Crée des doublons.'],
          ] as const).map(([v, label, hint]) => (
            <label key={v} className="flex cursor-pointer items-start gap-2 text-[13.5px]">
              <input type="radio" name="dup" className="mt-1 accent-[var(--color-primary)]" checked={duplicates === v} onChange={() => setDuplicates(v)} />
              <span><span className="font-medium">{label}</span> <span className="text-muted-foreground">— {hint}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {orders > 0 && (
        <p className="border border-info/25 bg-muted px-3 py-2 text-[13px]">
          {plural(orders, 'commande deviendra une vente', 'commandes deviendront des ventes')} (ticket daté du jour de la commande) : les pièces sortent du stock de l’atelier, et du livre de police pour l’or, l’argent, le platine et le palladium. Elles comptent dans vos recettes.
        </p>
      )}
      {stock > 0 && (
        <p className="border border-info/25 bg-muted px-3 py-2 text-[13px]">
          {prepared.entity === 'materials' ? `${plural(stock, 'stock de départ sera écrit', 'stocks de départ seront écrits')}` : `${plural(stock, 'pièce entrera', 'pièces entreront')} à l’atelier`} au journal des mouvements, comme un inventaire. Annuler l’import écrira le mouvement inverse.
          {prepared.entity === 'catalog' && ' Les déclinaisons déjà présentes (ignorées ou complétées) ne créent pas de pièces.'}
          {prepared.entity === 'pieces' && ' Les références vides sont attribuées automatiquement.'}
        </p>
      )}
      <div className="flex gap-1 text-[13px]">
        {([['all', 'Toutes', prepared.rows.length], ['ok', 'Prêtes', counts.ok], ['duplicates', 'Déjà présentes', counts.duplicates], ['errors', 'Erreurs', counts.errors]] as const).map(([k, label, n]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={cn('border px-2.5 py-1', filter === k ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>{label} <span className="text-muted-foreground">{n}</span></button>
        ))}
      </div>
      {/* Un seul défilement (celui de la fenêtre) ; l'en-tête du tableau reste visible */}
      <div className="border">
        <table className="w-full table-fixed text-[13px]">
          <thead className="sticky -top-4 z-10 bg-surface sm:-top-5 shadow-[0_1px_0_var(--color-border)]">
            <tr className="border-b text-left text-[12px] text-muted-foreground">
              <th className="w-12 px-2 py-2 font-medium">Ligne</th>
              <th className="w-[38%] px-2 font-medium">{spec.label}</th>
              {cols.map((f, i) => <th key={f.key} className={cn('truncate px-2 font-medium', i > 1 && 'hidden md:table-cell', i > 0 && 'hidden sm:table-cell')}>{f.label}</th>)}
              <th className="w-[22%] px-2 font-medium">État</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.slice(0, 200).map((r) => {
              const s = rowState(r);
              return (
                <tr key={r.index} className={cn(s === 'error' && 'bg-danger-soft/40', s === 'duplicate' && 'bg-warning-soft/40')}>
                  <td className="px-2 py-1.5 font-mono text-[12px] text-muted-foreground">{r.index + 2}</td>
                  <td className="truncate px-2 font-medium" title={spec.title(r.record, r.meta)}>{spec.title(r.record, r.meta)}</td>
                  {cols.map((f, i) => <td key={f.key} className={cn('truncate px-2', i > 1 && 'hidden md:table-cell', i > 0 && 'hidden sm:table-cell', r.badFields.includes(f.key) && 'font-medium text-danger')}>{cell(r, f.key)}</td>)}
                  <td className="px-2 text-[12.5px]">
                    {s === 'error' && <span className="text-danger">{r.errors.join(' · ')}</span>}
                    {s === 'duplicate' && <span>{r.duplicateOf === 'file' ? 'Répétée dans le fichier' : 'Déjà dans OrfèSync'}</span>}
                    {s === 'warning' && <span className="text-muted-foreground">{r.warnings.join(' · ')}</span>}
                    {s === 'ok' && <Check className="size-4 text-success" />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length > 200 && <p className="px-3 py-2 text-[12.5px] text-muted-foreground">… et {shown.length - 200} autres lignes.</p>}
        {!shown.length && <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">Aucune ligne.</p>}
      </div>
    </div>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: 'success' | 'warning' | 'danger' }) {
  return (
    <div className={cn('border px-3 py-2.5', n > 0 && { success: 'border-success/40 bg-success-soft/50', warning: 'border-warning/40 bg-warning-soft/50', danger: 'border-danger/30 bg-danger-soft/50' }[tone])}>
      <span className="font-mono text-[22px] font-semibold">{n.toLocaleString('fr-FR')}</span> <span className="text-[13px] text-muted-foreground">{label}</span>
    </div>
  );
}

function ImportButton({ prepared, duplicates, label, onRun, progress }: { prepared: PreparedTable; duplicates: DuplicateMode; label: string; onRun(): Promise<void>; progress?: { done: number; total: number } }) {
  const n = prepared.rows.filter((r) => !r.errors.length && (!r.duplicateOf || duplicates !== 'skip') && !(r.duplicateOf === 'file' && duplicates === 'fill')).length;
  if (progress) return <Button disabled aria-live="polite"><Loader2 className="animate-spin" /> Photos des modèles : {progress.done} / {progress.total}</Button>;
  return <Button disabled={!n} onClick={onRun}><Check /> Importer {n.toLocaleString('fr-FR')} ligne{n > 1 ? 's' : ''}<span className="sr-only"> ({label})</span></Button>;
}

// =================================================================== 4. terminé
function DoneStep({ result, photosFailed, entity, prepared, table, fileName, onOpen, onLabels, onUndo }: { result: ImportResult; photosFailed: number; entity: ImportTable; prepared?: PreparedTable; table?: RawTable; fileName?: string; onOpen(): void; onLabels(href: string): void; onUndo(): Promise<void> }) {
  const spec = ENTITIES[entity];
  const errors = prepared?.rows.filter((r) => r.errors.length) ?? [];
  // Pièces créées (liste de pièces, ou stock d'un catalogue) : proposer leurs étiquettes
  const labelCount = result.batchId ? (entity === 'pieces' ? result.created : result.pieces ?? 0) : 0;
  // Lignes en erreur telles qu'elles étaient dans le fichier, avec la raison : à corriger puis réimporter
  const downloadErrors = async () => {
    if (!table) return;
    await downloadGrid(`lignes-a-corriger-${(fileName ?? 'import').replace(/\.[^.]+$/, '')}`, 'À corriger', {
      headers: ['Erreur', ...table.headers],
      rows: errors.map((r) => [r.errors.join(' · '), ...(table.rows[r.index] ?? []).map((c) => (c instanceof Date ? c.toLocaleDateString('fr-FR') : typeof c === 'boolean' ? (c ? 'Oui' : 'Non') : c))]),
    }, 'xlsx');
  };
  return (
    <div className="mx-auto max-w-xl space-y-5 py-4 text-center">
      <CheckCircle2 className="mx-auto size-12 text-success" />
      <div>
        <p className="display text-[22px]">{result.created || result.updated ? 'Import terminé' : 'Rien à importer'}</p>
        <p className="mt-1 text-[14px] text-muted-foreground">
          {[
            result.created && plural(result.created, 'ligne importée', 'lignes importées'),
            result.models && plural(result.models, 'modèle créé', 'modèles créés'),
            result.pieces && plural(result.pieces, 'pièce entrée à l’atelier', 'pièces entrées à l’atelier'),
            result.photos && plural(result.photos, 'photo reprise de la boutique', 'photos reprises de la boutique'),
            result.clients && plural(result.clients, 'fiche client créée', 'fiches clients créées'),
            result.clientsLinked && plural(result.clientsLinked, 'client retrouvé', 'clients retrouvés'),
            result.updated && plural(result.updated, 'fiche complétée', 'fiches complétées'),
            result.skipped && plural(result.skipped, 'ligne ignorée (déjà présente)', 'lignes ignorées (déjà présentes)'),
            result.invalid && plural(result.invalid, 'ligne en erreur', 'lignes en erreur'),
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={onOpen}>Voir {spec.plural.toLowerCase()} <ArrowRight /></Button>
        {errors.length > 0 && <Button variant="outline" onClick={downloadErrors}><Download /> Lignes à corriger (Excel)</Button>}
        {labelCount > 0 && <Button variant="outline" onClick={() => onLabels(`/pieces/etiquettes?import=${result.batchId}`)}><Printer /> Imprimer les étiquettes de ces {labelCount.toLocaleString('fr-FR')} pièce{labelCount > 1 ? 's' : ''}</Button>}
        {result.batchId && result.created > 0 && <Button variant="ghost" onClick={onUndo}><Undo2 /> Annuler cet import</Button>}
      </div>
      {photosFailed > 0 && <p className="text-[12.5px] text-muted-foreground">{plural(photosFailed, 'image n’a pas pu être récupérée', 'images n’ont pas pu être récupérées')} : ajoutez-les depuis la fiche du modèle.</p>}
      {result.batchId && <p className="text-[12.5px] text-muted-foreground">Vous pourrez aussi l’annuler plus tard depuis Réglages → Import & export.{result.updated ? ' Les fiches complétées ne sont pas annulées.' : ''}</p>}
    </div>
  );
}
