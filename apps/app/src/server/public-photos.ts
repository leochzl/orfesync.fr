import 'server-only';

/** Nom public d'une photo envoyée vers la boutique : empreinte SHA-256 du JPEG. */
export const PUBLIC_PHOTO_RE = /^[a-f0-9]{64}\.jpg$/;
export const publicPhotoKey = (sha256: string) => `pub/eshop/${sha256}.jpg`;
