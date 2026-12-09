'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Piece } from '@orfesync/db-local';
import { useTable } from '@/lib/hooks';
import { PieceLabel, type LabelFormat } from '@/features/pieces/piece-label';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Switch } from '@/components/ui/input';

export default function Page() {
  return <Suspense><Labels /></Suspense>;
}

// Planche A4 de 65 étiquettes autocollantes 38,1 × 21,2 mm (5 × 13), format courant du commerce.
const SHEET = { cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.65, gapX: 2.54, gapY: 0 };
const PER_SHEET = SHEET.cols * SHEET.rows;
const FORMAT_KEY = 'ofs-label-format';

/** Impression d'étiquettes (docs/4_UI_UX.md §7) : `?ids=a,b,c`. QR `ofs:p:{ref}` + référence + prix. */
function Labels() {
  const ids = (useSearchParams().get('ids') ?? '').split(',').filter(Boolean);
  const all = useTable('pieces');
  const [format, setFormat] = useState<LabelFormat>('queue');
  const [showPrice, setShowPrice] = useState(true);
  const [copies, setCopies] = useState(1);
  const [skip, setSkip] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const f = localStorage.getItem(FORMAT_KEY);
    if (f === 'queue' || f === 'a4') setFormat(f);
  }, []);
  const chooseFormat = (f: LabelFormat) => { setFormat(f); localStorage.setItem(FORMAT_KEY, f); };

  const pieces = useMemo(() => {
    const byId = new Map(all.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter((p): p is Piece => !!p);
  }, [all, ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const labels = useMemo(() => pieces.flatMap((p) => Array.from({ length: Math.max(1, copies) }, () => p)), [pieces, copies]);

  const sheets = useMemo(() => {
    const cells: (Piece | null)[] = [...Array.from({ length: skip }, () => null), ...labels];
    const out: (Piece | null)[][] = [];
    for (let i = 0; i < cells.length; i += PER_SHEET) out.push(cells.slice(i, i + PER_SHEET));
    return out;
  }, [labels, skip]);

  const back = <Link href="/pieces" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Pièces</Link>;
  if (!ids.length || (all.length > 0 && !pieces.length)) {
    return (
      <div className="space-y-4">
        {back}
        <Card><EmptyState title="Aucune pièce à étiqueter" description="Sélectionnez des pièces dans la liste, puis « Étiquettes »." action={<Button asChild variant="outline"><Link href="/pieces">Choisir des pièces</Link></Button>} /></Card>
      </div>
    );
  }

  const pageCss = format === 'queue' ? '@page { size: 22mm 10mm; margin: 0; }' : '@page { size: A4 portrait; margin: 0; }';

  return (
    <div className="space-y-5">
      {back}
      <PageHeader
        title="Étiquettes"
        description={`${labels.length} étiquette${labels.length > 1 ? 's' : ''} · le QR se lit avec le scanner de l’app, même hors ligne.`}
        actions={<Button onClick={() => window.print()}><Printer /> Imprimer</Button>}
      />
      <Card>
        <CardHeader title="Format" />
        <CardBody className="grid gap-4 sm:grid-cols-4">
          <Field label="Étiquettes" className="sm:col-span-2">
            <NativeSelect value={format} onChange={(e) => chooseFormat(e.target.value as LabelFormat)}>
              <option value="queue">Queue de rat 22 × 10 mm (imprimante thermique)</option>
              <option value="a4">Planche A4 · 65 étiquettes 38,1 × 21,2 mm</option>
            </NativeSelect>
          </Field>
          <Field label="Exemplaires par pièce">
            <Input inputMode="numeric" className="text-right font-mono" value={copies} onChange={(e) => setCopies(Math.min(20, Math.max(1, Math.round(Number(e.target.value)) || 1)))} />
          </Field>
          {format === 'a4' && (
            <Field label="Commencer à l’étiquette n°" hint="Pour une planche déjà entamée">
              <Input inputMode="numeric" className="text-right font-mono" value={skip + 1} onChange={(e) => setSkip(Math.min(PER_SHEET - 1, Math.max(0, (Math.round(Number(e.target.value)) || 1) - 1)))} />
            </Field>
          )}
          <div className="sm:col-span-4">
            <Switch checked={showPrice} onCheckedChange={setShowPrice} label="Afficher le prix public" />
          </div>
          <p className="text-[12.5px] text-muted-foreground sm:col-span-4">
            Dans la fenêtre d’impression : échelle 100 %, sans marges, sans en-têtes ni pieds de page. Faites un essai sur papier ordinaire et vérifiez que le QR se lit à l’appareil photo.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Aperçu" description={format === 'a4' ? `${sheets.length} planche${sheets.length > 1 ? 's' : ''}` : 'Taille réelle × 3'} />
        <CardBody>
          {format === 'queue' ? (
            <div className="flex flex-wrap gap-6">
              {labels.map((p, i) => (
                <div key={i} className="origin-top-left border border-dashed border-foreground/30" style={{ width: '66mm', height: '30mm' }}>
                  <div style={{ transform: 'scale(3)', transformOrigin: 'top left' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="mx-auto w-fit space-y-4">
                {sheets.map((cells, i) => <Sheet key={i} cells={cells} showPrice={showPrice} preview />)}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {mounted && createPortal(
        <div className="ofs-print">
          <style>{`
            @media screen { .ofs-print { display: none; } }
            @media print {
              ${pageCss}
              html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
              body > *:not(.ofs-print) { display: none !important; }
              .ofs-print { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .ofs-print .ofs-page { break-after: page; page-break-after: always; overflow: hidden; }
              .ofs-print .ofs-page:last-child { break-after: auto; page-break-after: auto; }
            }
          `}</style>
          {format === 'queue'
            ? labels.map((p, i) => <div key={i} className="ofs-page" style={{ width: '22mm', height: '10mm' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>)
            : sheets.map((cells, i) => <Sheet key={i} cells={cells} showPrice={showPrice} />)}
        </div>,
        document.body,
      )}
    </div>
  );
}

function Sheet({ cells, showPrice, preview }: { cells: (Piece | null)[]; showPrice: boolean; preview?: boolean }) {
  return (
    <div
      className={preview ? 'border bg-white shadow-sheet' : 'ofs-page'}
      style={{
        width: '210mm',
        height: '297mm',
        boxSizing: 'border-box',
        paddingTop: `${SHEET.top}mm`,
        paddingLeft: `${SHEET.left}mm`,
        display: 'grid',
        gridTemplateColumns: `repeat(${SHEET.cols}, ${SHEET.w}mm)`,
        gridAutoRows: `${SHEET.h}mm`,
        columnGap: `${SHEET.gapX}mm`,
        rowGap: `${SHEET.gapY}mm`,
        alignContent: 'start',
      }}
    >
      {cells.map((p, i) => (
        <div key={i} className={preview ? 'outline outline-1 -outline-offset-1 outline-foreground/10' : undefined}>
          {p && <PieceLabel piece={p} format="a4" showPrice={showPrice} />}
        </div>
      ))}
    </div>
  );
}
