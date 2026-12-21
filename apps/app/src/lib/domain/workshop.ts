import { WORKSHOP_ID, type AppModule, type LocalStore, type Workshop } from '@orfesync/db-local';

/** Valeurs d'exemple (docs/4_UI_UX.md §5.1) : à ajuster par l'atelier, jamais présentées comme une norme. */
export const DEFAULT_WORKSHOP: Omit<Workshop, 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'deviceId'> = {
  raisonSociale: '',
  statut: 'micro',
  vatRegime: 'franchise',
  address: {},
  preciousMetals: true,
  pricing: { hourlyRateCents: 3000, coefPro: 2, coefPublic: 2.5, rounding: 'euro' },
  buyBackRatePct: 70,
  maxMeltLossPct: 3,
  hiddenModules: [],
  urssafFrequency: 'quarterly',
  liberatoire: false,
  accountant: 'self',
  invoicing: { paymentTermsDays: 30 },
};

export const MODULE_LABEL: Record<AppModule, string> = {
  fontes: 'Fontes',
  commandes: 'Sur mesure (commandes clientes)',
  confies: 'Confiés (dépôt-vente)',
  salons: 'Salons & caisse',
  registres: 'Registres légaux',
  compta: 'Ma compta',
  vitrine: 'Ma vitrine',
  boutique: 'Boutique en ligne',
};

/** Atelier « fantaisie » : fontes et registres masqués d'office (docs/4_UI_UX.md §3). */
export function hiddenModules(w: Pick<Workshop, 'hiddenModules' | 'preciousMetals' | 'eshop'>): Set<AppModule> {
  const s = new Set<AppModule>(w.hiddenModules ?? []);
  // Boutique en ligne : module à activer (tous les ateliers ne vendent pas en ligne)
  if (!w.eshop?.enabled) s.add('boutique');
  if (!w.preciousMetals) {
    s.add('fontes');
    s.add('registres');
  }
  return s;
}

const MODULE_PATH: Record<AppModule, string> = {
  fontes: '/fontes',
  commandes: '/commandes',
  confies: '/confies',
  salons: '/salons',
  registres: '/registres',
  compta: '/compta',
  vitrine: '/vitrine',
  boutique: '/boutique',
};
export const isHiddenPath = (href: string, hidden: Set<AppModule>) => [...hidden].some((m) => href === MODULE_PATH[m] || href.startsWith(MODULE_PATH[m] + '/'));

export const workshopName = (w?: Partial<Workshop>) => w?.nomCommercial || w?.raisonSociale || 'Mon atelier';

/**
 * Lettre de série de CET appareil (A, B, C…) pour la numérotation sans doublon hors ligne.
 * Attribuée à la première ouverture ; la synchro propage les lettres déjà prises.
 */
const seriesRuns = new WeakMap<LocalStore, Promise<string>>();
/** Série de numérotation de cet appareil (créée une seule fois, même si l'appel est lancé deux fois en même temps). */
export function ensureDeviceSeries(store: LocalStore, deviceId: string): Promise<string> {
  let run = seriesRuns.get(store);
  if (!run) {
    run = createDeviceSeries(store, deviceId).finally(() => seriesRuns.delete(store));
    seriesRuns.set(store, run);
  }
  return run;
}

async function createDeviceSeries(store: LocalStore, deviceId: string): Promise<string> {
  const rows = store.all('deviceSeries');
  const mine = rows.find((r) => r.deviceId === deviceId && !r.deletedAt);
  if (mine) return mine.letter;
  const taken = new Set(rows.map((r) => r.letter));
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const letter = [...ALPHA].find((l) => !taken.has(l)) ?? `Z${rows.length}`;
  await store.insert('deviceSeries', { letter, label: navigator.userAgent.includes('iPhone') ? 'iPhone' : navigator.userAgent.includes('iPad') ? 'iPad' : 'Ordinateur' });
  return letter;
}

export async function saveWorkshop(store: LocalStore, patch: Partial<Workshop>) {
  const cur = store.get('workshop', WORKSHOP_ID);
  if (cur) return store.update('workshop', WORKSHOP_ID, patch);
  return store.insert('workshop', { ...DEFAULT_WORKSHOP, ...patch, id: WORKSHOP_ID } as Parameters<typeof store.insert<'workshop'>>[1]);
}
