'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { netPriceCents, type ConsignmentTerms } from '@orfesync/consignment';
import type { Piece } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useTable } from '@/lib/hooks';
import { DEFAULT_DAYS, DEFAULT_TERMS, addDays, createDraft, createShop } from '@/lib/domain/consignments';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, DateInput, Field, Input, Select, Textarea } from '@/components/ui/input';
import { MetalBadge } from '@/components/metal';
import { BlobImage } from '@/components/photo-picker';
import { money, today as localToday } from '@/lib/utils';
import { PiecePicker, useAvailablePieces } from './piece-picker';
import { RefInput } from './ref-input';

const NEW_SHOP = '__new__';

export function TermsFields({ terms, onChange }: { terms: ConsignmentTerms; onChange: (t: ConsignmentTerms) => void }) {
  return (
    // Deux colonnes selon la largeur de la carte qui contient les champs (`@container`), pas celle de l'écran.
    <div className="grid gap-3 @[24rem]:grid-cols-2">
      <Field label="Rémunération de la boutique">
        <Select
          value={terms.mode}
          onValueChange={(v) => onChange(v === 'wholesale' ? { mode: 'wholesale' } : { mode: 'commission', ratePct: terms.mode === 'commission' ? terms.ratePct : 40 })}
          options={[
            { value: 'commission', label: 'Commission sur le prix public' },
            { value: 'wholesale', label: 'Prix pro fixe par pièce' },
          ]}
        />
      </Field>
      {terms.mode === 'commission' && (
        <Field label="Commission (%)" hint="Part du prix public gardée par la boutique.">
          <Input inputMode="decimal" value={String(terms.ratePct).replace('.', ',')} onChange={(e) => {
            const v = Number(e.target.value.replace(',', '.'));
            if (Number.isFinite(v) && v >= 0 && v <= 100) onChange({ mode: 'commission', ratePct: v });
          }} className="font-mono" />
        </Field>
      )}
    </div>
  );
}

/** Préparation d'un dépôt : boutique, conditions, pièces (scan ou liste), valeur totale → brouillon. */
export function DepotPrepare({ preset }: { preset: string[] }) {
  const router = useRouter();
  const clients = useTable('clients');
  const pieceById = useById('pieces');
  const available = useAvailablePieces();
  const shops = useMemo(() => clients.filter((c) => !c.deletedAt && c.kind === 'b2b').sort((a, b) => a.name.localeCompare(b.name)), [clients]);

  const [shopId, setShopId] = useState<string>('');
  const [newShop, setNewShop] = useState({ name: '', email: '' });
  const [terms, setTerms] = useState<ConsignmentTerms>(DEFAULT_TERMS);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [startDate, setStartDate] = useState(localToday());
  const [dueDate, setDueDate] = useState(addDays(localToday(), DEFAULT_DAYS));
  const [conditions, setConditions] = useState('');
  const [remember, setRemember] = useState(true);
  const [pieceIds, setPieceIds] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [presetDone, setPresetDone] = useState(false);

  // Pré-remplissage depuis ?pieces=a,b / ?piece=id (ids ou références).
  useEffect(() => {
    if (presetDone || !preset.length || !pieceById.size) return;
    const ids = preset.map((x) => pieceById.get(x)?.id ?? [...pieceById.values()].find((p) => p.ref.toUpperCase() === x.toUpperCase())?.id).filter((x): x is string => !!x);
    const ok = ids.filter((id) => available.some((p) => p.id === id));
    if (ok.length < preset.length) toast.warning('Certaines pièces ne sont pas disponibles à l’atelier et n’ont pas été ajoutées.');
    setPieceIds(ok);
    setPresetDone(true);
  }, [preset, pieceById, available, presetDone]);

  // Conditions par défaut de la boutique.
  useEffect(() => {
    const s = shops.find((x) => x.id === shopId);
    if (!s?.consignment) return;
    setTerms(s.consignment.terms);
    setDays(s.consignment.defaultDays);
    setDueDate(addDays(startDate, s.consignment.defaultDays));
    setConditions(s.consignment.conditions ?? '');
  }, [shopId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = pieceIds.map((id) => pieceById.get(id)).filter((p): p is Piece => !!p);
  const totalPublic = selected.reduce((n, p) => n + p.pricePublicCents, 0);
  const totalNet = selected.reduce((n, p) => n + netPriceCents(p, terms), 0);

  const addRefs = (refs: string[]) => {
    const add: string[] = [];
    const ko: string[] = [];
    for (const r of refs) {
      const p = available.find((x) => x.ref.toUpperCase() === r.toUpperCase() || x.id === r);
      if (p && !pieceIds.includes(p.id) && !add.includes(p.id)) add.push(p.id);
      else if (!p) ko.push(r);
    }
    if (add.length) setPieceIds((cur) => [...cur, ...add]);
    if (ko.length) toast.warning(`Introuvable ou indisponible à l’atelier : ${ko.join(', ')}`);
  };

  async function save() {
    const store = db();
    let sid = shopId;
    if (shopId === NEW_SHOP) {
      if (!newShop.name.trim()) return void toast.error('Nom de la boutique ?');
      sid = (await createShop(store, { name: newShop.name, email: newShop.email || undefined, terms, defaultDays: days, conditions: conditions || undefined })).id;
    } else if (!sid) return void toast.error('Choisissez la boutique.');
    else if (remember) {
      const s = store.get('clients', sid);
      if (s) await store.update('clients', sid, { consignment: { ...(s.consignment ?? { statementEvery: 'on_demand' }), terms, defaultDays: days, ...(conditions ? { conditions } : {}) } });
    }
    if (dueDate < startDate) return void toast.error('L’échéance précède la date de dépôt.');
    const id = await createDraft(store, { shopId: sid, startDate, dueDate, terms, conditions: conditions || undefined, pieceIds });
    toast.success('Brouillon de dépôt enregistré');
    router.replace(`/confies/depot?id=${id}`);
  }

  return (
    <div className="space-y-5">
      <Link href="/confies" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Confiés</Link>
      <PageHeader title="Préparer un dépôt" description="Rien ne bouge dans le stock avant la signature du bon." />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader title="Boutique et conditions" />
          <CardBody className="@container space-y-4">
            <Field label="Boutique dépositaire">
              <Select
                value={shopId}
                onValueChange={setShopId}
                placeholder="Choisir la boutique"
                options={[...shops.map((s) => ({ value: s.id, label: s.name, hint: s.address?.city })), { value: NEW_SHOP, label: '+ Nouvelle boutique' }]}
              />
            </Field>
            {shopId === NEW_SHOP && (
              <div className="grid gap-3 @[24rem]:grid-cols-2">
                <Field label="Nom de la boutique"><Input value={newShop.name} onChange={(e) => setNewShop({ ...newShop, name: e.target.value })} autoFocus /></Field>
                <Field label="E-mail" hint="Pour envoyer le lien du portail."><Input type="email" value={newShop.email} onChange={(e) => setNewShop({ ...newShop, email: e.target.value })} /></Field>
              </div>
            )}
            <TermsFields terms={terms} onChange={setTerms} />
            <div className="grid gap-3 @[24rem]:grid-cols-2 @[34rem]:grid-cols-3">
              <Field label="Date de dépôt"><DateInput value={startDate} onValueChange={(v) => { if (!v) return; setStartDate(v); setDueDate(addDays(v, days)); }} clearable={false} /></Field>
              <Field label="Durée (jours)"><Input inputMode="numeric" value={days} onChange={(e) => { const n = Math.max(1, Math.min(730, Number(e.target.value) || 0)); setDays(n); setDueDate(addDays(startDate, n)); }} className="font-mono" /></Field>
              <Field label="Échéance"><DateInput value={dueDate} onValueChange={(v) => v && setDueDate(v)} min={startDate} clearable={false} /></Field>
            </div>
            <Field label="Conditions (reprises dans le bon)" hint="Assurance, casse, vol, prix public imposé… Texte à faire relire avant usage.">
              <Textarea value={conditions} onChange={(e) => setConditions(e.target.value)} rows={4} />
            </Field>
            {shopId && shopId !== NEW_SHOP && <Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} label="Mémoriser ces conditions pour cette boutique" />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Pièces confiées" description={`${selected.length} pièce${selected.length > 1 ? 's' : ''} · ${money(totalPublic)} public · ${money(totalNet)} net`} action={<Button size="sm" variant="outline" onClick={() => setPicker(true)}><Plus /> Choisir</Button>} />
          <CardBody className="space-y-3">
            <RefInput onRefs={addRefs} />
            <div className="divide-y border">
              {selected.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">Scannez les étiquettes ou choisissez dans la liste.</p>}
              {selected.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-3 py-2">
                  <BlobImage id={p.photoBlobIds[0]} thumb className="size-9 shrink-0 border object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.label}</p>
                    <p className="font-mono text-[12px] text-muted-foreground">{p.ref}</p>
                  </div>
                  <MetalBadge metal={p.metal} fineness={p.fineness} />
                  <div className="w-24 text-right font-mono text-[13px]">
                    <p>{money(p.pricePublicCents)}</p>
                    <p className="text-[11.5px] text-muted-foreground">net {money(netPriceCents(p, terms))}</p>
                  </div>
                  <Button size="icon-sm" variant="ghost" aria-label="Retirer" onClick={() => setPieceIds((cur) => cur.filter((x) => x !== p.id))}><Trash2 /></Button>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" asChild><Link href="/confies">Annuler</Link></Button>
        <Button onClick={save}>Enregistrer le brouillon</Button>
      </div>
      <PiecePicker open={picker} onOpenChange={setPicker} exclude={pieceIds} onPick={(ids) => setPieceIds((cur) => [...cur, ...ids])} />
    </div>
  );
}
