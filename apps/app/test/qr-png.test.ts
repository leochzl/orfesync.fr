import { describe, expect, it } from 'vitest';
import { qrPng } from '@/server/qr-png';

async function inflate(data: Uint8Array) {
  const s = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

describe('qrPng', () => {
  it('PNG valide : signature, dimensions, pixels noirs et blancs', async () => {
    const png = await qrPng('https://app.orfesync.fr/depot/exemple-de-jeton-assez-long', 4, 2);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const v = new DataView(png.buffer, png.byteOffset);
    const w = v.getUint32(16);
    expect(v.getUint32(20)).toBe(w);
    expect(w % 4).toBe(0);
    const idatLen = v.getUint32(33);
    expect(String.fromCharCode(...png.subarray(37, 41))).toBe('IDAT');
    const raw = await inflate(png.subarray(41, 41 + idatLen));
    expect(raw.length).toBe(w * (w + 1));
    expect(raw[1]).toBe(255); // marge blanche
    expect(raw.includes(0)).toBe(true);
    expect(String.fromCharCode(...png.subarray(png.length - 8, png.length - 4))).toBe('IEND');
  });
});
