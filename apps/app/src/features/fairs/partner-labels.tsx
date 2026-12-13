'use client';
/**
 * Étiquettes QR provisoires des pièces des partenaires (docs/14_STAND_PARTAGE.md §4.1) : même QR `ofs:p:{ref}`
 * que les pièces de l'atelier, lu par la caisse du salon. Rien n'est marqué « imprimé » : ces pièces ne sont pas au stock.
 */
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Printer, Tags } from 'lucide-react';
import { db } from '@/lib/data';
import { useById, useTable } from '@/lib/hooks';
import { layoutSheets } from '@/lib/domain/labels';
import { partnerStock } from '@/lib/domain/stand';
import { LabelPrint, LabelSheet, PER_SHEET, PieceLabel, type LabelFormat, type LabelPiece } from '@/features/pieces/piece-label';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Switch } from '@/components/ui/input';
import { money } from '@/lib/utils';

const FORMAT_KEY = 'ofs-label-format';
const clampInt = (v: string, min: number, max: number, fallback: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || fallback));

export function PartnerLabels({ fairId, partnerId }: { fairId: string; partnerId?: string }) {
  const fair = useById('fairs').get(fairId);
  const sales = useTable('posSales');
  const [format, setFormat] = useState<LabelFormat>('queue');
  const [showPrice, setShowPrice] = useState(true);
  const [skip, setSkip] = useState(0);
  const [qty, setQty] = useState<Map<string, number>>(new Map());
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const f = localStorage.getItem(FORMAT_KEY);
    if (f === 'queue' || f === 'a4') setFormat(f);
  }, []);

  const rows = useMemo(() => {
    if (!fair) return [];
    return (fair.partners ?? [])
      .filter((p) => !partnerId || p.id === partnerId)
      .flatMap((p) => partnerStock(db(), fair, p.id).filter((x) => x.item.ref).map((x) => ({ ...x, partner: p })));
  }, [fair, partnerId, sales]); // eslint-disable-line react-hooks/exhaustive-deps

  const qtyOf = (id: string, left: number) => qty.get(id) ?? left;
  const labels = useMemo<LabelPiece[]>(() => rows.flatMap((r) => Array.from({ length: qtyOf(r.item.id, r.left) }, () => ({
    ref: r.item.ref!,
    pricePublicCents: r.item.priceCents,
    label: `${r.partner.name} · ${r.item.label}`,
  }))), [rows, qty]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useMemo(() => layoutSheets(labels, format === 'a4' ? skip : 0, PER_SHEET), [labels, skip, format]);
  const missingRef = fair ? (fair.partners ?? []).filter((p) => !partnerId || p.id === partnerId).some((p) => p.items.some((i) => !i.ref)) : false;
  const who = partnerId ? fair?.partners?.find((p) => p.id === partnerId)?.name : undefined;

  if (!fair) return <EmptyState icon={<Tags />} title="Salon introuvable" action={<Button asChild variant="outline"><Link href="/salons">Salons</Link></Button>} />;
  return (
    <div className="space-y-5">
      <Link href={`/salons/fiche?id=${fair.id}`} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {fair.name}</Link>
      <PageHeader
        title={who ? `Étiquettes de ${who}` : 'Étiquettes des partenaires'}
        description={`${labels.length} étiquette${labels.length > 1 ? 's' : ''} · provisoires, pour ce salon : la caisse lit leur QR comme celui de vos pièces.`}
        actions={<Button disabled={!labels.length} onClick={() => window.print()}><Printer /> Imprimer{labels.length ? ` (${labels.length})` : ''}</Button>}
      />
      <Card>
        <CardHeader title="Pièces" description={missingRef ? 'Des pièces n’ont pas encore de référence : ouvrez « Pièces » de la partenaire puis « Étiquettes QR ».' : 'Une étiquette par pièce restante, modifiable.'} />
        <CardBody>
          {rows.length === 0 ? <p className="text-[13.5px] text-muted-foreground">Aucune pièce avec une référence.</p> : (
            <ul className="max-h-[22rem] divide-y overflow-y-auto border">
              {rows.map((r) => (
                <li key={r.item.id} className="flex items-center gap-3 px-3 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[13px] font-medium">{r.item.ref}</p>
                    <p className="truncate text-[12px] text-muted-foreground">{r.partner.name} · {r.item.label}</p>
                  </div>
                  <span className="hidden font-mono text-[12.5px] sm:inline">{money(r.item.priceCents)}</span>
                  <Input aria-label={`Étiquettes pour ${r.item.ref}`} inputMode="numeric" className="h-8 w-14 text-right font-mono" value={qtyOf(r.item.id, r.left)} onChange={(e) => setQty((cur) => new Map(cur).set(r.item.id, clampInt(e.target.value, 0, 99, 0)))} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Format" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Étiquettes" className="sm:col-span-2">
            <NativeSelect value={format} onChange={(e) => { const f = e.target.value as LabelFormat; setFormat(f); localStorage.setItem(FORMAT_KEY, f); }}>
              <option value="queue">Queue de rat 22 × 10 mm (imprimante thermique)</option>
              <option value="a4">Planche A4 · 65 étiquettes 38,1 × 21,2 mm</option>
            </NativeSelect>
          </Field>
          {format === 'a4' && (
            <Field label="Commencer à l’étiquette n°">
              <Input inputMode="numeric" className="text-right font-mono" value={skip + 1} onChange={(e) => setSkip(clampInt(e.target.value, 1, PER_SHEET, 1) - 1)} />
            </Field>
          )}
          <div className="sm:col-span-3"><Switch checked={showPrice} onCheckedChange={setShowPrice} label="Afficher le prix" /></div>
        </CardBody>
      </Card>
      {labels.length > 0 && (
        <Card>
          <CardHeader title="Aperçu" />
          <CardBody>
            {format === 'queue' ? (
              <div className="flex flex-wrap gap-6">
                {labels.slice(0, 40).map((p, i) => (
                  <div key={i} className="border border-dashed border-foreground/30" style={{ width: '66mm', height: '30mm' }}>
                    <div style={{ transform: 'scale(3)', transformOrigin: 'top left' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto"><div className="mx-auto w-fit space-y-4">{sheets.map((cells, i) => <LabelSheet key={i} cells={cells} showPrice={showPrice} preview />)}</div></div>
            )}
          </CardBody>
        </Card>
      )}
      {mounted && <LabelPrint format={format} labels={labels} sheets={sheets} showPrice={showPrice} />}
    </div>
  );
}
