'use client';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import { entryNumber } from '@orfesync/registry';
import type { Counterparty, Purchase, RegistryRecord, Workshop } from '@orfesync/db-local';
import { BlobImage } from '@/components/photo-picker';
import { workshopName } from '@/lib/domain/workshop';
import { fmtDate, money } from '@/lib/utils';
import { formatQty } from '@/features/materials/labels';
import type { Material } from '@orfesync/db-local';
import { PAYMENT_OPTIONS } from './purchase-form';

const TITLE: Record<Purchase['kind'], string> = { individual: 'Reçu d’achat de métaux précieux', supplier: 'Achat fournisseur', client_material: 'Bon de réception de matière' };
const ID_LABEL: Record<string, string> = { cni: 'Carte d’identité', passport: 'Passeport', titre_sejour: 'Titre de séjour', permis: 'Permis de conduire', other: 'Pièce' };

/** Reçu imprimable (A4 / A5) : remis au vendeur ou à la cliente. */
export function PurchaseReceipt({ purchase: p, counterparty: c, workshop: w, materials, entries }: { purchase: Purchase; counterparty?: Counterparty; workshop: Workshop; materials: Map<string, Material>; entries: RegistryRecord[] }) {
  const addr = (a?: { line1?: string; line2?: string; postalCode?: string; city?: string }) => [a?.line1, a?.line2, [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const isClient = p.kind === 'client_material';
  const weight = p.lines.reduce((s, l) => s + (l.weightMg ?? 0), 0);
  return (
    <article className="mx-auto max-w-[720px] border bg-white p-4 text-[13px] leading-relaxed text-black shadow-sheet [overflow-wrap:anywhere] print:max-w-none print:border-0 print:p-0 print:shadow-none sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-[15px] font-semibold">{workshopName(w)}</p>
          {w.raisonSociale && w.nomCommercial && <p>{w.raisonSociale}</p>}
          <p>{addr(w.address)}</p>
          {w.siret && <p>SIRET <span className="font-mono">{w.siret}</span></p>}
          {w.declarationExistence?.number && <p>Déclaration d’existence n° <span className="font-mono">{w.declarationExistence.number}</span></p>}
        </div>
        <div className="text-right">
          <p className="text-[16px] font-semibold">{TITLE[p.kind]}</p>
          <p className="font-mono">{p.number}</p>
          <p>{fmtDate(p.at, 'dd/MM/yyyy HH:mm')}</p>
          {p.supplierRef && <p>Facture fournisseur <span className="font-mono">{p.supplierRef}</span></p>}
          {p.cancelledAt && <p className="font-semibold text-red-700">ANNULÉ le {fmtDate(p.cancelledAt, 'dd/MM/yyyy')}</p>}
        </div>
      </header>

      <section className="border-b py-4">
        <p className="text-[11.5px] uppercase tracking-wider text-neutral-500">{p.kind === 'supplier' ? 'Fournisseur' : isClient ? 'Cliente' : 'Vendeur'}</p>
        <p className="font-medium">{[c?.firstName, c?.name].filter(Boolean).join(' ') || '—'}</p>
        {c?.address && <p>{addr(c.address)}</p>}
        {c?.idDocument?.number && <p>{ID_LABEL[c.idDocument.type] ?? 'Pièce'} n° <span className="font-mono">{c.idDocument.number}</span>{c.idDocument.issuedBy ? `, délivrée par ${c.idDocument.issuedBy}` : ''}{c.idDocument.issuedAt ? ` le ${fmtDate(c.idDocument.issuedAt, 'dd/MM/yyyy')}` : ''}</p>}
      </section>

      {/* Téléphone : le tableau défile dans le reçu au lieu d’élargir la page */}
      <div className="my-4 overflow-x-auto print:overflow-visible">
      <table className="w-full [overflow-wrap:normal]">
        <thead className="border-b text-left text-[11.5px] uppercase tracking-wider text-neutral-500">
          <tr><th className="py-1.5 font-medium">Désignation</th><th className="py-1.5 font-medium">Métal et titre</th><th className="whitespace-nowrap py-1.5 pl-2 text-right font-medium">{p.kind === 'supplier' ? 'Quantité' : 'Poids'}</th>{!isClient && <th className="whitespace-nowrap py-1.5 pl-2 text-right font-medium">Prix</th>}</tr>
        </thead>
        <tbody className="divide-y">
          {p.lines.map((l, i) => (
            <tr key={i}>
              <td className="py-1.5 pr-2">{l.designation}{l.hallmarks ? <span className="block text-[12px] text-neutral-500">Poinçons : {l.hallmarks}</span> : null}</td>
              <td className="py-1.5 pr-2">{l.metal ? finenessLabel(l.metal, l.fineness) : '—'}</td>
              <td className="whitespace-nowrap py-1.5 pl-2 text-right font-mono tabular-nums">{p.kind === 'supplier' ? formatQty(materials.get(l.materialId)?.unit, l.qty) : formatGrams(l.weightMg ?? 0)}</td>
              {!isClient && <td className="whitespace-nowrap py-1.5 pl-2 text-right font-mono tabular-nums">{money(l.priceCents)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t font-medium">
          <tr><td className="py-1.5" colSpan={2}>Total</td><td className="whitespace-nowrap py-1.5 pl-2 text-right font-mono tabular-nums">{weight ? formatGrams(weight) : ''}</td>{!isClient && <td className="whitespace-nowrap py-1.5 pl-2 text-right font-mono tabular-nums">{money(p.totalCents)}</td>}</tr>
        </tfoot>
      </table>
      </div>

      {p.payment && <p>Paiement : {PAYMENT_OPTIONS.find(([v]) => v === p.payment!.method)?.[1]}{p.payment.ref ? ` — réf. ${p.payment.ref}` : ''}</p>}
      {entries.length > 0 && <p className="text-[12px] text-neutral-500">Inscrit au livre de police : {entries.map((e) => entryNumber(e)).join(', ')}</p>}
      {p.note && <p className="mt-2 whitespace-pre-line">{p.note}</p>}

      {p.kind === 'individual' && <p className="mt-4 text-[12px]">Le vendeur certifie être propriétaire des objets cédés, en avoir la libre disposition, et avoir reçu le paiement indiqué.</p>}
      {isClient && <p className="mt-4 text-[12px]">Matière reçue pour travail, restant la propriété de la cliente. Le poids restitué ou intégré à la pièce sera indiqué à la livraison.</p>}

      {p.signatureBlobId && (
        <div className="mt-4 flex justify-end">
          <div className="w-64 text-center">
            <BlobImage id={p.signatureBlobId} className="mx-auto h-24 object-contain" alt="Signature" />
            <p className="border-t pt-1 text-[12px] text-neutral-500">Signature {p.kind === 'individual' ? 'du vendeur' : 'de la cliente'}</p>
          </div>
        </div>
      )}
    </article>
  );
}
