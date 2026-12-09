import type { Address, Client, InvoiceRecord, LocalStore, NewRecord } from '@orfesync/db-local';

/** « Camille Durand » (particulier) ou raison sociale (boutique). */
export const clientName = (c?: Pick<Client, 'name' | 'firstName'> | null) => (c ? [c.firstName, c.name].filter(Boolean).join(' ') || 'Sans nom' : '');

export const addressLine = (a?: Address) => [a?.line1, a?.line2, [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

export type ClientDraft = Omit<NewRecord<Client>, 'id'>;

export const EMPTY_CLIENT: ClientDraft = { kind: 'b2c', name: '' };

export async function saveClient(store: LocalStore, id: string | undefined, data: Partial<Client>): Promise<Client> {
  const clean = { ...data, name: (data.name ?? '').trim() };
  if (!clean.name) throw new Error('Le nom est obligatoire.');
  if (id) return store.update('clients', id, clean);
  return store.insert('clients', { ...EMPTY_CLIENT, ...clean } as NewRecord<Client>);
}

/** Copie figée du client pour un document émis. */
export function clientSnapshotOf(c: Client | undefined): NonNullable<InvoiceRecord['clientSnapshot']> | undefined {
  if (!c) return undefined;
  return {
    name: clientName(c),
    ...(c.address && addressLine(c.address) ? { address: c.address } : {}),
    ...(c.siret ? { siret: c.siret } : {}),
    ...(c.tvaIntra ? { tvaIntra: c.tvaIntra } : {}),
    ...(c.email ? { email: c.email } : {}),
    b2b: c.kind === 'b2b',
  };
}

/** Normalise une liste de tours de doigt saisie « 52, 54 ½ ». */
export const parseRingSizes = (s: string) => s.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
