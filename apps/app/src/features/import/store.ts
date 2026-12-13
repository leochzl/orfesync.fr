'use client';
import { create } from 'zustand';
import type { ImportTable, RawTable } from '@orfesync/import';

export type StartMode = 'file' | 'paste' | 'shop';

interface WizardState {
  open: boolean;
  /** Incrémenté à chaque ouverture : l'assistant repart de zéro. */
  session: number;
  entity?: ImportTable;
  mode: StartMode;
  initial?: { tables: RawTable[]; fileName?: string };
  openWizard(o: { entity?: ImportTable; mode?: StartMode; initial?: WizardState['initial'] }): void;
  close(): void;
}

export const useImportWizard = create<WizardState>((set) => ({
  open: false,
  session: 0,
  mode: 'file',
  openWizard: (o) => set((s) => ({ open: true, session: s.session + 1, entity: o.entity, mode: o.mode ?? 'file', initial: o.initial })),
  close: () => set({ open: false }),
}));

/** Liste de chaque liste importable (retour après import). */
export const ENTITY_ROUTE: Record<ImportTable, string> = {
  catalog: '/modeles',
  pieces: '/pieces',
  materials: '/matieres',
  clients: '/clients',
  expenses: '/compta?onglet=depenses',
  suppliers: '/fournisseurs',
  eshopOrders: '/boutique',
  orders: '/commandes',
  invoices: '/factures',
};

/** Liste correspondant à la page affichée (collage d'un tableau sur une liste). */
export function entityForPath(path: string, search = ''): ImportTable | undefined {
  if (path.startsWith('/modeles')) return 'catalog';
  if (path === '/pieces') return 'pieces';
  if (path === '/matieres') return 'materials';
  if (path === '/clients') return 'clients';
  if (path === '/compta' && search.includes('onglet=depenses')) return 'expenses';
  return undefined;
}
