'use client';
/**
 * « Envoyer le catalogue » (docs/15_CATALOGUE_DEPOT.md §7) : publie le catalogue (et, si coché, la page de gestion),
 * puis envoie un e-mail au nom de l'atelier : logo, mosaïque de photos, bouton « Voir le catalogue », encadré
 * « Gestion du dépôt » (2ᵉ bouton + QR). Dernier envoi gardé sur le dépôt ; confirmation si moins de 24 h.
 */
import { useEffect, useState } from 'react';
import { Eye, Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import type { consignmentState } from '@orfesync/consignment';
import type { Client, ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { workshopName } from '@/lib/domain/workshop';
import { publishCatalog } from '@/lib/domain/portal';
import { blobToBase64, isEmail, sendOrQueue } from '@/lib/domain/outbox';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { confirmDialog } from '@/components/ui/confirm';
import { fmtDate, fmtRelative, money } from '@/lib/utils';

const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`;

function draft(c: ConsignmentRecord, name: string, pieceCount: number, management: boolean) {
  return {
    subject: `${name} — ${plural(pieceCount, 'pièce')} en dépôt chez vous`,
    message: [
      'Bonjour,',
      `Voici le catalogue des pièces que je vous confie (dépôt n° ${c.number}, jusqu’au ${fmtDate(c.dueDate, 'd MMMM yyyy')}) : photos, déclinaisons et prix publics. Vous pouvez le montrer à votre équipe et à vos clients.`,
      management ? 'Le bouton « Gérer le dépôt » ouvre votre page de suivi : une pièce vendue s’y indique d’un geste, et je reçois un e-mail tout de suite. Ce second lien vous est réservé.' : '',
      `Belle journée,\n${name}`,
    ].filter(Boolean).join('\n\n'),
  };
}

export function CatalogMailDialog({ c, shop, st, pieceCount, depositPdf, open, onOpenChange, onPreview }: {
  c: ConsignmentRecord;
  shop?: Client;
  st: ReturnType<typeof consignmentState>;
  pieceCount: number;
  depositPdf: () => Promise<Blob>;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Ouvre l'aperçu (la fenêtre se ferme : l'aperçu passe au premier plan). */
  onPreview: () => void;
}) {
  const w = useWorkshop();
  const name = workshopName(w);
  const first = !c.catalogSentAt;
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [management, setManagement] = useState(true);
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const demo = open && isDemo();

  useEffect(() => {
    if (!open) return;
    const withManagement = first || !!c.portalPublished;
    const d = draft(c, name, pieceCount, withManagement);
    setTo(c.catalogSentTo ?? shop?.email ?? '');
    setSubject(d.subject);
    setMessage(d.message);
    setManagement(withManagement);
    setAttach(first);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le paragraphe « Gérer le dépôt » suit la case, tant que le message n'a pas été retouché à la main.
  const toggleManagement = (v: boolean) => {
    setManagement(v);
    const before = draft(c, name, pieceCount, !v).message;
    if (message === before) setMessage(draft(c, name, pieceCount, v).message);
  };

  const send = async () => {
    if (!isEmail(to)) return void toast.error('Adresse e-mail invalide.');
    if (c.catalogSentAt && Date.now() - Date.parse(c.catalogSentAt) < 864e5) {
      const ok = await confirmDialog({
        title: 'Déjà envoyé récemment',
        description: `Le catalogue a été envoyé ${fmtRelative(c.catalogSentAt)}${c.catalogSentTo ? ` à ${c.catalogSentTo}` : ''}. Le renvoyer quand même ?`,
        confirmLabel: 'Renvoyer',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const { catalogUrl, manageUrl, payload } = await publishCatalog(db(), c.id, { management });
      const gallery = payload.models.flatMap((m) => m.photos.slice(0, 1)).concat(payload.models.flatMap((m) => m.photos.slice(1, 2))).slice(0, 6);
      const blob = attach ? await depositPdf() : null;
      const r = await sendOrQueue(db(), {
        template: 'consignment_catalog',
        to: to.trim(),
        subject: subject.trim() || draft(c, name, pieceCount, management).subject,
        title: `${plural(pieceCount, 'pièce')} de ${name} chez ${shop?.name ?? 'vous'}`,
        paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
        rows: [
          { k: 'Dépôt', v: c.number },
          { k: 'Jusqu’au', v: fmtDate(c.dueDate, 'd MMMM yyyy') },
          { k: 'Pièces', v: String(pieceCount) },
          { k: 'Valeur publique', v: money(st.valuePublicCents || 0), total: true },
        ],
        audience: 'pro',
        ...(w.email && isEmail(w.email) ? { replyTo: w.email } : {}),
        link: { label: 'Voir le catalogue', url: catalogUrl },
        catalog: { gallery, ...(payload.workshop.logo ? { logoUrl: payload.workshop.logo } : {}), ...(management && manageUrl ? { manageUrl } : {}) },
        ...(blob ? { attachment: { filename: `bon-${c.number}.pdf`, contentBase64: await blobToBase64(blob) } } : {}),
      });
      await db().update('consignments', c.id, { catalogSentAt: new Date().toISOString(), catalogSentTo: to.trim() });
      toast.success(r === 'sent' ? 'Catalogue envoyé à la boutique' : 'Hors connexion : l’e-mail partira au retour du réseau');
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent title="Envoyer le catalogue" description={`Un e-mail au nom de ${name}, les réponses arrivent ${w.email ? `à ${w.email}` : 'à l’adresse de l’atelier (Réglages)'}.`}>
          <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            {demo && <p role="status" className="border border-warning/30 bg-warning-soft px-3 py-2 text-[13px]">{DEMO_BLOCKED} L’aperçu du catalogue reste disponible.</p>}
            {c.catalogSentAt && (
              <p className="border bg-muted/50 px-3 py-2 text-[13px]">Dernier envoi : {fmtDate(c.catalogSentAt, "d MMMM 'à' HH'h'mm")}{c.catalogSentTo ? ` à ${c.catalogSentTo}` : ''}.</p>
            )}
            <Field label="Destinataire" hint={!shop?.email ? 'Astuce : ajoutez l’e-mail sur la fiche de la boutique pour le retrouver ici.' : undefined}>
              <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="boutique@exemple.fr" />
            </Field>
            <Field label="Objet"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label="Message"><Textarea rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <div className="space-y-2">
              <Checkbox checked={management} onChange={(e) => toggleManagement(e.target.checked)} label="Joindre l’accès gestion du dépôt (2ᵉ bouton et QR : la boutique indique ses ventes, vous recevez un e-mail)" />
              <Checkbox checked={attach} onChange={(e) => setAttach(e.target.checked)} label="Joindre le bon de dépôt (PDF)" />
            </div>
            <p className="text-[12.5px] text-muted-foreground">L’e-mail montre votre logo, quelques photos du lot et un bouton « Voir le catalogue ». Mention « Propulsé par OrfèSync » en pied.</p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => { onOpenChange(false); onPreview(); }}><Eye /> Voir le catalogue</Button>
              <Button type="submit" disabled={busy || demo}>{busy ? <Loader2 className="animate-spin" /> : <Mail />}Envoyer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
