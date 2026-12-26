'use client';
/**
 * Stand partagé sur la fiche salon (docs/14_STAND_PARTAGE.md) : partenaires, leurs pièces, répartition des frais,
 * « Faire les comptes » (relevé par partenaire : PDF, e-mail, espèces remises, réglé) et bilan du stand.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, FileDown, FileText, Loader2, Mail, MoreHorizontal, Pencil, Plus, QrCode, Trash2, Undo2, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import { workshopShareBp } from '@orfesync/consignment';
import type { PaymentMethod } from '@orfesync/stock';
import type { Fair, FairPartner } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import {
  FEE_SPLIT_LABEL, ME, addKnownPartners, addPartnerItems, bpToPct, fairsWithPartners, freezeStatement, markStatementSent, parsePartnerItems,
  partnerStock, pctToBp, removePartner, removePartnerItem, savePartner, setCashHanded, setFeeSplit, settleStatement, standReport,
  statementState, unsettleStatement, commissionInvoice, draftCommissionInvoice, ensurePartnerRefs,
} from '@/lib/domain/stand';
import { paidOf, recordPayment, totalsOf } from '@/lib/domain/invoices';
import { PAYMENT_LABEL, POS_METHODS } from '@/lib/domain/pos';
import { workshopName } from '@/lib/domain/workshop';
import { blobToBase64, isEmail, sendOrQueue } from '@/lib/domain/outbox';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';
import { downloadBlob } from '@/lib/download';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter, Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '@/components/ui/overlay';
import { MoneyInput, StatusPill } from '@/components/metal';
import { confirmDialog } from '@/components/ui/confirm';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';

const fail = (e: unknown) => toast.error((e as Error).message);
const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`;

/** Carte « Stand partagé » : vide → invitation à ajouter des partenaires ; sinon partenaires, frais, comptes. */
export function StandCard({ fair }: { fair: Fair }) {
  const sales = useTable('posSales');
  const fairs = useTable('fairs');
  const w = useWorkshop();
  const [edit, setEdit] = useState<FairPartner | 'new' | null>(null);
  const [items, setItems] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<string | null>(null);
  const closed = fair.status === 'closed';
  const partners = fair.partners ?? [];
  const report = useMemo(() => standReport(db(), fair), [fair, sales]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useMemo(() => new Map(partners.map((p) => [p.id, statementState(db(), fair, p.id)])), [fair, sales]); // eslint-disable-line react-hooks/exhaustive-deps
  const previous = useMemo(() => fairsWithPartners(db(), fair.id), [fairs, fair.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shareCheck = workshopShareBp(partners);
  const me = workshopName(w);

  const copyMenu = previous.length > 0 && !closed && (
    <Menu>
      <MenuTrigger asChild><Button size="sm" variant="ghost">Reprendre…</Button></MenuTrigger>
      <MenuContent>
        <MenuLabel>Mêmes partenaires que</MenuLabel>
        {previous.slice(0, 8).map((f) => (
          <MenuItem key={f.id} onSelect={() => void addKnownPartners(db(), fair.id, f.partners ?? []).then(() => toast.success(`Partenaires de « ${f.name} » ajoutées`)).catch(fail)}>
            {f.name} · {fmtDate(f.startDate, 'MMM yyyy')} ({(f.partners ?? []).map((p) => p.name).join(', ')})
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );

  if (!partners.length) {
    return (
      <Card>
        <CardHeader title="Stand partagé" icon={<Users />} description="Vous partagez le stand ? Ajoutez vos partenaires : vous encaissez leurs ventes dans votre caisse, OrfèSync fait les comptes en fin de salon." action={copyMenu} />
        {!closed && <CardBody><Button variant="outline" onClick={() => setEdit('new')}><Plus /> Ajouter une partenaire</Button></CardBody>}
        {edit && <PartnerDialog fair={fair} partner={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Stand partagé"
        icon={<Users />}
        description="Leurs ventes passent par votre caisse, hors de votre stock et de vos recettes."
        action={!closed && <div className="flex gap-1">{copyMenu}<Button size="sm" variant="outline" onClick={() => setEdit('new')}><Plus /> Partenaire</Button></div>}
      />
      <CardBody className="divide-y border-t p-0">
        {partners.map((p) => {
          const st = states.get(p.id)!;
          const left = partnerStock(db(), fair, p.id).reduce((n, x) => n + x.left, 0);
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-[13.5px]">
              <div className="min-w-[min(100%,14rem)] flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {st.current.count ? `${plural(st.current.count, 'vente')} · ${money(st.current.salesCents)}` : 'Aucune vente'}
                  {p.items.length ? ` · ${plural(p.items.length, 'pièce')} en liste, ${left} sur le stand` : ' · ventes libres'}
                </p>
              </div>
              <StatementPill st={st} />
              <span className="w-24 text-right font-mono" title={st.current.netCents < 0 ? 'Elle vous doit' : 'À lui verser'}>{st.current.netCents < 0 ? '−' : ''}{money(Math.abs(st.current.netCents))}</span>
              <Button size="sm" variant="outline" onClick={() => setAccounts(p.id)}>Comptes</Button>
              <Menu>
                <MenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`Actions pour ${p.name}`}><MoreHorizontal /></Button></MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => setItems(p.id)}><Plus /> Ses pièces</MenuItem>
                  {!closed && <MenuItem onSelect={() => setEdit(p)}><Pencil /> Modifier</MenuItem>}
                  {!closed && <MenuItem className="text-danger" onSelect={async () => {
                    if (!(await confirmDialog({ title: `Retirer ${p.name} du stand ?`, description: 'Sa liste de pièces est retirée aussi. Impossible si des ventes sont déjà encaissées.', confirmLabel: 'Retirer', danger: true }))) return;
                    await removePartner(db(), fair.id, p.id).catch(fail);
                  }}><Trash2 /> Retirer du stand</MenuItem>}
                </MenuContent>
              </Menu>
            </div>
          );
        })}
      </CardBody>
      <CardBody className="space-y-2 border-t pt-4 text-[13.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1">Frais partagés</span>
          <NativeSelect aria-label="Répartition des frais" value={fair.feeSplit ?? 'equal'} disabled={closed} onChange={(e) => void setFeeSplit(db(), fair.id, e.target.value as NonNullable<Fair['feeSplit']>).catch(fail)} className="w-auto min-w-44">
            {Object.entries(FEE_SPLIT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </div>
        {fair.feeSplit === 'fixed' && ('error' in shareCheck
          ? <p className="text-[12.5px] text-danger">{shareCheck.error} Corrigez les parts (Modifier) : en attendant, les frais sont partagés à parts égales.</p>
          : <p className="text-[12.5px] text-muted-foreground">Votre part : {bpToPct(shareCheck.bp) || '0'} % (le reste des parts fixées).</p>)}
        <p className="flex justify-between"><span>Votre part des frais</span><span className="font-mono">{money(report.fees.workshopCostCents)}</span></p>
        <StandSummaryLines fair={fair} report={report} me={me} />
      </CardBody>
      {edit && <PartnerDialog fair={fair} partner={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {items && <ItemsDialog fair={fair} partnerId={items} onClose={() => setItems(null)} />}
      {accounts && <AccountsDialog fair={fair} partnerId={accounts} onClose={() => setAccounts(null)} />}
    </Card>
  );
}

function StatementPill({ st }: { st: ReturnType<typeof statementState> }) {
  if (st.settled) return <StatusPill tone="success">Réglé</StatusPill>;
  if (st.changed) return <StatusPill tone="warning">Rectificatif à envoyer</StatusPill>;
  if (st.last?.sentAt) return <StatusPill tone="primary">Relevé envoyé</StatusPill>;
  return null;
}

function StandSummaryLines({ fair, report, me }: { fair: Fair; report: ReturnType<typeof standReport>; me: string }) {
  if (!report.summary.count) return null;
  const rows = [[ME, me] as const, ...(fair.partners ?? []).map((p) => [p.id, p.name] as const)];
  return (
    <div className="border-t pt-2">
      <p className="mb-1 font-medium">Bilan du stand · {money(report.summary.totalCents)} ({plural(report.summary.count, 'pièce')}, panier moyen {money(report.summary.averageCents)})</p>
      {rows.map(([id, name]) => {
        const c = report.summary.byCreator[id];
        return <p key={id} className="flex justify-between gap-3 text-muted-foreground"><span className="truncate">{name} ({c?.count ?? 0})</span><span className="font-mono">{money(c?.revenueCents ?? 0)}</span></p>;
      })}
    </div>
  );
}

// ------------------------------------------------------------------ partenaire

function PartnerDialog({ fair, partner, onClose }: { fair: Fair; partner?: FairPartner; onClose: () => void }) {
  const [name, setName] = useState(partner?.name ?? '');
  const [email, setEmail] = useState(partner?.email ?? '');
  const [siret, setSiret] = useState(partner?.siret ?? '');
  const [commission, setCommission] = useState(bpToPct(partner?.commissionBp));
  const [cardFee, setCardFee] = useState(bpToPct(partner?.cardFeeBp));
  const [share, setShare] = useState(bpToPct(partner?.shareBp));
  const bad = (s: string) => !!s.trim() && pctToBp(s) === undefined;
  const save = async () => {
    if (email.trim() && !isEmail(email)) return void toast.error('Adresse e-mail invalide.');
    if ([commission, cardFee, share].some(bad)) return void toast.error('Pourcentage invalide (entre 0 et 100).');
    try {
      await savePartner(db(), fair.id, { ...(partner ? { id: partner.id } : {}), name, email, siret, commissionBp: pctToBp(commission), cardFeeBp: pctToBp(cardFee), shareBp: pctToBp(share) });
      onClose();
    } catch (e) { fail(e); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={partner ? `Modifier ${partner.name}` : 'Ajouter une partenaire'} description="Pas besoin de compte OrfèSync : vous encaissez ses ventes, elle reçoit son relevé en fin de salon.">
        <form className="grid gap-3 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label="Nom (atelier ou créatrice)"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Atelier Léa Morel" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="E-mail" hint="Pour lui envoyer son relevé."><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="lea@exemple.fr" /></Field>
            <Field label="SIRET" hint="Imprimé sur les tickets, si renseigné."><Input inputMode="numeric" value={siret} onChange={(e) => setSiret(e.target.value)} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Commission (%)" hint="Si vous en prenez une."><Input inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} placeholder="0" /></Field>
            <Field label="Frais de carte (%)" hint="Ceux de votre terminal, sur ses ventes par carte."><Input inputMode="decimal" value={cardFee} onChange={(e) => setCardFee(e.target.value)} placeholder="0" /></Field>
            <Field label="Part des frais (%)" hint="Seulement si « Parts fixées »."><Input inputMode="decimal" value={share} onChange={(e) => setShare(e.target.value)} placeholder={fair.feeSplit === 'fixed' ? '25' : '—'} disabled={fair.feeSplit !== 'fixed'} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!name.trim()}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ pièces de la partenaire

function ItemsDialog({ fair, partnerId, onClose }: { fair: Fair; partnerId: string; onClose: () => void }) {
  const sales = useTable('posSales');
  const partner = fair.partners?.find((p) => p.id === partnerId);
  const stock = useMemo(() => partnerStock(db(), fair, partnerId), [fair, partnerId, sales]); // eslint-disable-line react-hooks/exhaustive-deps
  const [label, setLabel] = useState('');
  const [price, setPrice] = useState<number | undefined>();
  const [qty, setQty] = useState('1');
  const [paste, setPaste] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  if (!partner) return null;
  const closed = fair.status === 'closed';
  const addText = async (text: string) => {
    const { items, skipped } = parsePartnerItems(text);
    if (!items.length) { toast.error('Aucune ligne lisible : « libellé ; prix ; quantité ; référence ».'); return false; }
    await addPartnerItems(db(), fair.id, partnerId, items);
    toast.success(`${plural(items.length, 'pièce')} ajoutée${items.length > 1 ? 's' : ''}${skipped.length ? ` · ${skipped.length} ligne(s) ignorée(s)` : ''}`);
    return true;
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try { await addText(await f.text()); } catch (e) { fail(e); } finally { if (file.current) file.current.value = ''; }
  };
  const labels = async () => {
    try {
      const n = await ensurePartnerRefs(db(), fair.id, partnerId);
      if (n) toast.success(`${plural(n, 'référence')} attribuée${n > 1 ? 's' : ''}`);
      router.push(`/salons/etiquettes?id=${fair.id}&partenaire=${partnerId}`);
    } catch (e) { fail(e); }
  };
  const addOne = async () => {
    if (!label.trim() || price === undefined) return;
    await addPartnerItems(db(), fair.id, partnerId, [{ label: label.trim(), priceCents: price, qty: Math.max(1, Number(qty) || 1) }]).catch(fail);
    setLabel(''); setPrice(undefined); setQty('1');
  };
  const addPaste = async () => {
    try { if (await addText(paste)) setPaste(''); } catch (e) { fail(e); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide title={`Pièces de ${partner.name}`} description="Facultatif : sans liste, encaissez ses ventes en « Vente libre ». Ces pièces n’entrent pas dans votre stock.">
        <div className="grid gap-4 p-4 sm:p-6">
          <div className="max-h-[40vh] divide-y overflow-y-auto border">
            {stock.length === 0 && <p className="p-4 text-center text-[13.5px] text-muted-foreground">Aucune pièce en liste.</p>}
            {stock.map(({ item, sold, left }) => (
              <div key={item.id} className="flex items-center gap-3 px-3 py-2 text-[13.5px]">
                <span className="min-w-0 flex-1 truncate">{item.label}{item.ref && <span className="ml-2 font-mono text-[12px] text-muted-foreground">{item.ref}</span>}</span>
                <span className="text-[12.5px] text-muted-foreground">{sold ? `${sold} vendue${sold > 1 ? 's' : ''} · ` : ''}{left} sur {item.qty}</span>
                <span className="w-20 text-right font-mono">{money(item.priceCents)}</span>
                {!closed && <Button size="icon-sm" variant="ghost" aria-label="Retirer" onClick={() => void removePartnerItem(db(), fair.id, partnerId, item.id).catch(fail)}><Trash2 /></Button>}
              </div>
            ))}
          </div>
          {!closed && (
            <>
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void addOne(); }}>
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Boucles « Écume »" className="min-w-40 flex-1" />
                <MoneyInput valueCents={price} onChangeCents={setPrice} className="w-28" />
                <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className="w-16 text-right" aria-label="Quantité" />
                <Button type="submit" variant="outline" disabled={!label.trim() || price === undefined}><Plus /> Ajouter</Button>
              </form>
              <Field label="Ou collez sa liste" hint="Une pièce par ligne : libellé ; prix ; quantité ; référence (copiée d’un tableur : colonnes dans cet ordre).">
                <Textarea rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Bague Onde ; 85 ; 2\nCollier Sel ; 120,00 ; 1 ; LM-12'} />
              </Field>
              <div className="flex flex-wrap gap-2">
                {paste.trim() && <Button variant="outline" onClick={addPaste}>Ajouter ces pièces</Button>}
                <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => void importFile(e.target.files?.[0])} />
                <Button variant="ghost" onClick={() => file.current?.click()}><Upload /> Importer un fichier CSV</Button>
              </div>
            </>
          )}
          <DialogFooter>
            {stock.length > 0 && <Button variant="outline" onClick={labels}><QrCode /> Étiquettes QR</Button>}
            <Button onClick={onClose}>Fermer</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ facture de la commission

function CommissionInvoice({ fair, partner, commissionCents, settledAt }: { fair: Fair; partner: FairPartner; commissionCents: number; settledAt?: string }) {
  const invoices = useTable('invoices');
  const w = useWorkshop();
  const router = useRouter();
  const inv = useMemo(() => commissionInvoice(db(), partner), [partner, invoices]); // eslint-disable-line react-hooks/exhaustive-deps
  const prepare = async () => {
    try {
      const rec = await draftCommissionInvoice(db(), fair.id, partner.id, w);
      router.push(`/factures/fiche?id=${rec.id}`);
    } catch (e) { fail(e); }
  };
  if (!inv) {
    return (
      <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-[13px]">
        <span className="flex-1 text-muted-foreground">Commission de {money(commissionCents)} retenue : à lui facturer.</span>
        <Button variant="outline" onClick={prepare}><FileText /> Préparer la facture</Button>
      </div>
    );
  }
  const due = inv.status === 'draft' ? 0 : totalsOf(inv, w).ttcCents - paidOf(inv);
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-[13px]">
      <span className="flex-1">
        Commission :{' '}
        <Link className="font-mono underline" href={`/factures/fiche?id=${inv.id}`}>{inv.number ?? 'brouillon'}</Link>
        {inv.status === 'draft' ? ' · à émettre' : due > 0 ? ` · ${money(due)} à encaisser` : ' · payée'}
      </span>
      {inv.status === 'draft' && <Button variant="ghost" onClick={prepare}>Mettre à jour le montant</Button>}
      {inv.status !== 'draft' && due > 0 && (
        <Button variant="outline" onClick={() => void recordPayment(db(), inv.id, { at: settledAt ?? localToday(), amountCents: due, method: 'other' }).then(() => toast.success('Commission marquée payée (retenue sur le reversement)')).catch(fail)}>
          <Check /> Payée par retenue
        </Button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ comptes de fin de salon

function AccountsDialog({ fair, partnerId, onClose }: { fair: Fair; partnerId: string; onClose: () => void }) {
  const sales = useTable('posSales');
  const w = useWorkshop();
  const me = workshopName(w);
  const partner = fair.partners?.find((p) => p.id === partnerId);
  const st = useMemo(() => statementState(db(), fair, partnerId), [fair, partnerId, sales]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cash, setCash] = useState<number | undefined>(partner?.cashHandedCents);
  const [busy, setBusy] = useState(false);
  const [mail, setMail] = useState(false);
  const [settleDate, setSettleDate] = useState(localToday());
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('transfer');
  useEffect(() => setCash(partner?.cashHandedCents), [partner?.cashHandedCents]);
  if (!partner) return null;
  const s = st.current;
  const owes = s.netCents < 0;

  const pdfBlob = async () => {
    const rec = await freezeStatement(db(), fair.id, partnerId);
    const f = db().get('fairs', fair.id)!;
    const { renderStandPdf } = await import('./stand-pdf');
    const report = standReport(db(), f);
    const unsold = partnerStock(db(), f, partnerId).filter((x) => x.left > 0).map(({ item, left }) => ({ item, left }));
    const blob = await renderStandPdf({
      fair: f, partner, statement: rec.statement, version: rec.version, workshopName: me, unsold,
      sales: report.sales.filter((x) => x.creator === partnerId).map((x) => ({ ticket: x.ticket, at: x.at, label: x.label, netCents: x.netCents, method: x.method })),
    });
    return { blob, rec, name: `releve-${(f.number ?? f.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${partner.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}${rec.version > 1 ? `-v${rec.version}` : ''}.pdf` };
  };
  const download = async () => {
    setBusy(true);
    try { const { blob, name } = await pdfBlob(); downloadBlob(name, blob); } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Comptes avec ${partner.name}`} description={`${fair.name} · ${s.count ? plural(s.count, 'pièce vendue') : 'aucune vente'}`}>
        <div className="grid gap-4 p-4 sm:p-6 text-[14px]">
          <div className="space-y-1">
            <Line k="Ventes" v={money(s.salesCents)} strong />
            {(Object.entries(s.byMethod) as [PaymentMethod, number][]).map(([m, v]) => <Line key={m} k={`dont ${PAYMENT_LABEL[m].toLowerCase()}`} v={money(v)} muted />)}
            {s.commissionCents > 0 && <Line k={`Votre commission (${bpToPct(partner.commissionBp)} %)`} v={`− ${money(s.commissionCents)}`} />}
            {s.cardFeeCents > 0 && <Line k={`Frais de carte (${bpToPct(partner.cardFeeBp)} %)`} v={`− ${money(s.cardFeeCents)}`} />}
            <Line k="Sa part des frais du stand" v={`− ${money(s.feeShareCents)}`} />
            {s.advancedCents > 0 && <Line k="Frais qu’elle a avancés" v={`+ ${money(s.advancedCents)}`} />}
            {s.cashHandedCents > 0 && <Line k="Espèces déjà remises" v={`− ${money(s.cashHandedCents)}`} />}
            <p className="flex justify-between border-t pt-2 text-[16px] font-semibold"><span>{owes ? 'Elle vous doit' : 'Reste à lui verser'}</span><span className="font-mono">{money(Math.abs(s.netCents))}</span></p>
          </div>
          {!st.settled && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Espèces remises sur place" hint="Chacune reprend souvent ses espèces le soir même." className="flex-1">
                <MoneyInput valueCents={cash} onChangeCents={setCash} />
              </Field>
              <Button variant="outline" disabled={cash === partner.cashHandedCents} onClick={() => void setCashHanded(db(), fair.id, partnerId, cash).catch(fail)}>Enregistrer</Button>
              {(s.byMethod.cash ?? 0) > 0 && cash !== s.byMethod.cash && <Button variant="ghost" onClick={() => setCash(s.byMethod.cash)}>Toutes ses espèces ({money(s.byMethod.cash)})</Button>}
            </div>
          )}
          <div className="space-y-1 text-[13px] text-muted-foreground">
            {st.last?.sentAt && <p>Relevé{st.last.version > 1 ? ` (version ${st.last.version})` : ''} envoyé le {fmtDate(st.last.sentAt, 'd MMMM')} à {st.last.sentTo}.</p>}
            {st.changed && <p className="text-warning">Les chiffres ont changé depuis le relevé figé (ticket annulé, frais modifié…) : envoyez un rectificatif.</p>}
            {st.settled && st.last?.settledAt && <p className="text-success">Réglé le {fmtDate(st.last.settledAt, 'd MMMM yyyy')}{st.last.settledMethod ? ` (${PAYMENT_LABEL[st.last.settledMethod].toLowerCase()})` : ''}.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={download} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <FileDown />} PDF</Button>
            <Button variant="outline" onClick={() => setMail(true)}><Mail /> {st.changed ? 'Envoyer le rectificatif' : 'Envoyer le relevé'}</Button>
          </div>
          <div className="border-t pt-3">
            {st.settled ? (
              <Button variant="ghost" onClick={() => void unsettleStatement(db(), fair.id, partnerId).catch(fail)}><Undo2 /> Pas encore réglé</Button>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Field label={owes ? 'Remboursement reçu le' : 'Versé le'}><DateInput value={settleDate} onValueChange={(v) => v && setSettleDate(v)} clearable={false} /></Field>
                <Field label="Par">
                  <NativeSelect value={settleMethod} onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}>
                    {[...POS_METHODS, 'cheque' as const].map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
                  </NativeSelect>
                </Field>
                <Button onClick={() => void settleStatement(db(), fair.id, partnerId, { date: settleDate, method: settleMethod }).then(() => toast.success('Relevé réglé')).catch(fail)}><Check /> Marquer comme réglé</Button>
              </div>
            )}
          </div>
          {s.commissionCents > 0 && <CommissionInvoice fair={fair} partner={partner} commissionCents={s.commissionCents} settledAt={st.last?.settledAt} />}
          <p className="text-[12px] text-muted-foreground">Ses ventes ne sont pas vos recettes : elles restent hors de votre livre des recettes et de votre déclaration. Votre commission, elle, est une prestation à lui facturer pour entrer dans vos recettes. À faire valider par votre experte-comptable.</p>
        </div>
        {mail && <StatementMailDialog fair={fair} partner={partner} me={me} replyTo={w.email} pdf={pdfBlob} onClose={() => setMail(false)} />}
      </DialogContent>
    </Dialog>
  );
}

const Line = ({ k, v, strong, muted }: { k: string; v: string; strong?: boolean; muted?: boolean }) => (
  <p className={cn('flex justify-between gap-3', strong && 'font-medium', muted && 'pl-3 text-[13px] text-muted-foreground')}><span>{k}</span><span className="font-mono">{v}</span></p>
);

function StatementMailDialog({ fair, partner, me, replyTo, pdf, onClose }: {
  fair: Fair; partner: FairPartner; me: string; replyTo?: string;
  pdf: () => Promise<{ blob: Blob; rec: { version: number; statement: { netCents: number; salesCents: number; count: number } }; name: string }>;
  onClose: () => void;
}) {
  const st = statementState(db(), fair, partner.id);
  const s = st.current;
  const owes = s.netCents < 0;
  const rect = st.changed;
  const [to, setTo] = useState(partner.email ?? '');
  const [subject, setSubject] = useState(`${rect ? 'Relevé rectifié' : 'Relevé'} du stand — ${fair.name} — ${me}`);
  const [message, setMessage] = useState([
    `Bonjour ${partner.name},`,
    `${rect ? 'Voici le relevé rectifié' : 'Voici le relevé'} de nos ventes pour ${fair.name}, en pièce jointe : ${s.count ? `${plural(s.count, 'pièce vendue')} pour ${money(s.salesCents)}` : 'aucune vente'}.`,
    owes ? `Après ta part des frais, il te reste ${money(-s.netCents)} à me régler.` : `Après ta part des frais, je te verse ${money(s.netCents)}.`,
    `Merci pour ce salon !\n${me}`,
  ].join('\n\n'));
  const [busy, setBusy] = useState(false);
  const demo = isDemo();
  const send = async () => {
    if (!isEmail(to)) return void toast.error('Adresse e-mail invalide.');
    setBusy(true);
    try {
      const { blob, rec, name } = await pdf();
      const r = await sendOrQueue(db(), {
        template: 'stand_statement',
        to: to.trim(),
        subject: subject.trim(),
        title: `${rect ? 'Relevé rectifié' : 'Relevé'} du stand · ${fair.name}`,
        paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
        rows: [
          { k: 'Salon', v: fair.name },
          { k: 'Pièces vendues', v: String(rec.statement.count) },
          { k: 'Ventes', v: money(rec.statement.salesCents) },
          { k: rec.statement.netCents < 0 ? `Dû à ${me}` : 'À vous verser', v: money(Math.abs(rec.statement.netCents)), total: true },
        ],
        audience: 'pro',
        ...(replyTo && isEmail(replyTo) ? { replyTo } : {}),
        attachment: { filename: name, contentBase64: await blobToBase64(blob) },
      });
      await markStatementSent(db(), fair.id, partner.id, rec.version, to.trim());
      toast.success(r === 'sent' ? 'Relevé envoyé' : 'Hors connexion : le relevé partira au retour du réseau');
      onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={rect ? 'Envoyer le rectificatif' : 'Envoyer le relevé'} description="Le relevé est figé à l’envoi ; si un ticket change ensuite, un rectificatif sera proposé.">
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {demo && <p role="status" className="border border-warning/30 bg-warning-soft px-3 py-2 text-[13px]">{DEMO_BLOCKED}</p>}
          <Field label="Destinataire"><Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="lea@exemple.fr" /></Field>
          <Field label="Objet"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Message"><Textarea rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={busy || demo}>{busy ? <Loader2 className="animate-spin" /> : <Mail />}Envoyer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Choix de répartition d'un frais (stand partagé) : partagé, à ma charge seule, avancé par une partenaire. */
export function FeeSplitSelect({ fair, index }: { fair: Fair; index: number }) {
  const fee = fair.fees[index]!;
  const value = fee.mine ? 'mine' : fee.paidBy ? `paid:${fee.paidBy}` : 'shared';
  return (
    <NativeSelect aria-label={`Répartition de « ${fee.label} »`} value={value} disabled={fair.status === 'closed'} className="h-8 w-auto max-w-40 text-[12.5px] pointer-coarse:h-11" onChange={async (e) => {
      const v = e.target.value;
      const next = { label: fee.label, amountCents: fee.amountCents, ...(v === 'mine' ? { mine: true } : v.startsWith('paid:') ? { paidBy: v.slice(5) } : {}) };
      await db().update('fairs', fair.id, { fees: fair.fees.map((x, i) => (i === index ? next : x)) }).catch(fail);
    }}>
      <option value="shared">Partagé</option>
      <option value="mine">À ma charge</option>
      {(fair.partners ?? []).map((p) => <option key={p.id} value={`paid:${p.id}`}>Avancé par {p.name}</option>)}
    </NativeSelect>
  );
}
