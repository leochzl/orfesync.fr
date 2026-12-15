'use client';
/**
 * Stockages en ligne de l'atelier (Google Drive, OneDrive, Nextcloud), dans un dossier « OrfèSync ».
 * Chaque service fournit 4 opérations élémentaires (RemoteIO) ; `makeBackend` en fait une cible du moteur
 * `@orfesync/sync` (même disposition de fichiers partout : atelier.json, appareil-*.orfe, historique-*.orfe).
 */
import type { SyncBackend } from '@orfesync/sync';

export type RemoteProvider = 'drive' | 'onedrive' | 'nextcloud';
export const REMOTE_PROVIDERS: RemoteProvider[] = ['drive', 'onedrive', 'nextcloud'];
export const isRemote = (m: string): m is RemoteProvider => (REMOTE_PROVIDERS as string[]).includes(m);
export const PROVIDER_LABEL: Record<RemoteProvider, string> = { drive: 'Google Drive', onedrive: 'OneDrive', nextcloud: 'Nextcloud' };
/** Connexion par redirection (OAuth) ; Nextcloud se connecte depuis un formulaire dans l'app. */
export const connectHref = (p: RemoteProvider, retour?: 'bienvenue') => (p === 'nextcloud' ? null : `/api/${p}/connect${retour ? `?retour=${retour}` : ''}`);

export class RemoteError extends Error {
  constructor(public code: 'not-connected' | 'revoked' | 'not-configured' | 'unavailable' | 'api', msg?: string) {
    super(msg ?? code);
  }
}

export type RemoteStatus = { configured: boolean; connected: boolean; email: string | null };
export type RemoteFile = { id: string; name: string; modified: number; size: number };
export interface RemoteIO {
  list(): Promise<RemoteFile[]>;
  download(f: RemoteFile): Promise<Uint8Array>;
  put(name: string, data: BlobPart, mime: string, existing?: RemoteFile): Promise<void>;
  remove(f: RemoteFile): Promise<void>;
  moveToFolder(files: RemoteFile[], folder: string): Promise<void>;
}

/**
 * Fichiers rangés en sous-dossiers du dossier de l'app (dossier « Photos », docs/2_ARCHITECTURE.md §5.3).
 * `path` = segments sous le dossier OrfèSync, nom du fichier compris : ['Photos', 'Bague Lune', 'bague-lune-1.jpg'].
 * Les dossiers manquants sont créés à l'envoi.
 */
export interface PhotoIO {
  readText(path: string[]): Promise<string | null>;
  put(path: string[], data: Uint8Array, mime: string): Promise<void>;
  remove(path: string[]): Promise<void>;
  /** Renomme le dossier `path` (son contenu suit). Échoue si l'ancien manque ou si le nouveau nom est pris. */
  renameDir(path: string[], to: string): Promise<void>;
  /** Supprime le dossier `path` s'il est vide ; ne fait rien s'il contient encore quelque chose ou n'existe pas. */
  removeDirIfEmpty(path: string[]): Promise<void>;
}

export function makeBackend(io: RemoteIO): SyncBackend {
  const find = async (name: string) => (await io.list()).find((f) => f.name === name);
  return {
    list: async () => (await io.list()).map((f) => ({ name: f.name, modified: f.modified, size: f.size })),
    async read(name) {
      const f = await find(name);
      if (!f) throw new RemoteError('api', `${name} introuvable`);
      return io.download(f);
    },
    async write(name, data, mime) {
      await io.put(name, data.slice().buffer as ArrayBuffer, mime, await find(name));
    },
    async remove(name) {
      const f = await find(name);
      if (f) await io.remove(f);
    },
  };
}

/** Accès temporaire délivré par notre serveur pour les services OAuth (le jeton de renouvellement n'en sort jamais). */
export function oauthAccess<A extends { accessToken: string; expiresAt: number }>(provider: 'drive' | 'onedrive') {
  let access: A | null = null;
  const label = PROVIDER_LABEL[provider];
  return {
    async get(): Promise<A> {
      if (access && access.expiresAt > Date.now()) return access;
      const r = await fetch(`/api/${provider}/token`, { method: 'POST' });
      if (r.status === 404) throw new RemoteError('not-connected');
      if (r.status === 410) throw new RemoteError('revoked', `L’accès ${label} a été retiré. Reconnectez votre compte.`);
      if (r.status === 503) throw new RemoteError('not-configured');
      if (!r.ok) throw new RemoteError('unavailable', `${label} est momentanément indisponible.`);
      access = (await r.json()) as A;
      return access;
    },
    forget: () => {
      access = null;
    },
    async status(): Promise<RemoteStatus> {
      const r = await fetch(`/api/${provider}`, { cache: 'no-store' });
      if (!r.ok) return { configured: false, connected: false, email: null };
      return r.json();
    },
  };
}
