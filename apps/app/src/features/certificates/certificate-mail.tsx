'use client';
import { pdfImage } from '@/lib/blobs';
/**
 * Envoi d'un certificat d'authenticité par e-mail à la cliente (docs/9_PROPAGATION.md §4) : PDF joint, lien vers la
 * vitrine de l'atelier si elle existe. Adresse préremplie depuis la facture de la pièce, si on la retrouve.
 */
import { useEffect, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import type { Certificate } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { workshopName } from '@/lib/domain/workshop';
import { blobToBase64, isEmail, sendOrQueue } from '@/lib/domain/outbox';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { fmtDate } from '@/lib/utils';

/** E-mail de la cliente qui a acheté la pièce (dernière facture émise qui la contient), sinon vide. */
function buyerEmail(pieceId: string): string {
  const store = db();
  const inv = store
    .all('invoices')
    .filter((i) => i.status !== 'draft' && i.status !== 'cancelled' && i.lines.some((l) => l.pieceId === pieceId))
    .sort((a, b) => (b.issuedAt ?? '').localeCompare(a.issuedAt ?? ''))[0];
  if (!inv) return '';
  return inv.clientSnapshot?.email ?? (inv.clientId ? store.get('clients', inv.clientId)?.email : undefined) ?? '';
}

export function CertificateMailButton({ c }: { c: Certificate }) {
  const w = useWorkshop();
  const name = workshopName(w);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const demo = open && isDemo();
  useEffect(() => {
    if (!open) return;
    setTo(buyerEmail(c.pieceId));
    setMessage(`Bonjour,\n\nVoici le certificat d’authenticité de votre bijou « ${c.content.label} » (n° ${c.number}, émis le ${fmtDate(c.issuedAt, 'd MMMM yyyy')}), en pièce jointe. Gardez-le précieusement avec votre bijou.\n\nMerci pour votre confiance,\n${name}`);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (!isEmail(to)) return void toast.error('Adresse e-mail invalide.');
    setBusy(true);
    try {
      const photo = await pdfImage(c.content.photoBlobId ? db().get('blobs', c.content.photoBlobId)?.data : undefined);
      const { renderCertificatePdf } = await import('./certificate-pdf');
      const pdf = await renderCertificatePdf(c, photo || undefined);
      const vitrine = c.content.showcaseUrl && /^https?:\/\//.test(c.content.showcaseUrl) ? c.content.showcaseUrl : w.showcase?.url;
      const r = await sendOrQueue(db(), {
        template: 'certificate',
        to: to.trim(),
        subject: `Certificat d’authenticité ${c.number} — ${name}`,
        title: c.content.label,
        paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
        rows: [
          { k: 'Certificat', v: c.number },
          { k: 'Référence', v: c.content.ref },
          ...(c.content.hallmarks ? [{ k: 'Poinçons', v: c.content.hallmarks }] : []),
          ...(c.content.recycled ? [{ k: 'Métal', v: 'Recyclé' }] : []),
        ],
        audience: 'client',
        ...(w.email && isEmail(w.email) ? { replyTo: w.email } : {}),
        ...(vitrine && /^https?:\/\//.test(vitrine) ? { link: { label: `Découvrir ${name}`, url: vitrine } } : {}),
        attachment: { filename: `${c.number}.pdf`, contentBase64: await blobToBase64(pdf) },
      });
      toast.success(r === 'sent' ? 'Certificat envoyé' : 'Hors connexion : l’e-mail partira au retour du réseau');
      setOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="icon-sm" variant="ghost" aria-label="Envoyer par e-mail" title="Envoyer par e-mail" onClick={() => setOpen(true)}><Mail /></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Envoyer le certificat" description={`${c.number} · PDF joint, au nom de ${name}.`}>
          <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            {demo && <p role="status" className="border border-warning/30 bg-warning-soft px-3 py-2 text-[13px]">{DEMO_BLOCKED} Quittez la démo pour envoyer de vrais e-mails.</p>}
            <Field label="Destinataire"><Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="cliente@exemple.fr" /></Field>
            <Field label="Message"><Textarea rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
              <Button type="submit" disabled={busy || demo}>{busy ? <Loader2 className="animate-spin" /> : <Mail />}Envoyer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
