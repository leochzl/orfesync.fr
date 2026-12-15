'use client';
import { useMemo, useState } from 'react';
import { PackageCheck, Plus, Send, Stamp } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams, isPrecious } from '@orfesync/metals';
import { WORKSHOP, pieceLocation } from '@orfesync/stock';
import type { AssayShipment } from '@orfesync/db-local';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, DateInput, Field } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { MetalBadge, MoneyInput, StatusPill } from '@/components/metal';
import { fmtDate, money, today } from '@/lib/utils';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { receiveFromAssay, sendToAssay } from './assay-actions';

/** Envois au bureau de garantie (version simple) : envoi des pièces à poinçonner, puis réception. */
export function AssayTab() {
  const w = useWorkshop();
  const shipments = useTable('assayShipments');
  const pieces = useById('pieces');
  const [sending, setSending] = useState(false);
  const [receiving, setReceiving] = useState<AssayShipment | null>(null);
  const rows = useMemo(() => [...shipments].sort((a, b) => b.sentAt.localeCompare(a.sentAt)), [shipments]);
  const [statut, setStatut] = useUrlParam<'tout' | 'en-cours' | 'recus'>('envois', 'tout');
  const [q, setQ] = useState('');
  const counts = useMemo(() => ({ tout: rows.length, 'en-cours': rows.filter((s) => s.status !== 'received').length, recus: rows.filter((s) => s.status === 'received').length }), [rows]);
  const shown = useMemo(() => rows.filter((s) =>
    (statut === 'tout' || (statut === 'en-cours' ? s.status !== 'received' : s.status === 'received')) &&
    (!q.trim() || matches(`${s.number} ${s.pieceIds.map((id) => `${pieces.get(id)?.ref ?? ''} ${pieces.get(id)?.label ?? ''}`).join(' ')}`, q))), [rows, statut, q, pieces]);
  const fees = shown.reduce((n, s) => n + (s.feesCents ?? 0), 0);
  const pieceCount = shown.reduce((n, s) => n + s.pieceIds.length, 0);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Garantie" icon={<Stamp />} description="Informations de l’atelier (Réglages › Atelier)." />
        <CardBody className="grid gap-2 text-[13.5px] sm:grid-cols-3">
          <p><span className="text-muted-foreground">Bureau de rattachement</span><br />{w.assayOffice || '—'}</p>
          <p><span className="text-muted-foreground">Déclaration d’existence</span><br /><span className="font-mono">{w.declarationExistence?.number || '—'}</span>{w.declarationExistence?.date ? ` du ${fmtDate(w.declarationExistence.date, 'dd/MM/yyyy')}` : ''}</p>
          <p><span className="text-muted-foreground">Poinçon de maître</span><br />{[w.hallmark?.symbol, w.hallmark?.letters].filter(Boolean).join(' · ') || '—'}</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Envois au poinçonnage" icon={<Send />} description="Chaque envoi et chaque retour s’inscrivent au livre de police." action={<Button size="sm" onClick={() => setSending(true)}><Plus /> Nouvel envoi</Button>} />
        {rows.length === 0 ? (
          <EmptyState icon={<Stamp />} title="Aucun envoi" description="Préparez un envoi avec les pièces de l’atelier à poinçonner." />
        ) : (
          <>
          <div className="flex flex-wrap items-center gap-2 border-t px-3 py-3 sm:px-5">
            <FilterChips label="Envois" value={statut} onChange={setStatut} options={[
              { value: 'tout', label: 'Tous', count: counts.tout },
              { value: 'en-cours', label: 'À la garantie', count: counts['en-cours'], tone: 'primary' },
              { value: 'recus', label: 'Reçus', count: counts.recus },
            ]} />
            {rows.length > 5 && <SearchInput value={q} onChange={setQ} placeholder="N° d’envoi, réf. de pièce…" className="w-full sm:ml-auto sm:w-60" />}
          </div>
          {shown.length === 0 ? (
            <EmptyState title="Rien dans ce filtre" action={<Button size="sm" variant="outline" onClick={() => { setStatut('tout'); setQ(''); }}>Effacer les filtres</Button>} />
          ) : (
          <>
          {/* Téléphone : lignes compactes */}
          <ul className="divide-y border-t md:hidden">
            {shown.map((s) => (
              <li key={s.id} className="px-4 py-2.5">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium"><span className="font-mono">{s.number}</span> <span className="font-normal text-muted-foreground">· {fmtDate(s.sentAt, 'dd/MM/yyyy')}</span></p>
                    <p className="text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">{s.pieceIds.length} pièce{s.pieceIds.length > 1 ? 's' : ''} : <span className="font-mono">{s.pieceIds.map((id) => pieces.get(id)?.ref ?? '?').join(', ')}</span></p>
                  </div>
                  <div className="shrink-0 text-right">
                    {s.status === 'received' ? <StatusPill tone="success">Reçu le {fmtDate(s.receivedAt, 'dd/MM')}</StatusPill> : <StatusPill tone="warning">À la garantie</StatusPill>}
                    {s.feesCents ? <p className="mt-1 font-mono text-[12.5px] tabular-nums">{money(s.feesCents)}</p> : null}
                  </div>
                </div>
                {s.status === 'sent' && <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => setReceiving(s)}><PackageCheck /> Réceptionner</Button>}
              </li>
            ))}
          </ul>
          {/* iPad et ordinateur : tableau */}
          <div className="hidden overflow-x-auto border-t md:block">
            <table className="w-full min-w-[600px] text-[13.5px]">
              <thead className="border-b text-left text-[12px] text-muted-foreground">
                <tr><th className="px-5 py-2 font-medium">N°</th><th className="px-3 py-2 font-medium">Envoyé le</th><th className="px-3 py-2 font-medium">Pièces</th><th className="px-3 py-2 font-medium">Statut</th><th className="px-3 py-2 text-right font-medium">Frais</th><th className="px-5 py-2" /></tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((s) => (
                  <tr key={s.id} className="align-top">
                    <td className="px-5 py-2.5 font-mono text-[12.5px]">{s.number}</td>
                    <td className="px-3 py-2.5">{fmtDate(s.sentAt, 'dd/MM/yyyy')}</td>
                    <td className="px-3 py-2.5 text-[12.5px]">{s.pieceIds.map((id) => pieces.get(id)?.ref ?? '?').join(', ')}</td>
                    <td className="px-3 py-2.5">{s.status === 'received' ? <StatusPill tone="success">Reçu le {fmtDate(s.receivedAt, 'dd/MM')}</StatusPill> : <StatusPill tone="warning">À la garantie</StatusPill>}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.feesCents ? money(s.feesCents) : '—'}</td>
                    <td className="px-5 py-2.5 text-right">{s.status === 'sent' && <Button size="sm" variant="outline" onClick={() => setReceiving(s)}><PackageCheck /> Réceptionner</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-[12.5px] sm:px-5 text-muted-foreground">
            <span>{shown.length} envoi{shown.length > 1 ? 's' : ''} · {pieceCount} pièce{pieceCount > 1 ? 's' : ''}</span>
            {fees > 0 && <span className="ml-auto">Frais <span className="font-mono text-foreground">{money(fees)}</span></span>}
          </div>
          </>
        )}
      </Card>
      <SendDialog open={sending} onOpenChange={setSending} />
      <ReceiveDialog shipment={receiving} onClose={() => setReceiving(null)} />
    </div>
  );
}

function SendDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(today());
  const candidates = useMemo(() => pieces.filter((p) => !p.hallmarked && isPrecious(p.metal) && pieceLocation(movements, p.id) === WORKSHOP), [pieces, movements]);
  const missingWeight = candidates.filter((p) => selected.has(p.id) && !p.realWeightMg);
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setSelected(new Set()); }}>
      <DialogContent title="Nouvel envoi à la garantie" description="Pièces en métal précieux, à l’atelier, non encore poinçonnées.">
        {candidates.length === 0 ? <p className="text-[13.5px] text-muted-foreground">Aucune pièce à envoyer. Les pièces se créent dans Fabrication.</p> : (
          <div className="space-y-4">
            <Field label="Date d’envoi"><DateInput value={date} onValueChange={(v: string) => setDate(v || today())} max={today()} clearable={false} /></Field>
            <ul className="max-h-72 divide-y overflow-y-auto border">
              {candidates.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-[13.5px]">
                  <Checkbox checked={selected.has(p.id)} onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(p.id); else s.delete(p.id); setSelected(s); }} />
                  <span className="font-mono text-[12.5px]">{p.ref}</span>
                  <span className="min-w-0 flex-1 truncate">{p.label}</span>
                  <MetalBadge metal={p.metal} fineness={p.fineness} />
                  <span className="font-mono text-[12.5px]">{p.realWeightMg ? formatGrams(p.realWeightMg) : '—'}</span>
                </li>
              ))}
            </ul>
            {missingWeight.length > 0 && <p className="text-[12.5px] text-warning">Pièce(s) sans poids réel ({missingWeight.map((p) => p.ref).join(', ')}) : elles ne pourront pas figurer au livre de police. Pesez-les d’abord.</p>}
          </div>
        )}
        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!selected.size} onClick={async () => {
            try { await sendToAssay([...selected], date); toast.success('Envoi enregistré.'); setSelected(new Set()); onOpenChange(false); } catch (e) { toast.error((e as Error).message); }
          }}>Envoyer {selected.size || ''} pièce{selected.size > 1 ? 's' : ''}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiveDialog({ shipment, onClose }: { shipment: AssayShipment | null; onClose: () => void }) {
  const [date, setDate] = useState(today());
  const [fees, setFees] = useState<number | undefined>();
  return (
    <Dialog open={!!shipment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Réception ${shipment?.number ?? ''}`} description="Les pièces reviennent à l’atelier et sont marquées poinçonnées.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reçu le"><DateInput value={date} onValueChange={(v: string) => setDate(v || today())} max={today()} clearable={false} /></Field>
          <Field label="Frais de garantie" hint="Pour mémoire ; la dépense se saisira dans Ma compta."><MoneyInput valueCents={fees} onChangeCents={setFees} /></Field>
        </div>
        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={async () => {
            try { await receiveFromAssay(shipment!.id, date, fees); toast.success('Retour de la garantie enregistré.'); onClose(); } catch (e) { toast.error((e as Error).message); }
          }}>Réceptionner</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
