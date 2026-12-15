'use client';
import { pdfImage } from '@/lib/blobs';
/**
 * Certificat d'authenticité d'une pièce. Composant à brancher où l'on veut :
 *   <CertificateDialog pieceId={id} />                       → bouton « Certificat » + fenêtre
 *   <CertificateDialog pieceId={id} open={o} onOpenChange={setO} />   → fenêtre pilotée
 * Utilisé par la fiche facture et par l'onglet Registres › Certificats (`/registres?onglet=certificats&piece=id`).
 */
import { useEffect, useMemo, useState } from 'react';
import { Award, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { Certificate } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { downloadBlob } from '@/lib/download';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { BlobImage } from '@/components/photo-picker';
import { Grams, MetalBadge } from '@/components/metal';
import { fmtDate } from '@/lib/utils';
import { hallmarksText, issueCertificate, showcaseUrl, tracedRecycled } from './certificates';
import { CertificateMailButton } from './certificate-mail';

export async function downloadCertificate(c: Certificate) {
  const photo = await pdfImage(c.content.photoBlobId ? db().get('blobs', c.content.photoBlobId)?.data : undefined);
  const { renderCertificatePdf } = await import('./certificate-pdf');
  downloadBlob(`${c.number}.pdf`, await renderCertificatePdf(c, photo || undefined));
}

export function CertificateDialog({ pieceId, open, onOpenChange, label = 'Certificat' }: { pieceId: string; open?: boolean; onOpenChange?: (v: boolean) => void; label?: string }) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const setOpen = onOpenChange ?? setInner;
  const w = useWorkshop();
  const piece = useTable('pieces').find((p) => p.id === pieceId);
  const certificates = useTable('certificates');
  const existing = useMemo(() => certificates.filter((c) => c.pieceId === pieceId).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)), [certificates, pieceId]);
  const [recycled, setRecycled] = useState(false);
  const [hallmarks, setHallmarks] = useState('');
  const [designation, setDesignation] = useState('');
  useEffect(() => {
    if (!isOpen || !piece) return;
    setRecycled(tracedRecycled(db(), piece));
    setHallmarks(hallmarksText(db(), piece) ?? '');
    setDesignation(piece.label);
  }, [isOpen, piece?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {open === undefined && <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Award />{label}</Button>}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent title="Certificat d’authenticité" description="Numéroté et figé à l’émission. Aucune valeur d’assurance n’y figure.">
          {!piece ? (
            <p className="p-6 text-muted-foreground">Pièce introuvable.</p>
          ) : (
            <div className="grid gap-4 p-4 sm:p-6">
              <div className="flex gap-3">
                <div className="size-20 shrink-0 border bg-muted"><BlobImage id={piece.photoBlobIds[0]} thumb className="size-full object-cover" /></div>
                <div className="grid content-start gap-1 text-[13.5px]">
                  <p className="font-mono text-[12.5px]">{piece.ref}</p>
                  <p className="flex flex-wrap items-center gap-2"><MetalBadge metal={piece.metal} fineness={piece.fineness} /><Grams mg={piece.realWeightMg} /></p>
                  {!piece.photoBlobIds.length && <p className="text-[12px] text-muted-foreground">Sans photo : ajoutez-en une sur la fiche pièce pour l’imprimer.</p>}
                </div>
              </div>
              <Field label="Désignation"><Input value={designation} onChange={(e) => setDesignation(e.target.value)} /></Field>
              <Field label="Poinçons" hint={w.preciousMetals ? 'Poinçon de maître et, si la pièce est poinçonnée, poinçon de garantie.' : undefined}><Input value={hallmarks} onChange={(e) => setHallmarks(e.target.value)} placeholder="—" /></Field>
              <Checkbox checked={recycled} onChange={(e) => setRecycled(e.target.checked)} label="Métal recyclé (issu de la refonte de bijoux anciens)" />
              {!showcaseUrl(w.slug) && <p className="text-[12px] text-muted-foreground">Le QR vers votre vitrine apparaîtra quand Ma vitrine aura une adresse.</p>}
              <DialogFooter>
                <Button onClick={async () => {
                  try {
                    const c = await issueCertificate(db(), piece.id, { recycled, hallmarks, label: designation });
                    toast.success(`Certificat ${c.number} émis`);
                    await downloadCertificate(c);
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}><Award />Émettre et télécharger</Button>
              </DialogFooter>
              {existing.length > 0 && (
                <div className="grid gap-1 border-t pt-3">
                  <p className="text-[12px] uppercase tracking-wider text-muted-foreground">Déjà émis</p>
                  {existing.map((c) => (
                    <div key={c.id} className="flex items-center gap-3 text-[13.5px]">
                      <span className="font-mono">{c.number}</span>
                      <span className="flex-1 text-muted-foreground">{fmtDate(c.issuedAt)}</span>
                      <Button size="icon-sm" variant="ghost" aria-label="Télécharger" onClick={() => downloadCertificate(c)}><Download /></Button>
                      <CertificateMailButton c={c} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Liste de tous les certificats (pour l'onglet Registres › Certificats). */
export function CertificatesList({ pieceId }: { pieceId?: string }) {
  const certificates = useTable('certificates');
  const rows = useMemo(() => certificates.filter((c) => !pieceId || c.pieceId === pieceId).sort((a, b) => (b.number ?? '').localeCompare(a.number ?? '')), [certificates, pieceId]);
  if (!rows.length) return <p className="py-6 text-center text-[13.5px] text-muted-foreground">Aucun certificat émis.</p>;
  return (
    <div className="divide-y">
      {rows.map((c) => (
        <div key={c.id} className="flex items-center gap-3 py-2.5 text-[14px]">
          <span className="font-mono text-[12.5px]">{c.number}</span>
          <span className="min-w-0 flex-1 truncate">{c.content.label} <span className="font-mono text-[12px] text-muted-foreground">{c.content.ref}</span></span>
          <span className="text-[12.5px] text-muted-foreground">{fmtDate(c.issuedAt)}</span>
          <Button size="icon-sm" variant="ghost" aria-label="Télécharger" onClick={() => downloadCertificate(c)}><Download /></Button>
          <CertificateMailButton c={c} />
        </div>
      ))}
    </div>
  );
}
