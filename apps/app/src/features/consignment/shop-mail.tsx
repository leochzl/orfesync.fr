'use client';
/**
 * Envois à la boutique d'un dépôt (docs/9_PROPAGATION.md §4) : bon de dépôt, rappel d'échéance, relevé.
 * Vrais e-mails au nom de l'atelier (POST /api/mail via sendOrQueue) : adresse préremplie depuis la fiche boutique,
 * message modifiable, PDF joint au choix. Le lien parrainé est ajouté par le serveur, jamais ici.
 */
import { useEffect, useState } from 'react';
import { BellRing, FileText, Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import type { consignmentState } from '@orfesync/consignment';
import type { Client, ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { workshopName } from '@/lib/domain/workshop';
import { blobToBase64, isEmail, sendOrQueue, type MailPayload } from '@/lib/domain/outbox';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { fmtDate, money } from '@/lib/utils';

export type ShopMailMode = 'deposit' | 'reminder' | 'statement';
type State = ReturnType<typeof consignmentState>;

const TEMPLATE: Record<ShopMailMode, MailPayload['template']> = { deposit: 'consignment', reminder: 'consignment_reminder', statement: 'consignment_statement' };
const DIALOG_TITLE: Record<ShopMailMode, string> = { deposit: 'Envoyer à la boutique', reminder: 'Rappel d’échéance', statement: 'Envoyer le relevé' };
const long = (iso: string) => fmtDate(iso, 'd MMMM yyyy');
const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`;

/** Lien du portail utilisable dans un e-mail (https ; http accepté en développement). */
const portalLink = (c: ConsignmentRecord) => (c.portalPublished && c.portalUrl && /^https?:\/\//.test(c.portalUrl) ? c.portalUrl : undefined);

function draft(mode: ShopMailMode, c: ConsignmentRecord, st: State, name: string, pieceCount: number) {
  const url = portalLink(c);
  const portal = url ? 'Le portail du dépôt (lien ci-dessous) liste les pièces ; vous y indiquez chaque vente d’un geste (bouton « Vendue »). Ce lien est personnel, merci de ne pas le diffuser.' : '';
  if (mode === 'deposit') {
    return {
      subject: `Dépôt ${c.number} — ${name}`,
      title: `Dépôt n° ${c.number}`,
      message: [`Bonjour,`, `Voici le récapitulatif du dépôt n° ${c.number} : ${plural(pieceCount, 'pièce')}, jusqu’au ${long(c.dueDate)}. Le bon de dépôt est en pièce jointe.`, portal, `Merci pour votre confiance,\n${name}`].filter(Boolean).join('\n\n'),
      rows: [
        { k: 'Dépôt', v: c.number },
        { k: 'Pièces', v: String(pieceCount) },
        { k: 'Échéance', v: long(c.dueDate) },
        { k: 'Valeur publique', v: money(st.valuePublicCents || 0), total: true },
      ],
    };
  }
  if (mode === 'reminder') {
    const late = st.daysToDue < 0;
    return {
      subject: `Échéance du dépôt ${c.number} — ${name}`,
      title: late ? `Le dépôt n° ${c.number} est arrivé à échéance` : `Le dépôt n° ${c.number} arrive à échéance`,
      message: [
        `Bonjour,`,
        `${late ? `Le dépôt n° ${c.number} est arrivé à échéance le ${long(c.dueDate)}` : `Le dépôt n° ${c.number} arrive à échéance le ${long(c.dueDate)}`} : ${plural(st.onDeposit.length, 'pièce')} ${st.onDeposit.length > 1 ? 'sont' : 'est'} encore chez vous.`,
        url ? 'Pouvez-vous vérifier les ventes sur le portail du dépôt avant que nous organisions le retour (ou un renouvellement) ?' : 'Pouvez-vous me dire quelles pièces ont été vendues, que nous organisions le retour (ou un renouvellement) ?',
        `Merci,\n${name}`,
      ].join('\n\n'),
      rows: [
        { k: 'Dépôt', v: c.number },
        { k: 'Échéance', v: long(c.dueDate) },
        { k: 'Encore en boutique', v: String(st.onDeposit.length) },
        { k: 'Vendues', v: String(st.sold.length) },
      ],
    };
  }
  return {
    subject: `Relevé du dépôt ${c.number} — ${name}`,
    title: `Relevé du dépôt n° ${c.number}`,
    message: [`Bonjour,`, `Voici le relevé du dépôt n° ${c.number} au ${long(new Date().toISOString())}, en pièce jointe : ${plural(st.sold.length, 'pièce')} ${st.sold.length > 1 ? 'vendues' : 'vendue'}, ${plural(st.returned.length, 'pièce')} ${st.returned.length > 1 ? 'revenues' : 'revenue'}.`, `Merci de me signaler tout écart.\n\n${name}`].join('\n\n'),
    rows: [
      { k: 'Dépôt', v: c.number },
      { k: 'Vendues', v: String(st.sold.length) },
      { k: 'Revenues', v: String(st.returned.length) },
      { k: 'En boutique', v: String(st.onDeposit.length) },
      { k: 'Montant dû', v: money(st.dueCents), total: true },
    ],
  };
}

export function ShopMailDialog({ mode, c, shop, st, pieceCount, pdf, pdfName, open, onOpenChange }: {
  mode: ShopMailMode;
  c: ConsignmentRecord;
  shop?: Client;
  st: State;
  pieceCount: number;
  /** PDF joint (bon de dépôt ou relevé) ; absent pour le rappel. */
  pdf?: () => Promise<Blob>;
  pdfName?: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const w = useWorkshop();
  const name = workshopName(w);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attach, setAttach] = useState(true);
  const [busy, setBusy] = useState(false);
  const demo = open && isDemo();
  useEffect(() => {
    if (!open) return;
    const d = draft(mode, c, st, name, pieceCount);
    setTo(shop?.email ?? '');
    setSubject(d.subject);
    setMessage(d.message);
    setAttach(!!pdf);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (!isEmail(to)) return void toast.error('Adresse e-mail invalide.');
    setBusy(true);
    try {
      const d = draft(mode, c, st, name, pieceCount);
      const url = portalLink(c);
      const blob = attach && pdf ? await pdf() : null;
      const r = await sendOrQueue(db(), {
        template: TEMPLATE[mode],
        to: to.trim(),
        subject: subject.trim() || d.subject,
        title: d.title,
        paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
        rows: d.rows,
        audience: 'pro',
        ...(w.email && isEmail(w.email) ? { replyTo: w.email } : {}),
        ...(url ? { link: { label: 'Ouvrir le portail du dépôt', url } } : {}),
        ...(blob ? { attachment: { filename: pdfName ?? `${c.number}.pdf`, contentBase64: await blobToBase64(blob) } } : {}),
      });
      toast.success(r === 'sent' ? 'E-mail envoyé à la boutique' : 'Hors connexion : l’e-mail partira au retour du réseau');
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={DIALOG_TITLE[mode]} description={`Un e-mail au nom de ${name}, les réponses arrivent ${w.email ? `à ${w.email}` : 'à l’adresse de l’atelier (Réglages)'}.`}>
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {demo && <p role="status" className="border border-warning/30 bg-warning-soft px-3 py-2 text-[13px]">{DEMO_BLOCKED} Quittez la démo pour envoyer de vrais e-mails.</p>}
          <Field label="Destinataire" hint={!shop?.email ? 'Astuce : ajoutez l’e-mail sur la fiche de la boutique pour le retrouver ici.' : undefined}>
            <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="boutique@exemple.fr" />
          </Field>
          <Field label="Objet"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Message"><Textarea rows={9} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          {pdf && <Checkbox checked={attach} onChange={(e) => setAttach(e.target.checked)} label={mode === 'statement' ? 'Joindre le relevé (PDF)' : 'Joindre le bon de dépôt (PDF)'} />}
          {!portalLink(c) && mode !== 'statement' && <p className="text-[12.5px] text-muted-foreground">Publiez le portail boutique pour ajouter un bouton « Ouvrir le portail du dépôt » à l’e-mail.</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={busy || demo}>{busy ? <Loader2 className="animate-spin" /> : <Mail />}Envoyer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Boutons « Envoyer le relevé » et « Rappel d'échéance » de la fiche dépôt. */
export function ShopMailButtons({ c, shop, st, pieceCount, statementPdf }: { c: ConsignmentRecord; shop?: Client; st: State; pieceCount: number; statementPdf: () => Promise<Blob> }) {
  const [mode, setMode] = useState<ShopMailMode | null>(null);
  return (
    <>
      <Button variant="outline" onClick={() => setMode('statement')}><FileText /> Envoyer le relevé</Button>
      {(c.status === 'active' || c.status === 'returning') && <Button variant="outline" onClick={() => setMode('reminder')}><BellRing /> Rappel d’échéance</Button>}
      {mode && (
        <ShopMailDialog
          mode={mode}
          c={c}
          shop={shop}
          st={st}
          pieceCount={pieceCount}
          open
          onOpenChange={(v) => !v && setMode(null)}
          {...(mode === 'statement' ? { pdf: statementPdf, pdfName: `releve-${c.number}.pdf` } : {})}
        />
      )}
    </>
  );
}
