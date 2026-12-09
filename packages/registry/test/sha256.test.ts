import { describe, expect, it } from 'vitest';
import { canonicalJson, sha256Hex, sha256HexBytes, utf8Bytes } from '../src';

/** Référence : Web Crypto (asynchrone, disponible dans Node et le navigateur) — utilisée seulement dans les tests. */
async function ref(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('sha256Hex', () => {
  it('chaîne vide', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
  it('« abc » (vecteur FIPS 180-2)', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('message de 448 bits (deux blocs)', () => {
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });
  it('chaîne accentuée encodée en UTF-8', () => {
    expect(sha256Hex('Bijou en or ancien — 750‰ éàç')).toBe('4d74ec28b0f68c867c01f9f7c469d46de2463ddcfc1514ef33131b992e6ffa6d');
  });
  it('un million de « a »', () => {
    expect(sha256Hex('a'.repeat(1_000_000))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });
  it('identique à Web Crypto pour toutes les longueurs autour des limites de bloc', async () => {
    for (let n = 0; n <= 200; n++) {
      const s = 'é'.repeat(n % 7) + 'x'.repeat(n);
      expect(sha256Hex(s)).toBe(await ref(s));
    }
  });
  it('emoji (paire de substitution) et substitut isolé comme TextEncoder', async () => {
    expect(sha256Hex('💍 bague')).toBe(await ref('💍 bague'));
    for (const s of ['a\uD800', '\uD800b', '\uDC00', 'x\uD83Dy']) {
      expect([...utf8Bytes(s)]).toEqual([...new TextEncoder().encode(s)]);
    }
  });
  it('sha256HexBytes sur des octets bruts', () => {
    expect(sha256HexBytes(new Uint8Array([0x61, 0x62, 0x63]))).toBe(sha256Hex('abc'));
  });
});

describe('canonicalJson', () => {
  it('trie les clés récursivement et omet undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: undefined }], c: 'é' }, u: undefined })).toBe(
      '{"a":{"c":"é","d":[3,{"z":1}]},"b":1}',
    );
  });
  it('même résultat quel que soit l’ordre d’insertion', () => {
    expect(canonicalJson({ x: 1, y: 2 })).toBe(canonicalJson({ y: 2, x: 1 }));
  });
  it('tableaux : undefined → null ; primitives ; toJSON', () => {
    expect(canonicalJson([undefined, null, true, 'a"b'])).toBe('[null,null,true,"a\\"b"]');
    expect(canonicalJson(new Date('2026-01-02T03:04:05.000Z'))).toBe('"2026-01-02T03:04:05.000Z"');
    expect(canonicalJson({ f: () => 1 })).toBe('{}');
  });
  it('refuse les valeurs non sérialisables', () => {
    expect(() => canonicalJson(undefined)).toThrow();
    expect(() => canonicalJson(Number.NaN)).toThrow(/non fini/);
    expect(() => canonicalJson({ a: Infinity })).toThrow();
    expect(() => canonicalJson(10n)).toThrow(/bigint/);
  });
});
