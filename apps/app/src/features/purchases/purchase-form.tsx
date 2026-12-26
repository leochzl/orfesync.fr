'use client';
import { useMemo, useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { buyBackPriceCents, finenessLabel, formatGrams, isPrecious, METAL_LABEL, type Fineness, type Metal, type Mg } from '@orfesync/metals';
import { checkIndividualPurchase, paramsAt } from '@orfesync/registry';
import type { PaymentMethod } from '@orfesync/stock';
import type { Counterparty } from '@orfesync/db-local';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { PURCHASE_KIND_LABEL, purchaseErrors, savePurchase, type CounterpartyInput, type PurchaseInput, type PurchaseKind } from '@/lib/domain/purchases';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input, NativeSelect, Select, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { FinenessSelect, MetalSelect, MoneyInput, WeightInput } from '@/components/metal';
import { PhotoPicker } from '@/components/photo-picker';
import { FilterChips } from '@/components/ui/filter-chips';
import { SignaturePad } from '@/components/signature-pad';
import { MaterialDialog } from '@/features/materials/material-dialog';
import { formatQty } from '@/features/materials/labels';
import { cn, money, today } from '@/lib/utils';

type Line = { key: number; designation: string; materialId?: string; metal?: Metal; fineness?: Fineness; weightMg?: Mg; qty?: number; priceCents?: number; priceTouched: boolean; hallmarks: string };

export const PAYMENT_OPTIONS: [PaymentMethod, string][] = [['transfer', 'Virement'], ['cheque', 'Chèque'], ['cash', 'Espèces'], ['card', 'Carte'], ['other', 'Autre']];
const ID_TYPES: [NonNullable<Counterparty['idDocument']>['type'], string][] = [['cni', 'Carte d’identité'], ['passport', 'Passeport'], ['titre_sejour', 'Titre de séjour'], ['permis', 'Permis de conduire'], ['other', 'Autre']];
const CP_KIND: Record<PurchaseKind, Counterparty['kind']> = { supplier: 'supplier', individual: 'individual', client_material: 'client' };

let seq = 1;
const newLine = (kind: PurchaseKind): Line => ({ key: seq++, designation: kind === 'supplier' ? '' : '', metal: kind === 'supplier' ? undefined : 'au', fineness: kind === 'supplier' ? undefined : 750, priceTouched: false, hallmarks: '' });
const emptyCp = (): CounterpartyInput => ({ kind: 'individual', name: '', address: {} });

/**
 * Saisie d'un achat (docs/4_UI_UX.md §5.3). Une seule page, de haut en bas, pensée pour le téléphone :
 * vendeur → lignes pesées → prix → paiement → signature → aperçu → validation (mouvements + livre de police + reçu).
 */
export function PurchaseForm({ kind }: { kind: PurchaseKind }) {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = kind === 'client_material' ? params.get('commande') ?? undefined : undefined;
  const presetClient = kind === 'client_material' ? params.get('client') : null;
  const w = useWorkshop();
  const counterparties = useTable('counterparties');
  const clients = useTable('clients');
  const materials = useTable('materials');
  const { byMetal } = useMetalPrices();

  const [cpId, setCpId] = useState('');
  const [cp, setCp] = useState<CounterpartyInput>(emptyCp);
  // Arrivée depuis une fiche matière (« À racheter ») : `?matiere=` préremplit la ligne fournisseur.
  const presetMaterial = kind === 'supplier' ? params.get('matiere') : null;
  const [lines, setLines] = useState<Line[]>(() => [{ ...newLine(kind), ...(presetMaterial ? { materialId: presetMaterial } : {}) }]);
  const [ratePct, setRatePct] = useState<number>(w.buyBackRatePct);
  const [method, setMethod] = useState<PaymentMethod | undefined>(kind === 'individual' ? undefined : 'transfer');
  const [payRef, setPayRef] = useState('');
  const [signature, setSignature] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [supplierRef, setSupplierRef] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(today());
  const [preview, setPreview] = useState(false);
  const [newMaterialFor, setNewMaterialFor] = useState<number | null>(null);
  const [editCp, setEditCp] = useState(false);
  const [showContact, setShowContact] = useState(false);

  const isIndividual = kind === 'individual';
  const isSupplier = kind === 'supplier';
  const isClient = kind === 'client_material';

  const cpOptions = useMemo(() => {
    const own = counterparties.filter((c) => c.kind === CP_KIND[kind]).map((c) => ({ value: c.id, label: [c.firstName, c.name].filter(Boolean).join(' '), hint: [c.address?.city, c.idDocument?.number && `pièce n° ${c.idDocument.number}`].filter(Boolean).join(' · ') }));
    const linked = new Set(counterparties.map((c) => c.clientId).filter(Boolean));
    const fromClients = isClient ? clients.filter((c) => !linked.has(c.id)).map((c) => ({ value: `client:${c.id}`, label: [c.firstName, c.name].filter(Boolean).join(' '), hint: 'Fiche cliente', group: 'Clientes' })) : [];
    return [{ value: '', label: isSupplier ? '+ Nouveau fournisseur' : isClient ? '+ Nouvelle cliente' : '+ Nouveau vendeur' }, ...own, ...fromClients];
  }, [counterparties, clients, kind, isClient, isSupplier]);

  const pickCp = (v: string) => {
    if (v.startsWith('client:')) {
      const c = clients.find((x) => x.id === v.slice(7));
      setCpId('');
      if (c) setCp({ kind: 'client', name: c.name, firstName: c.firstName, address: c.address ?? {}, email: c.email, phone: c.phone, clientId: c.id });
      return;
    }
    setCpId(v);
    const c = counterparties.find((x) => x.id === v);
    if (!c) return setCp(emptyCp());
    const { id: _i, createdAt: _c, updatedAt: _u, hlc: _h, deviceId: _d, deletedAt: _x, ...rest } = c;
    setCp({ ...rest, address: rest.address ?? {} });
  };
  // Arrivée depuis une fiche fournisseur ou vendeur : `?contrepartie=` la choisit d'office.
  const presetCp = kind !== 'client_material' ? params.get('contrepartie') : null;
  const presetCpDone = useRef(false);
  useEffect(() => {
    if (presetCpDone.current || !presetCp) return;
    const c = counterparties.find((x) => x.id === presetCp);
    if (!c || c.kind !== CP_KIND[kind]) return;
    presetCpDone.current = true;
    pickCp(c.id);
  }, [presetCp, counterparties]); // eslint-disable-line react-hooks/exhaustive-deps
  // Arrivée depuis une commande : la cliente est déjà choisie.
  const presetDone = useRef(false);
  useEffect(() => {
    if (presetDone.current || !presetClient || !clients.length) return;
    presetDone.current = true;
    const existing = counterparties.find((c) => c.clientId === presetClient);
    pickCp(existing ? existing.id : `client:${presetClient}`);
  }, [presetClient, clients, counterparties]); // eslint-disable-line react-hooks/exhaustive-deps

  const suggestion = (l: Line): number | undefined => {
    if (!isIndividual || !isPrecious(l.metal) || !l.fineness || !l.weightMg) return undefined;
    const p = byMetal[l.metal];
    return p ? buyBackPriceCents({ metal: l.metal, fineness: l.fineness, weightMg: l.weightMg }, p.pricePerGramCents, ratePct) : undefined;
  };
  const priceOf = (l: Line) => (isClient ? 0 : l.priceTouched ? (l.priceCents ?? 0) : (suggestion(l) ?? l.priceCents ?? 0));
  const total = lines.reduce((s, l) => s + priceOf(l), 0);
  const totalWeight = lines.reduce((s, l) => s + (l.weightMg ?? 0), 0);
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const at = isSupplier && date !== today() ? `${date}T12:00:00.000Z` : undefined;
  const input: PurchaseInput = {
    kind,
    orderId,
    counterpartyId: cpId || undefined,
    counterparty: { ...cp, kind: CP_KIND[kind] },
    lines: lines.map((l) => {
      const mat = isSupplier ? materials.find((m) => m.id === l.materialId) : undefined;
      return { designation: l.designation || mat?.name || '', materialId: l.materialId, metal: l.metal, fineness: l.fineness, weightMg: l.weightMg, qty: l.qty, priceCents: priceOf(l), hallmarks: l.hallmarks };
    }),
    payment: method && !isClient ? { method, ...(payRef.trim() ? { ref: payRef.trim() } : {}) } : undefined,
    signatureDataUrl: signature,
    photoBlobIds: photos,
    supplierRef,
    note,
    at,
  };
  const warnings = isIndividual && method ? checkIndividualPurchase({ amountCents: total, method }, paramsAt(today())) : [];

  const tryPreview = () => {
    const errors = purchaseErrors(input);
    if (errors.length) return toast.error(errors[0], { description: errors.length > 1 ? `et ${errors.length - 1} autre(s) point(s) à compléter` : undefined });
    setPreview(true);
  };
  const submit = async () => {
    try {
      const id = await savePurchase(input);
      toast.success(isClient ? 'Réception enregistrée.' : 'Achat enregistré.', { description: w.preciousMetals && lines.some((l) => isPrecious(l.metal ?? materials.find((m) => m.id === l.materialId)?.metal)) ? 'Écrit au journal et au livre de police.' : 'Écrit au journal.' });
      router.push(`/achats/fiche?id=${id}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  // Vendeur connu mais fiche incomplète (photo de pièce, adresse) : on ouvre le formulaire, le livre de police l'exige.
  const cpIncomplete = isIndividual && (!cp.idPhotoBlobId || !cp.idDocument?.number?.trim() || !cp.address?.line1?.trim() || !cp.address?.city?.trim());
  const hasContact = !!(cp.address?.line1 || cp.address?.city || cp.email || cp.phone);

  const metalMaterials = materials.filter((m) => !m.archived);

  return (
    <div className={cn('space-y-4 pb-28', isSupplier ? 'max-w-4xl' : 'max-w-xl')}>
      {/* ----- Contrepartie */}
      <Card>
        <CardHeader title={isSupplier ? 'Fournisseur' : isClient ? 'Cliente' : 'Vendeur'} description={isIndividual ? 'Identité complète : elle figure au livre de police.' : undefined} />
        <CardBody className="space-y-3">
          <Select value={cpId} onValueChange={(v) => { pickCp(v); setEditCp(false); }} options={cpOptions} placeholder="Rechercher…" searchable />
          {/* Contrepartie connue : une ligne de résumé, pas tout le formulaire (téléphone : on va droit aux lignes). */}
          {cpId && !editCp && !cpIncomplete ? (
            <div className="flex items-start gap-3 border bg-muted/40 px-3 py-2.5 text-[13.5px]">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{[cp.firstName, cp.name].filter(Boolean).join(' ')}</p>
                <p className="text-[12.5px] text-muted-foreground">{[cp.address?.line1, [cp.address?.postalCode, cp.address?.city].filter(Boolean).join(' '), isIndividual && cp.idDocument?.number && `pièce n° ${cp.idDocument.number}`].filter(Boolean).join(' · ') || 'Coordonnées non renseignées'}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setEditCp(true)}>Modifier</Button>
            </div>
          ) : (
            <>
              {isIndividual && (
                <Field label="Photo de la pièce d’identité" hint="Commencez par elle : vous recopiez ensuite nom, adresse et numéro. Gardée sur vos appareils et dans vos sauvegardes, jamais publiée.">
                  <PhotoPicker ids={cp.idPhotoBlobId ? [cp.idPhotoBlobId] : []} onChange={(ids) => setCp({ ...cp, idPhotoBlobId: ids[0] })} max={1} label="Pièce d’identité" />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                {!isSupplier && <Field label="Prénom"><Input value={cp.firstName ?? ''} onChange={(e) => setCp({ ...cp, firstName: e.target.value })} autoComplete="off" /></Field>}
                <Field label={isSupplier ? 'Raison sociale' : 'Nom'} className={isSupplier ? 'col-span-2' : ''}><Input value={cp.name} onChange={(e) => setCp({ ...cp, name: e.target.value })} autoComplete="off" /></Field>
              </div>
              {/* Fournisseur, cliente : coordonnées facultatives, repliées au téléphone tant qu'elles sont vides. */}
              {!isIndividual && !showContact && !hasContact ? (
                <button type="button" className="flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground" onClick={() => setShowContact(true)}>
                  <ChevronDown className="size-4" /> Adresse, e-mail, téléphone (facultatif)
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Adresse" className="col-span-2"><Input value={cp.address?.line1 ?? ''} onChange={(e) => setCp({ ...cp, address: { ...cp.address, line1: e.target.value } })} autoComplete="off" /></Field>
                  <Field label="Code postal"><Input inputMode="numeric" value={cp.address?.postalCode ?? ''} onChange={(e) => setCp({ ...cp, address: { ...cp.address, postalCode: e.target.value } })} /></Field>
                  <Field label="Ville"><Input value={cp.address?.city ?? ''} onChange={(e) => setCp({ ...cp, address: { ...cp.address, city: e.target.value } })} /></Field>
                  {!isIndividual && <Field label="E-mail" className="col-span-2 sm:col-span-1"><Input type="email" value={cp.email ?? ''} onChange={(e) => setCp({ ...cp, email: e.target.value || undefined })} /></Field>}
                  {!isIndividual && <Field label="Téléphone" className="col-span-2 sm:col-span-1"><Input type="tel" value={cp.phone ?? ''} onChange={(e) => setCp({ ...cp, phone: e.target.value || undefined })} /></Field>}
                </div>
              )}
              {isIndividual && (
                <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                  <Field label="Pièce d’identité">
                    <NativeSelect value={cp.idDocument?.type ?? 'cni'} onChange={(e) => setCp({ ...cp, idDocument: { number: '', ...cp.idDocument, type: e.target.value as NonNullable<Counterparty['idDocument']>['type'] } })}>
                      {ID_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label="Numéro"><Input className="font-mono" value={cp.idDocument?.number ?? ''} onChange={(e) => setCp({ ...cp, idDocument: { type: 'cni', ...cp.idDocument, number: e.target.value } })} autoComplete="off" autoCapitalize="characters" /></Field>
                  <Field label="Délivrée par"><Input value={cp.idDocument?.issuedBy ?? ''} onChange={(e) => setCp({ ...cp, idDocument: { type: 'cni', number: '', ...cp.idDocument, issuedBy: e.target.value || undefined } })} placeholder="Préfecture…" /></Field>
                  <Field label="Le"><DateInput value={cp.idDocument?.issuedAt ?? ''} onValueChange={(v: string) => setCp({ ...cp, idDocument: { type: 'cni', number: '', ...cp.idDocument, issuedAt: v || undefined } })} /></Field>
                </div>
              )}
            </>
          )}
          {isSupplier && (
            <div className="space-y-3 border-t pt-3">
              <Field label="Photo de la facture ou du ticket" hint="Gardée avec l’achat : la compta la retrouve sans chercher le papier.">
                <PhotoPicker ids={photos} onChange={setPhotos} max={4} label="Facture" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="N° de facture"><Input className="font-mono" value={supplierRef} onChange={(e) => setSupplierRef(e.target.value)} /></Field>
                <Field label="Date de l’achat"><DateInput value={date} onValueChange={(v: string) => setDate(v || today())} max={today()} clearable={false} /></Field>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* ----- Lignes */}
      <Card>
        <CardHeader title={isSupplier ? 'Matières achetées' : isClient ? 'Matière reçue' : 'Objets achetés'} description={isSupplier ? undefined : 'Une ligne par métal et par titre. Pesez chaque lot.'} />
        <CardBody className="space-y-3">
          {lines.map((l, i) => {
            const mat = isSupplier ? materials.find((m) => m.id === l.materialId) : undefined;
            const sug = suggestion(l);
            return (
              <div key={l.key} className="space-y-3 border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-muted-foreground">Ligne {i + 1}</span>
                  {lines.length > 1 && <Button size="icon-sm" variant="ghost" aria-label="Retirer la ligne" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Trash2 /></Button>}
                </div>
                {isSupplier ? (
                  <div className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem]">
                    <Field label="Matière">
                      <Select value={l.materialId ?? ''} searchable placeholder="Choisir une matière"
                        options={[{ value: '__new', label: '+ Nouvelle matière' }, ...metalMaterials.map((m) => ({ value: m.id, label: m.name, group: m.kind === 'metal' ? 'Métaux' : 'Fournitures et emballages' }))]}
                        onValueChange={(v) => (v === '__new' ? setNewMaterialFor(l.key) : setLine(l.key, { materialId: v, qty: undefined }))} />
                    </Field>
                    <Field label={mat?.unit === 'mg' || !mat ? 'Poids' : mat.unit === 'cm' ? 'Longueur (cm)' : 'Quantité'}>
                      {mat && mat.unit !== 'mg'
                        ? <Input inputMode="numeric" className="text-right font-mono" value={l.qty ?? ''} onChange={(e) => setLine(l.key, { qty: e.target.value ? Math.max(0, Math.round(Number(e.target.value)) || 0) : undefined })} />
                        : <WeightInput valueMg={l.qty} onChangeMg={(qty) => setLine(l.key, { qty, weightMg: qty })} />}
                    </Field>
                    <Field label="Prix payé"><MoneyInput valueCents={l.priceCents} onChangeCents={(priceCents) => setLine(l.key, { priceCents, priceTouched: true })} /></Field>
                    <Field label="Désignation (facultatif)" className="sm:col-span-3"><Input value={l.designation} placeholder={mat?.name ?? ''} onChange={(e) => setLine(l.key, { designation: e.target.value })} /></Field>
                  </div>
                ) : (
                  <>
                    <Field label="Désignation"><Input value={l.designation} placeholder={isClient ? 'Bague de famille, chaîne cassée…' : 'Bracelet gourmette, alliance, débris…'} onChange={(e) => setLine(l.key, { designation: e.target.value })} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Métal"><MetalSelect value={l.metal} onChange={(metal) => setLine(l.key, { metal, fineness: isPrecious(metal) ? (metal === l.metal ? l.fineness : metal === 'ag' ? 925 : metal === 'au' ? 750 : 950) : undefined })} /></Field>
                      <Field label="Titre"><FinenessSelect key={`${l.key}-${l.metal}`} metal={l.metal} value={l.fineness} onChange={(fineness) => setLine(l.key, { fineness })} /></Field>
                      <Field label="Pesée"><WeightInput valueMg={l.weightMg} onChangeMg={(weightMg) => setLine(l.key, { weightMg })} /></Field>
                      {!isClient && (
                        <Field label="Prix">
                          <MoneyInput valueCents={priceOf(l)} onChangeCents={(priceCents) => setLine(l.key, { priceCents, priceTouched: true })} />
                        </Field>
                      )}
                    </div>
                    {!isClient && isPrecious(l.metal) && (
                      <p className="text-[12.5px] text-muted-foreground">
                        {sug !== undefined
                          ? <>Prix suggéré <span className="font-mono text-foreground">{money(sug)}</span> = {formatGrams(Math.round(((l.weightMg ?? 0) * (l.fineness ?? 0)) / 1000))} fin × {money(byMetal[l.metal]!.pricePerGramCents)}/g × {ratePct} %{l.priceTouched && <> · <button type="button" className="text-primary-strong underline" onClick={() => setLine(l.key, { priceTouched: false })}>reprendre la suggestion</button></>}</>
                          : !byMetal[l.metal] ? `Cours de l’${METAL_LABEL[l.metal].toLowerCase()} inconnu : saisissez le prix, ou le cours dans Réglages › Mes prix.` : 'Pesez pour obtenir un prix suggéré.'}
                      </p>
                    )}
                    <Field label="Poinçons constatés (facultatif)"><Input value={l.hallmarks} placeholder="Tête d’aigle, charançon…" onChange={(e) => setLine(l.key, { hallmarks: e.target.value })} /></Field>
                  </>
                )}
              </div>
            );
          })}
          <Button variant="outline" onClick={() => setLines([...lines, newLine(kind)])}><Plus /> Ajouter une ligne</Button>
          {!isSupplier && (
            <Field label="Photos des objets">
              <PhotoPicker ids={photos} onChange={setPhotos} label="Objets" />
            </Field>
          )}
        </CardBody>
      </Card>

      {/* ----- Prix et paiement */}
      {!isClient && (
        <Card>
          <CardHeader title={isIndividual ? 'Prix et paiement' : 'Paiement'} />
          <CardBody className="space-y-3">
            {isIndividual && (
              <Field label="Taux de rachat (% du cours)" hint={`Réglage de l’atelier : ${w.buyBackRatePct} %. Modifiable pour cet achat.`}>
                <Input inputMode="numeric" className="w-28 text-right font-mono" value={ratePct} onChange={(e) => setRatePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
              </Field>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mode de paiement" className="sm:col-span-2">
                <FilterChips<PaymentMethod | ''> label="Mode de paiement" value={method ?? ''} onChange={(v) => v && setMethod(v)} className="sm:flex-wrap"
                  options={PAYMENT_OPTIONS.map(([value, label]) => ({ value, label }))} />
              </Field>
              <Field label="Référence (n° de chèque, virement…)"><Input className="font-mono" value={payRef} onChange={(e) => setPayRef(e.target.value)} /></Field>
            </div>
            {warnings.map((wa) => (
              <p key={wa.code} className={cn('flex gap-2 border p-3 text-[13px]', wa.blocking ? 'border-danger/40 bg-danger-soft text-danger' : 'border-warning/40 bg-warning-soft')}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />{wa.message}
              </p>
            ))}
          </CardBody>
        </Card>
      )}

      {/* ----- Signature */}
      {!isSupplier && (
        <Card>
          <CardHeader title={isIndividual ? 'Signature du vendeur' : 'Signature de la cliente (facultatif)'} description={isIndividual ? 'Le vendeur certifie être propriétaire des objets vendus.' : 'Elle atteste le poids remis.'} />
          <CardBody><SignaturePad onChange={setSignature} /></CardBody>
        </Card>
      )}

      <Field label="Note (facultatif)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>

      {/* ----- Barre de validation */}
      <div className="no-print fixed right-0 bottom-0 left-[var(--rail,0px)] z-20 border-t bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:sticky md:bottom-0 md:-mx-1 md:border md:px-4">
        <div className="mx-auto flex max-w-xl items-center gap-3 md:max-w-none">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-muted-foreground">{lines.length} ligne{lines.length > 1 ? 's' : ''}{totalWeight ? ` · ${formatGrams(totalWeight)}` : ''}</p>
            {!isClient && <p className="font-mono text-lg font-semibold tabular-nums">{money(total)}</p>}
          </div>
          <Button size="lg" onClick={tryPreview}>Vérifier et valider</Button>
        </div>
      </div>

      {/* ----- Aperçu avant validation */}
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent title="Avant de valider" description="Ce qui sera écrit. Une erreur se corrigera ensuite par une annulation, jamais par une modification.">
          <div className="space-y-3 text-[13.5px]">
            <p><span className="text-muted-foreground">{PURCHASE_KIND_LABEL[kind]} :</span> <strong>{[cp.firstName, cp.name].filter(Boolean).join(' ')}</strong></p>
            <ul className="divide-y border">
              {input.lines.map((l, i) => {
                const mat = isSupplier ? materials.find((m) => m.id === l.materialId) : undefined;
                return (
                  <li key={i} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate">{l.designation}{l.metal && !isSupplier ? <span className="text-muted-foreground"> · {finenessLabel(l.metal, l.fineness)}</span> : null}</span>
                    <span className="font-mono tabular-nums">{isSupplier ? formatQty(mat?.unit, l.qty ?? 0) : formatGrams(l.weightMg ?? 0)}</span>
                    {!isClient && <span className="w-24 text-right font-mono tabular-nums">{money(l.priceCents)}</span>}
                  </li>
                );
              })}
            </ul>
            {!isClient && <p className="text-right">Total <span className="font-mono font-semibold">{money(total)}</span>{method ? ` · ${PAYMENT_OPTIONS.find(([v]) => v === method)?.[1]}` : ''}</p>}
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Entrée en stock à l’atelier{isClient ? ' (propriété de la cliente, hors valeur du stock)' : ''}.</li>
              {w.preciousMetals && input.lines.some((l) => isPrecious(l.metal ?? materials.find((m) => m.id === l.materialId)?.metal)) && <li>Écriture{input.lines.length > 1 ? 's' : ''} au livre de police (entrée).</li>}
              <li>{isClient ? 'Bon de réception' : 'Reçu'} imprimable.</li>
            </ul>
          </div>
          <DialogFooter className="mt-5">
            <Button variant="ghost" onClick={() => setPreview(false)}>Revenir</Button>
            <Button onClick={submit}>Valider</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MaterialDialog open={newMaterialFor !== null} onOpenChange={(o) => !o && setNewMaterialFor(null)} onSaved={(id) => { if (newMaterialFor !== null) setLine(newMaterialFor, { materialId: id, qty: undefined }); }} />
    </div>
  );
}
