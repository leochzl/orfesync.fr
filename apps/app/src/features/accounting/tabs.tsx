'use client';
import { DataMenu } from '@/features/import/data-menu';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download, FileSpreadsheet, Plus, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { PAYMENT_METHOD_LABELS, checkContinuity, formatEuros, periodsFor, type ThresholdLevel } from '@orfesync/finance';
import type { Expense } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { EXPENSE_CATEGORY_LABEL, declaration, invoicesCsv, purchases, purchasesCsv, recettes, recettesCsv, thresholds } from '@/lib/domain/accounting';
import { KIND_LABEL, METHOD_LABEL, isoDay } from '@/lib/domain/invoices';
import { saveWorkshop } from '@/lib/domain/workshop';
import { downloadText } from '@/lib/download';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, Progress } from '@/components/ui/card';
import { Checkbox, Field, NativeSelect } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { BlobImage } from '@/components/photo-picker';
import { ExpenseDialog } from './expense-dialog';
import { cn, fmtDate, money } from '@/lib/utils';

/** Recalcule quand une table comptable change. */
function useBooksVersion() {
  const a = useTable('invoices');
  const b = useTable('posSales');
  const c = useTable('purchases');
  const d = useTable('expenses');
  const e = useTable('counterparties');
  return [a, b, c, d, e] as const;
}

const NATURE = { sale: 'Vente', service: 'Prestation', mixed: 'Mixte' } as const;

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-1 border border-warning/40 bg-warning-soft p-3 text-[13px]">
      {items.map((w) => <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{w}</p>)}
    </div>
  );
}

// ------------------------------------------------------------------ livre des recettes
export function RecettesTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const book = useMemo(() => recettes(db(), year, w), [year, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  const invoices = v[0];
  const byNumber = useMemo(() => new Map(invoices.filter((i) => i.number).map((i) => [i.number!, i.id])), [invoices]);
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Encaissé" value={money(book.totalCents)} />
        <Stat label="Dont ventes de bijoux" value={money(book.salesCents)} />
        <Stat label="Dont prestations" value={money(book.servicesCents)} />
      </div>
      <Card>
        <CardHeader title={`Livre des recettes ${year}`} description="Encaissements dans l’ordre chronologique : paiements de factures et d’acomptes, remboursements d’avoirs, tickets de caisse." />
        {book.rows.length === 0 ? (
          <EmptyState icon={<Receipt />} title="Aucun encaissement" description="Enregistrez les paiements sur vos factures : ils apparaissent ici." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead><tr className="border-y bg-muted/40 text-left text-[12px] text-muted-foreground"><th className="px-4 py-2 font-medium">Date</th><th className="font-medium">Référence</th><th className="font-medium">Client</th><th className="font-medium">Nature</th><th className="font-medium">Mode</th><th className="px-4 text-right font-medium">Montant</th></tr></thead>
              <tbody className="divide-y">
                {book.rows.map((r, i) => {
                  const id = r.source === 'invoice' ? byNumber.get(r.ref) : undefined;
                  return (
                    <tr key={`${r.ref}-${i}`}>
                      <td className="px-4 py-2 whitespace-nowrap">{fmtDate(r.date, 'dd/MM/yyyy')}</td>
                      <td className="font-mono text-[12.5px]">{id ? <Link className="hover:underline" href={`/factures/fiche?id=${id}`}>{r.ref}</Link> : r.ref}</td>
                      <td className="max-w-48 truncate">{r.client || (r.source === 'pos' ? 'Ticket de caisse' : '')}</td>
                      <td>{NATURE[r.nature]}</td>
                      <td>{PAYMENT_METHOD_LABELS[r.method]}</td>
                      <td className={cn('px-4 text-right font-mono', r.amountCents < 0 && 'text-danger')}>{money(r.amountCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ dépenses et registre des achats
export function DepensesTab({ year }: { year: number }) {
  const v = useBooksVersion();
  const expenses = v[3];
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const register = useMemo(() => purchases(db(), year), [year, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => expenses.filter((e) => e.date.startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date)), [expenses, year]);
  const byCategory = useMemo(() => {
    const m = new Map<Expense['category'], number>();
    for (const e of mine) m.set(e.category, (m.get(e.category) ?? 0) + e.amountCents);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [mine]);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader title={`Dépenses ${year}`} description="Fournitures, outillage, salons, garantie, envois… avec le justificatif photographié." action={<div className="flex gap-2"><DataMenu entity="expenses" label={false} /><Button size="sm" onClick={() => setEditing('new')}><Plus />Dépense</Button></div>} />
          {mine.length === 0 ? (
            <EmptyState title="Aucune dépense saisie" description="Les achats de métal et les rachats à des particuliers (Achats & récupérations) sont déjà repris dans le registre ci-dessous." />
          ) : (
            <div className="divide-y">
              {mine.map((e) => (
                <button key={e.id} type="button" onClick={() => setEditing(e)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[14px] hover:bg-muted/60">
                  <span className="w-20 text-[12.5px] text-muted-foreground">{fmtDate(e.date, 'dd/MM')}</span>
                  <span className="min-w-0 flex-1 truncate">{e.label}<span className="block truncate text-[12px] text-muted-foreground">{e.supplier} · {EXPENSE_CATEGORY_LABEL[e.category]} · {METHOD_LABEL[e.method]}</span></span>
                  {e.receiptBlobId ? <BlobImage id={e.receiptBlobId} thumb className="size-8 border object-cover" /> : <span className="text-[11.5px] text-warning">sans justificatif</span>}
                  <span className="font-mono">{money(e.amountCents)}</span>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Par catégorie" />
          <CardBody className="grid gap-1.5 text-[13.5px]">
            {byCategory.length === 0 && <p className="text-muted-foreground">—</p>}
            {byCategory.map(([k, c]) => <div key={k} className="flex justify-between"><span className="text-muted-foreground">{EXPENSE_CATEGORY_LABEL[k]}</span><span className="font-mono">{money(c)}</span></div>)}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title={`Registre des achats ${year}`} description="Achats de matière (fournisseurs, rachats à des particuliers) et dépenses saisies, par date." action={<span className="font-mono text-[14px] font-semibold">{money(register.totalCents)}</span>} />
        {register.rows.length === 0 ? (
          <p className="px-5 pb-5 text-[13.5px] text-muted-foreground">Aucun achat sur l’année.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead><tr className="border-y bg-muted/40 text-left text-[12px] text-muted-foreground"><th className="px-4 py-2 font-medium">Date</th><th className="font-medium">Fournisseur</th><th className="font-medium">Libellé</th><th className="font-medium">Mode</th><th className="font-medium">Pièce</th><th className="px-4 text-right font-medium">Montant</th></tr></thead>
              <tbody className="divide-y">
                {register.rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 whitespace-nowrap">{fmtDate(r.date, 'dd/MM/yyyy')}</td>
                    <td className="max-w-40 truncate">{r.supplier}</td>
                    <td className="max-w-64 truncate">{r.label}</td>
                    <td>{PAYMENT_METHOD_LABELS[r.method]}</td>
                    <td className="font-mono text-[12px]">{r.docRef ?? ''}</td>
                    <td className="px-4 text-right font-mono">{money(r.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <ExpenseDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} expense={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

// ------------------------------------------------------------------ URSSAF
export function UrssafTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const periods = useMemo(() => periodsFor(year, w.urssafFrequency), [year, w.urssafFrequency]);
  const today = isoDay();
  const defaultIdx = Math.max(0, periods.findIndex((p) => p.to < today && p.deadline >= today) >= 0 ? periods.findIndex((p) => p.to < today && p.deadline >= today) : periods.filter((p) => p.from <= today).length - 1);
  const [idx, setIdx] = useState(defaultIdx);
  const period = periods[Math.min(idx, periods.length - 1)]!;
  const d = useMemo(() => declaration(db(), period, w), [period, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-4">
      {w.statut !== 'micro' && (
        <Warnings items={['Votre statut (Réglages › Atelier) n’est pas « micro-entreprise » : cette estimation ne s’applique pas à votre cas. Voyez votre experte-comptable.']} />
      )}
      <Card>
        <CardBody className="grid gap-3 pt-5 sm:grid-cols-[220px_1fr] sm:items-end">
          <Field label={w.urssafFrequency === 'monthly' ? 'Mois' : 'Trimestre'}>
            <NativeSelect value={String(Math.min(idx, periods.length - 1))} onChange={(e) => setIdx(Number(e.target.value))}>
              {periods.map((p, i) => <option key={p.from} value={i}>{p.label}</option>)}
            </NativeSelect>
          </Field>
          <p className="text-[13.5px] text-muted-foreground">Du {fmtDate(period.from)} au {fmtDate(period.to)} · à déclarer et payer avant le <span className="font-medium text-foreground">{fmtDate(period.deadline)}</span> (date à vérifier sur votre espace URSSAF). Fréquence et versement libératoire : Réglages › Atelier.</p>
        </CardBody>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Chiffre d’affaires à déclarer" description="Encaissé sur la période, hors taxes, arrondi à l’euro." />
          <CardBody className="grid gap-3">
            <Big label="Ventes de marchandises (BIC)" value={`${d.toDeclare.salesEuros.toLocaleString('fr-FR')} €`} sub={money(d.salesCents)} />
            <Big label="Prestations de services artisanales (BIC)" value={`${d.toDeclare.servicesEuros.toLocaleString('fr-FR')} €`} sub={money(d.servicesCents)} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Cotisations estimées" description={`Taux en vigueur au ${fmtDate(d.rates.paramsValidFrom)}, connus au ${d.rates.knownAt}.`} />
          <CardBody className="grid gap-1.5 text-[14px]">
            <Row label={`Ventes — ${pct(d.rates.salesPct)}`} value={money(d.contributionsCents.sales)} />
            <Row label={`Prestations — ${pct(d.rates.servicesPct)}`} value={money(d.contributionsCents.services)} />
            <Row label={`Formation professionnelle — ${pct(d.rates.cfpPct)}`} value={money(d.contributionsCents.cfp)} />
            {w.liberatoire && <Row label={`Versement libératoire — ${pct(d.rates.liberatoireSalesPct)} / ${pct(d.rates.liberatoireServicesPct)}`} value={money(d.contributionsCents.liberatoire)} />}
            <div className="mt-1 flex justify-between border-t pt-2 text-[16px] font-semibold"><span>Total estimé</span><span className="font-mono">{money(d.totalCents)}</span></div>
          </CardBody>
        </Card>
      </div>
      <Warnings items={d.warnings} />
      <Card>
        <CardHeader title="ACRE" description="Réduction de cotisations les premiers mois d’activité, selon votre date de début. À vérifier sur votre espace URSSAF." />
        <CardBody className="grid gap-3 sm:grid-cols-[auto_220px] sm:items-end">
          <Checkbox checked={!!w.acre} onChange={(e) => saveWorkshop(db(), { acre: e.target.checked })} label="Je bénéficie de l’ACRE sur cette période" />
          <Field label="Début d’activité"><DateInput value={w.activityStart ?? ''} onValueChange={(v) => saveWorkshop(db(), { activityStart: v || undefined })} /></Field>
        </CardBody>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ seuils
const LEVEL_TONE: Record<ThresholdLevel, 'primary' | 'warning' | 'danger'> = { ok: 'primary', near: 'warning', exceeded: 'danger', exceeded_major: 'danger' };

export function SeuilsTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const { ca, status } = useMemo(() => thresholds(db(), year, w), [year, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader title={`Chiffre d’affaires encaissé ${year}`} description={`Hors taxes, au ${fmtDate(String(year) === isoDay().slice(0, 4) ? isoDay() : `${year}-12-31`)}.`} />
        <CardBody className="grid gap-3 sm:grid-cols-3">
          <Big label="Total" value={money(ca.totalCents)} />
          <Big label="Ventes" value={money(ca.salesCents)} />
          <Big label="Prestations" value={money(ca.servicesCents)} />
        </CardBody>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {status.checks.map((c) => (
          <Card key={c.code}>
            <CardBody className="grid gap-2 pt-5">
              <p className="font-medium">{c.label}</p>
              <Progress value={c.ratioPct} tone={LEVEL_TONE[c.level] === 'primary' ? 'primary' : LEVEL_TONE[c.level]} />
              <p className="flex justify-between text-[13px] text-muted-foreground"><span className="font-mono">{formatEuros(c.amountCents)}</span><span>seuil {formatEuros(c.limitCents)}{c.majorLimitCents ? ` · majoré ${formatEuros(c.majorLimitCents)}` : ''}</span></p>
              <p className={cn('text-[13px]', c.level !== 'ok' && 'font-medium text-danger', c.level === 'near' && 'text-foreground')}>{c.message}</p>
            </CardBody>
          </Card>
        ))}
      </div>
      <Warnings items={status.warnings} />
    </div>
  );
}

// ------------------------------------------------------------------ exports
export function ExportsTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const invoices = v[0];
  const continuity = useMemo(() => checkContinuity(invoices.filter((r) => !r.deletedAt && r.number).map((r) => r.number!)), [invoices]);
  const file = (name: string, csv: string) => {
    downloadText(name, csv);
    toast.success('Fichier téléchargé');
  };
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader title="Pour votre experte-comptable" icon={<FileSpreadsheet />} description="Fichiers CSV (séparateur « ; », virgule décimale) qui s’ouvrent dans un tableur." />
        <CardBody className="grid gap-2 sm:grid-cols-3">
          <Button variant="outline" onClick={() => file(`recettes-${year}.csv`, recettesCsv(db(), year, w))}><Download />Livre des recettes {year}</Button>
          <Button variant="outline" onClick={() => file(`achats-${year}.csv`, purchasesCsv(db(), year))}><Download />Registre des achats {year}</Button>
          <Button variant="outline" onClick={() => file(`factures-${year}.csv`, invoicesCsv(db(), year, w))}><Download />Factures et avoirs {year}</Button>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Contrôle de la numérotation" description="Factures, avoirs, acomptes et devis : numéros continus par série d’appareil et par année." />
        <CardBody className="text-[13.5px]">
          {continuity.ok ? (
            <p className="text-success">Aucun trou ni doublon détecté sur cet appareil.</p>
          ) : (
            <div className="grid gap-1">
              {continuity.issues.map((i) => (
                <p key={`${i.kind}${i.series}${i.year}`}>{KIND_LABEL[i.kind]} — série {i.series}, {i.year} : {i.missing.length ? `absents ${i.missing.join(', ')}` : ''} {i.duplicates.length ? `doublons ${i.duplicates.join(', ')}` : ''}</p>
              ))}
              {continuity.invalid.length > 0 && <p>Numéros illisibles : {continuity.invalid.join(', ')}</p>}
              <p className="text-muted-foreground">Un autre appareil n’est peut-être pas encore synchronisé.</p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ petits blocs
const pct = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')} %`;
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span className="font-mono">{value}</span></div>;
}
function Big({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border p-3">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[22px] font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[11.5px] text-muted-foreground">exact : {sub}</p>}
    </div>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[22px] font-semibold tabular-nums">{value}</p>
    </Card>
  );
}
