/** Téléchargement d'un fichier généré sur l'appareil (CSV, ZIP…). */
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const downloadText = (name: string, text: string, type = 'text/csv;charset=utf-8') => downloadBlob(name, new Blob([text], { type }));
