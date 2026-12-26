import Dexie, { type Table } from 'dexie';
import { HlcClock } from './hlc';
import { uuidv7 } from './ids';
import { DEVICE_ONLY, FILE_TABLES, IMMUTABLE, SCHEMA_VERSION, TABLE_NAMES, TABLES, type BaseRecord, type EntityMap, type TableName } from './schema';

/** Contenu d'une sauvegarde : lignes telles quelles, par table. */
export type Snapshot = { schemaVersion: number; tables: Partial<Record<TableName, BaseRecord[]>> };

class OrfeDexie extends Dexie {
  constructor(name: string) {
    super(name);
    const stores: Record<string, string> = { _meta: 'key' };
    for (const t of TABLE_NAMES) stores[t] = ['id', 'hlc', TABLES[t].indexes].filter(Boolean).join(', ');
    // 2 : table `catalogGroups` (catégories et collections). À augmenter à chaque table ou index ajouté.
    this.version(2).stores(stores);
  }
}

type Listener = () => void;
export type NewRecord<T extends BaseRecord> = Omit<T, keyof BaseRecord> & Partial<Pick<BaseRecord, 'id'>>;

/** Écriture refusée : essai ou abonnement terminé (lecture seule). */
export class ReadOnlyError extends Error {
  constructor() {
    super('OrfèSync est en lecture seule : vos données restent consultables et exportables. Abonnez-vous pour modifier.');
    this.name = 'ReadOnlyError';
  }
}

/** Tentative de modifier une ligne d'une table en ajout seul (journal, livre de police). */
export class ImmutableError extends Error {
  constructor(t: TableName) {
    super(`« ${t} » ne se modifie pas : corrigez par un contre-mouvement.`);
    this.name = 'ImmutableError';
  }
}

/**
 * Copie locale de l'atelier (IndexedDB via Dexie), tenue en mémoire pour des lectures synchrones.
 * Pas de données de santé : les champs sont en clair (docs/2_ARCHITECTURE.md §5.1).
 */
export class LocalStore {
  readonly db: OrfeDexie;
  private data = new Map<TableName, Map<string, BaseRecord>>();
  private arrays = new Map<TableName, BaseRecord[]>();
  private listeners = new Map<TableName | '*', Set<Listener>>();
  private localChangeListeners = new Set<Listener>();
  private clock: HlcClock;
  private channel?: BroadcastChannel;
  private readOnly = false;

  private constructor(
    readonly name: string,
    readonly deviceId: string,
  ) {
    this.db = new OrfeDexie(name);
    this.clock = new HlcClock(deviceId);
    for (const t of TABLE_NAMES) this.data.set(t, new Map());
  }

  static async open(name: string, deviceId: string): Promise<LocalStore> {
    const s = new LocalStore(name, deviceId);
    await s.loadAll();
    if (typeof BroadcastChannel !== 'undefined') {
      s.channel = new BroadcastChannel(name);
      s.channel.onmessage = (e: MessageEvent<{ t: TableName; ids: string[] } | { reset: true }>) =>
        void ('reset' in e.data ? s.reloadAll() : s.reloadRows(e.data.t, e.data.ids));
    }
    return s;
  }

  setReadOnly(v: boolean) {
    this.readOnly = v;
  }
  isReadOnly() {
    return this.readOnly;
  }

  close() {
    this.channel?.close();
    this.db.close();
    this.data.clear();
    this.arrays.clear();
    this.listeners.clear();
  }

  // ------------------------------------------------------------ chargement
  private async loadAll() {
    for (const t of TABLE_NAMES) {
      const rows = (await this.db.table(t).toArray()) as BaseRecord[];
      const map = this.data.get(t)!;
      for (const r of rows) {
        this.clock.receive(r.hlc);
        map.set(r.id, r);
      }
      this.arrays.delete(t);
    }
  }
  private async reloadAll() {
    for (const t of TABLE_NAMES) this.data.get(t)!.clear();
    await this.loadAll();
    for (const t of TABLE_NAMES) this.emit(t, false);
  }
  private async reloadRows(t: TableName, ids: string[]) {
    const map = this.data.get(t)!;
    for (const id of ids) {
      const row = (await this.db.table(t).get(id)) as BaseRecord | undefined;
      if (row) map.set(id, row);
      else map.delete(id);
    }
    this.emit(t, false);
  }

  // ------------------------------------------------------------ lecture
  /** Lignes actives (non supprimées). Référence stable tant que la table ne change pas. */
  all<K extends TableName>(t: K): EntityMap[K][] {
    let arr = this.arrays.get(t);
    if (!arr) {
      arr = [...this.data.get(t)!.values()].filter((r) => !r.deletedAt);
      this.arrays.set(t, arr);
    }
    return arr as EntityMap[K][];
  }
  get<K extends TableName>(t: K, id: string | undefined): EntityMap[K] | undefined {
    if (!id) return undefined;
    const r = this.data.get(t)!.get(id);
    return r && !r.deletedAt ? (r as EntityMap[K]) : undefined;
  }
  /** Toutes les lignes connues, supprimées comprises (ex. références déjà attribuées, jamais réutilisées). */
  allWithDeleted<K extends TableName>(t: K): EntityMap[K][] {
    return [...this.data.get(t)!.values()] as EntityMap[K][];
  }
  /** Vrai si la ligne est connue ici et porte une suppression logique (tombstone) ; faux si active ou pas encore reçue. */
  isDeleted(t: TableName, id: string | undefined): boolean {
    return !!id && !!this.data.get(t)!.get(id)?.deletedAt;
  }

  // ------------------------------------------------------------ écriture
  private async persist<K extends TableName>(t: K, recs: EntityMap[K][]) {
    if (this.readOnly) throw new ReadOnlyError();
    await this.db.table(t).bulkPut(recs);
    const map = this.data.get(t)!;
    for (const r of recs) map.set(r.id, r);
    this.emit(t, !DEVICE_ONLY.has(t), recs.map((r) => r.id));
  }

  private stamp<K extends TableName>(d: NewRecord<EntityMap[K]>, now: string): EntityMap[K] {
    return { ...d, id: d.id ?? uuidv7(), createdAt: now, updatedAt: now, hlc: this.clock.now(), deviceId: this.deviceId } as unknown as EntityMap[K];
  }

  async insert<K extends TableName>(t: K, data: NewRecord<EntityMap[K]>): Promise<EntityMap[K]> {
    const rec = this.stamp<K>(data, new Date().toISOString());
    if (IMMUTABLE.has(t) && this.data.get(t)!.has(rec.id)) throw new ImmutableError(t);
    await this.persist(t, [rec]);
    return rec;
  }

  async insertMany<K extends TableName>(t: K, data: NewRecord<EntityMap[K]>[]): Promise<EntityMap[K][]> {
    const now = new Date().toISOString();
    const recs = data.map((d) => this.stamp<K>(d, now));
    if (IMMUTABLE.has(t) && recs.some((r) => this.data.get(t)!.has(r.id))) throw new ImmutableError(t);
    if (recs.length) await this.persist(t, recs);
    return recs;
  }

  async update<K extends TableName>(t: K, id: string, patch: Partial<EntityMap[K]>): Promise<EntityMap[K]> {
    if (IMMUTABLE.has(t)) throw new ImmutableError(t);
    const cur = this.data.get(t)!.get(id) as EntityMap[K] | undefined;
    if (!cur) throw new Error(`${t}/${id} introuvable`);
    const rec = { ...cur, ...patch, id, updatedAt: new Date().toISOString(), hlc: this.clock.now(), deviceId: this.deviceId } as EntityMap[K];
    await this.persist(t, [rec]);
    return rec;
  }

  async upsert<K extends TableName>(t: K, id: string, data: Partial<EntityMap[K]>): Promise<EntityMap[K]> {
    return this.data.get(t)!.has(id) ? this.update(t, id, data) : this.insert(t, { ...(data as NewRecord<EntityMap[K]>), id });
  }

  /** Suppression logique (tombstone). Interdite sur le journal et le livre de police. */
  async remove(t: TableName, id: string): Promise<void> {
    if (IMMUTABLE.has(t)) throw new ImmutableError(t);
    if (!this.data.get(t)!.has(id)) return;
    const wipe = FILE_TABLES.has(t) ? { data: '', thumb: '', name: '', size: 0 } : {};
    await this.update(t, id, { deletedAt: new Date().toISOString(), ...wipe } as never);
  }

  /**
   * Écritures groupées dans une seule transaction IndexedDB : un achat = document + mouvements + écritures du livre.
   * `fn` reçoit un « brouillon » qui collecte les lignes ; tout est écrit ensemble ou rien.
   */
  async batch(fn: (b: BatchWriter) => void | Promise<void>): Promise<void> {
    if (this.readOnly) throw new ReadOnlyError();
    const now = new Date().toISOString();
    const pending = new Map<TableName, BaseRecord[]>();
    const writer: BatchWriter = {
      insert: (t, d) => {
        const rec = this.stamp(d as never, now) as BaseRecord;
        if (IMMUTABLE.has(t) && this.data.get(t)!.has(rec.id)) throw new ImmutableError(t);
        (pending.get(t) ?? pending.set(t, []).get(t)!).push(rec);
        return rec as never;
      },
      update: (t, id, patch) => {
        if (IMMUTABLE.has(t)) throw new ImmutableError(t);
        const queued = pending.get(t)?.find((r) => r.id === id);
        const cur = queued ?? this.data.get(t)!.get(id);
        if (!cur) throw new Error(`${t}/${id} introuvable`);
        const rec = { ...cur, ...patch, id, updatedAt: now, hlc: this.clock.now(), deviceId: this.deviceId } as BaseRecord;
        const list = pending.get(t) ?? pending.set(t, []).get(t)!;
        const i = list.findIndex((r) => r.id === id);
        if (i >= 0) list[i] = rec;
        else list.push(rec);
        return rec as never;
      },
      newId: () => uuidv7(),
    };
    await fn(writer);
    const tables = [...pending.keys()];
    if (!tables.length) return;
    const dx = this.db as unknown as Dexie;
    const handles: Table[] = tables.map((t) => dx.table(t));
    await dx.transaction('rw', handles, async () => {
      for (const [t, recs] of pending) await dx.table(t).bulkPut(recs);
    });
    for (const [t, recs] of pending) {
      const map = this.data.get(t)!;
      for (const r of recs) map.set(r.id, r);
      this.emit(t, !DEVICE_ONLY.has(t), recs.map((r) => r.id));
    }
  }

  // ------------------------------------------------------------ abonnements
  subscribe(t: TableName | '*', cb: Listener): () => void {
    if (!this.listeners.has(t)) this.listeners.set(t, new Set());
    this.listeners.get(t)!.add(cb);
    return () => this.listeners.get(t)?.delete(cb);
  }
  private emit(t: TableName, local: boolean, ids: string[] = []) {
    this.arrays.delete(t);
    this.listeners.get(t)?.forEach((l) => l());
    this.listeners.get('*')?.forEach((l) => l());
    if (ids.length) this.channel?.postMessage({ t, ids });
    if (local) this.localChangeListeners.forEach((l) => l());
  }
  /** Notifié à chaque modification locale synchronisable (déclenche la synchro). */
  onLocalChange(cb: Listener) {
    this.localChangeListeners.add(cb);
    return () => {
      this.localChangeListeners.delete(cb);
    };
  }

  // ------------------------------------------------------------ méta (propre à l'appareil)
  async getMeta<T>(key: string): Promise<T | undefined> {
    return ((await this.db.table('_meta').get(key)) as { value: T } | undefined)?.value;
  }
  async setMeta(key: string, value: unknown) {
    await this.db.table('_meta').put({ key, value });
  }
  /** Compteur atomique local (numérotation dans la série de l'appareil). */
  async nextSequence(key: string): Promise<number> {
    const t = this.db.table('_meta') as Table<{ key: string; value: number }, string>;
    return (this.db as unknown as Dexie).transaction('rw', t, async () => {
      const cur = (await t.get(key))?.value ?? 0;
      await t.put({ key, value: cur + 1 });
      return cur + 1;
    });
  }

  // ------------------------------------------------------------ synchro
  maxHlc(): string {
    let max = '';
    for (const [t, map] of this.data) {
      if (DEVICE_ONLY.has(t)) continue;
      for (const r of map.values()) if (r.hlc > max) max = r.hlc;
    }
    return max;
  }

  exportSnapshot(): Snapshot {
    const tables: Snapshot['tables'] = {};
    for (const t of TABLE_NAMES) if (!DEVICE_ONLY.has(t)) tables[t] = [...this.data.get(t)!.values()];
    return { schemaVersion: SCHEMA_VERSION, tables };
  }

  /**
   * Fusion par enregistrement (HLC le plus grand gagne), avec les exceptions métier :
   *  - journal et livre de police : union par id, une ligne existante n'est jamais remplacée ;
   *  - document émis (facture, avoir) : jamais écrasé par un brouillon ; deux versions émises différentes → conflit signalé, la locale reste.
   */
  async mergeSnapshot(snap: Snapshot): Promise<{ changed: number; conflicts: string[] }> {
    if (snap.schemaVersion > SCHEMA_VERSION) throw new Error('Données créées par une version plus récente d’OrfèSync : mettez l’application à jour.');
    let changed = 0;
    const conflicts: string[] = [];
    for (const t of TABLE_NAMES) {
      if (DEVICE_ONLY.has(t)) continue;
      const map = this.data.get(t)!;
      const toPut: BaseRecord[] = [];
      for (const remote of snap.tables[t] ?? []) {
        this.clock.receive(remote.hlc);
        const local = map.get(remote.id);
        if (IMMUTABLE.has(t)) {
          if (!local) toPut.push(remote);
          continue;
        }
        if (local && local.hlc >= remote.hlc) continue;
        if (local && t === 'invoices') {
          const l = local as EntityMap['invoices'];
          const r = remote as EntityMap['invoices'];
          if (l.status !== 'draft' && r.status === 'draft') continue;
          if (l.status !== 'draft' && r.number !== l.number) {
            conflicts.push(`Facture ${l.number ?? ''} : modifiée sur deux appareils, la version de cet appareil est conservée`);
            continue;
          }
        }
        toPut.push(remote);
      }
      if (toPut.length) {
        await this.db.table(t).bulkPut(toPut);
        for (const r of toPut) map.set(r.id, r);
        changed += toPut.length;
        this.emit(t, false, toPut.map((r) => r.id));
      }
    }
    return { changed, conflicts };
  }

  /**
   * Contenu d'une photo reçue à part (synchro : un fichier par photo). Ligne déjà présente, même horodatage :
   * rien n'est renvoyé aux autres appareils.
   */
  async fillBlob(id: string, data: string, thumb?: string): Promise<void> {
    const map = this.data.get('blobs')!;
    const cur = map.get(id) as EntityMap['blobs'] | undefined;
    if (!cur || cur.data) return;
    const rec = { ...cur, data, ...(thumb ? { thumb } : {}) };
    await this.db.table('blobs').put(rec);
    map.set(id, rec);
    this.emit('blobs', false, [id]);
  }

  /** Remplace tout le contenu (restauration d'une sauvegarde). */
  async replaceAll(snap: Snapshot) {
    for (const t of TABLE_NAMES) {
      if (DEVICE_ONLY.has(t)) continue;
      await this.db.table(t).clear();
      this.data.get(t)!.clear();
      this.emit(t, false);
    }
    this.channel?.postMessage({ reset: true });
    await this.mergeSnapshot(snap);
  }

  /** Efface tout (déconnexion / réinitialisation). */
  async destroy() {
    this.close();
    await Dexie.delete(this.name);
  }
}

export interface BatchWriter {
  insert<K extends TableName>(t: K, data: NewRecord<EntityMap[K]>): EntityMap[K];
  update<K extends TableName>(t: K, id: string, patch: Partial<EntityMap[K]>): EntityMap[K];
  newId(): string;
}
