'use client';
/** Réglages propres à CET appareil (hors base de l'atelier, hors synchro) : mode de synchro, identifiants Nextcloud… */
const P = 'ofs-device:';
export async function getDeviceMeta<T>(key: string): Promise<T | undefined> {
  try {
    const v = localStorage.getItem(P + key);
    return v === null ? undefined : (JSON.parse(v) as T);
  } catch {
    return undefined;
  }
}
export async function setDeviceMeta(key: string, value: unknown): Promise<void> {
  if (value === undefined) localStorage.removeItem(P + key);
  else localStorage.setItem(P + key, JSON.stringify(value));
}
export async function deleteDeviceMeta(key: string): Promise<void> {
  localStorage.removeItem(P + key);
}
