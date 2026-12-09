'use client';
import { exportBackup } from '@orfesync/sync';
import { useData } from '../data';
import { downloadBlob } from '../download';
import { today } from '../utils';

/** Sauvegarde manuelle : un fichier .orfe (toute la base de l'atelier) à garder où l'on veut. */
export async function exportEverything() {
  const { store, accountId, deviceId } = useData.getState();
  if (!store || !accountId) throw new Error('Base locale fermée');
  const bytes = await exportBackup(store, accountId, deviceId);
  downloadBlob(`orfesync-${today()}.orfe`, new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'application/octet-stream' }));
}
