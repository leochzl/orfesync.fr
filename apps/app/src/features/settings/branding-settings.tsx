'use client';
import { useEffect, useRef, useState } from 'react';
import { Eye, ImagePlus, Loader2, Palette, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { invoiceTotals } from '@orfesync/finance';
import type { Workshop } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { saveLogo } from '@/lib/blobs';
import { saveWorkshop, workshopName } from '@/lib/domain/workshop';
import { isoDay, sellerSnapshotOf, type DocPrintData } from '@/lib/domain/invoices';
import { BlobImage } from '@/components/photo-picker';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const DEFAULT_ACCENT = '#8a2a35';
const SWATCHES: [string, string][] = [
  ['#8a2a35', 'Grenat'],
  ['#221a1a', 'Encre'],
  ['#2f5d62', 'Sapin'],
  ['#263a5e', 'Bleu nuit'],
  ['#5e2d5a', 'Prune'],
  ['#a0672a', 'Ocre'],
  ['#5b6b3a', 'Olive'],
];
const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
const initials = (name: string) => name.replace(/['’]/g, ' ').split(/[\s-]+/).filter((w) => w && !['de', 'du', 'des', 'la', 'le', 'les', 'et', 'l', 'd', '&'].includes(w.toLowerCase())).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'A';

/** Facture d'exemple (données fictives) pour l'aperçu de l'identité des documents. */
function sampleInvoice(w: Workshop): DocPrintData {
  const vat = { vatRegime: w.vatRegime };
  const lines = [
    { label: 'Bague Lune, argent 925', nature: 'sale' as const, qty: 1, unitPriceCents: 14_500, ...(w.vatRegime === 'assujetti' ? { vatRatePct: 20 } : {}) },
    { label: 'Gravure d’initiales', nature: 'service' as const, qty: 1, unitPriceCents: 2_500, ...(w.vatRegime === 'assujetti' ? { vatRatePct: 20 } : {}) },
  ];
  const totals = invoiceTotals({ lines }, vat);
  return {
    kind: 'invoice',
    title: 'Facture',
    number: 'F-EXEMPLE',
    draft: false,
    issuedAt: isoDay(),
    dueLabel: 'Échéance',
    seller: sellerSnapshotOf(w),
    client: { name: 'Cliente exemple', address: '1 rue de l’Exemple, 75000 Paris' },
    lines: [
      { label: lines[0]!.label, detail: 'Réf. EX-26-0001 · 925 ‰ · 4,20 g', nature: 'Vente', qty: 1, unitCents: 14_500, totalCents: 14_500, ...(w.vatRegime === 'assujetti' ? { vatPct: 20 } : {}) },
      { label: lines[1]!.label, nature: 'Prestation', qty: 1, unitCents: 2_500, totalCents: 2_500, ...(w.vatRegime === 'assujetti' ? { vatPct: 20 } : {}) },
    ],
    vatRegime: w.vatRegime,
    totals,
    deductions: [],
    paidCents: 0,
    balanceCents: totals.ttcCents,
    mentions: ['Aperçu : document d’exemple, sans valeur. Les mentions légales réelles sont ajoutées à l’émission.'],
    ...(w.branding ? { branding: w.branding } : {}),
  };
}

/** Réglages → Atelier : logo, couleur d'accent et mention OrfèSync des documents (docs/9_PROPAGATION.md §3). */
export function BrandingSettings() {
  const w = useWorkshop();
  const b = w.branding ?? {};
  const accent = isHex(b.accent ?? '') ? b.accent! : DEFAULT_ACCENT;
  const [hex, setHex] = useState(accent);
  const [busy, setBusy] = useState<'logo' | 'preview' | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => setHex(accent), [accent]);

  const save = async (patch: Partial<NonNullable<Workshop['branding']>>, msg = 'Identité des documents enregistrée') => {
    const next = { ...b, ...patch };
    for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined) delete next[k];
    await saveWorkshop(db(), { branding: next });
    toast.success(msg);
  };

  const pickLogo = async (f?: File) => {
    if (!f) return;
    setBusy('logo');
    try {
      const old = b.logoBlobId;
      const id = await saveLogo(db(), f);
      await save({ logoBlobId: id }, 'Logo enregistré');
      if (old) await db().remove('blobs', old).catch(() => undefined);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      if (file.current) file.current.value = '';
    }
  };

  const removeLogo = async () => {
    const old = b.logoBlobId;
    await save({ logoBlobId: undefined }, 'Logo retiré');
    if (old) await db().remove('blobs', old).catch(() => undefined);
  };

  const applyHex = (v: string) => {
    const x = v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`;
    if (!isHex(x)) return void toast.error('Couleur invalide : format #rrggbb, par exemple #8a2a35.');
    if (x.toLowerCase() !== accent.toLowerCase()) void save({ accent: x.toLowerCase() });
  };

  const preview = async () => {
    setBusy('preview');
    const tab = window.open('', '_blank');
    try {
      const { renderInvoicePdf } = await import('@/features/invoices/invoice-pdf');
      const url = URL.createObjectURL(await renderInvoicePdf(sampleInvoice(w)));
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      toast.error(`Aperçu impossible : ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader title="Identité des documents" icon={<Palette />} description="Votre logo et votre couleur sur les factures, devis, bons de dépôt, reçus, certificats et bilans." />
      <CardBody className="space-y-6">
        <div className="flex flex-wrap items-start gap-5">
          <div className="flex size-28 shrink-0 items-center justify-center border bg-white p-2">
            {b.logoBlobId ? (
              <BlobImage id={b.logoBlobId} className="max-h-full max-w-full object-contain" alt="Logo de l’atelier" />
            ) : (
              <span className="flex size-16 items-center justify-center text-[22px] font-semibold text-white" style={{ backgroundColor: accent }} aria-label="Monogramme">{initials(workshopName(w))}</span>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[14px] font-medium">Logo</p>
            <p className="text-[13px] text-muted-foreground">PNG (fond transparent conseillé) ou JPEG. L’image est réduite sur l’appareil et gardée avec vos données. Sans logo, vos initiales sur un carré de couleur.</p>
            <div className="flex flex-wrap gap-2">
              <input ref={file} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => void pickLogo(e.target.files?.[0])} />
              <Button type="button" variant="outline" onClick={() => file.current?.click()} disabled={busy === 'logo'}>
                {busy === 'logo' ? <Loader2 className="animate-spin" /> : <ImagePlus />} {b.logoBlobId ? 'Changer le logo' : 'Importer un logo'}
              </Button>
              {b.logoBlobId && <Button type="button" variant="ghost" className="text-danger" onClick={() => void removeLogo()}><Trash2 /> Retirer</Button>}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[14px] font-medium">Couleur d’accent</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur d’accent">
              {SWATCHES.map(([c, label]) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={accent.toLowerCase() === c}
                  title={label}
                  aria-label={label}
                  onClick={() => void save({ accent: c })}
                  className={cn('size-9 border-2 transition-shadow', accent.toLowerCase() === c ? 'border-foreground shadow-[0_0_0_2px_white_inset]' : 'border-transparent')}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <Field label="Code couleur" className="w-36">
              <Input
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                onBlur={(e) => applyHex(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyHex(hex))}
                className="font-mono"
                maxLength={7}
                aria-invalid={!isHex(hex.startsWith('#') ? hex : `#${hex}`)}
              />
            </Field>
          </div>
        </div>

        <div className="space-y-1.5">
          <Checkbox checked={b.poweredBy !== false} onChange={(e) => void save({ poweredBy: e.target.checked })} label="Mentionner OrfèSync sur mes documents et e-mails" />
          <p className="pl-7 text-[12.5px] text-muted-foreground">« Propulsé par OrfèSync » en bas de vos documents et e-mails, et un bandeau avec QR sur ceux envoyés aux boutiques et bijoutiers (bons de dépôt, relevés, factures pro). C’est ce qui fait connaître l’app auprès d’autres créatrices et créateurs, et vous rapporte des mois offerts grâce au parrainage.</p>
        </div>

        <Button type="button" variant="outline" onClick={() => void preview()} disabled={busy === 'preview'}>
          {busy === 'preview' ? <Loader2 className="animate-spin" /> : <Eye />} Aperçu d’une facture
        </Button>
      </CardBody>
    </Card>
  );
}
