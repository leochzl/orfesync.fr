/** UUIDv7 : 48 bits de timestamp ms + aléa. Triable chronologiquement, généré hors-ligne. */
export function uuidv7(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const ts = Date.now();
  b[0] = Math.floor(ts / 2 ** 40) & 255;
  b[1] = Math.floor(ts / 2 ** 32) & 255;
  b[2] = (ts >>> 24) & 255;
  b[3] = (ts >>> 16) & 255;
  b[4] = (ts >>> 8) & 255;
  b[5] = ts & 255;
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
