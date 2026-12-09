/**
 * Format de fichier `.orfe` (docs/2_ARCHITECTURE.md §5.2) :
 *   magic "ORFE" (4 o) | version u8 | flags u8 (bit 0 = gzip) | longueur d'en-tête u32 BE | en-tête JSON UTF-8 | corps
 * Corps = JSON du snapshot, compressé gzip si le drapeau est levé.
 */
export interface SnapshotLike {
  schemaVersion: number;
  tables: Record<string, unknown[] | undefined>;
}

export interface OrfeHeader {
  format: 'orfesync';
  schemaVersion: number;
  accountId: string;
  deviceId: string;
  hlc: string;
  createdAt: string;
}

const MAGIC = [0x4f, 0x52, 0x46, 0x45]; // ORFE
const VERSION = 1;
const FLAG_GZIP = 1;

export class FormatError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'FormatError';
  }
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data.slice().buffer as ArrayBuffer]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function pack(snapshot: SnapshotLike, header: Omit<OrfeHeader, 'format' | 'schemaVersion'>, gzip = true): Promise<Uint8Array> {
  const h = new TextEncoder().encode(JSON.stringify({ format: 'orfesync', schemaVersion: snapshot.schemaVersion, ...header } satisfies OrfeHeader));
  let body: Uint8Array = new TextEncoder().encode(JSON.stringify(snapshot));
  if (gzip) body = await pipe(body, new CompressionStream('gzip'));
  const out = new Uint8Array(10 + h.length + body.length);
  out.set(MAGIC, 0);
  out[4] = VERSION;
  out[5] = gzip ? FLAG_GZIP : 0;
  new DataView(out.buffer).setUint32(6, h.length);
  out.set(h, 10);
  out.set(body, 10 + h.length);
  return out;
}

export function readHeader(bytes: Uint8Array): OrfeHeader {
  if (bytes.length < 10 || MAGIC.some((b, i) => bytes[i] !== b)) throw new FormatError('Ce fichier n’est pas une sauvegarde OrfèSync.');
  if (bytes[4]! > VERSION) throw new FormatError('Sauvegarde créée par une version plus récente d’OrfèSync : mettez l’application à jour.');
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(6);
  if (10 + len > bytes.length) throw new FormatError('Sauvegarde tronquée.');
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(10, 10 + len))) as OrfeHeader;
  } catch {
    throw new FormatError('En-tête de sauvegarde illisible.');
  }
}

export async function unpack(bytes: Uint8Array): Promise<{ header: OrfeHeader; snapshot: SnapshotLike }> {
  const header = readHeader(bytes);
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(6);
  let body = bytes.subarray(10 + len);
  try {
    if (bytes[5]! & FLAG_GZIP) body = await pipe(body, new DecompressionStream('gzip'));
    return { header, snapshot: JSON.parse(new TextDecoder().decode(body)) as SnapshotLike };
  } catch {
    throw new FormatError('Sauvegarde endommagée.');
  }
}
