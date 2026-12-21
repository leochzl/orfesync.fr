import 'server-only';

/**
 * Nom public d'une image envoyée vers la boutique ou le site : empreinte SHA-256 du contenu + extension.
 * JPEG pour les photos ; PNG et WebP pour les logos (transparence, docs/17_SITE_BOUTIQUE.md).
 */
export const PUBLIC_PHOTO_RE = /^[a-f0-9]{64}\.(jpg|png|webp)$/;
export type PublicExt = 'jpg' | 'png' | 'webp';
export const PUBLIC_MIME: Record<PublicExt, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const publicPhotoKey = (sha256: string, ext: PublicExt = 'jpg') => `pub/eshop/${sha256}.${ext}`;

/** Format réel d'après les premiers octets (jamais d'après ce qu'annonce le client). */
export function sniffImage(b: Uint8Array): PublicExt | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
  return null;
}
