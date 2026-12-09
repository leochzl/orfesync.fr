/** Adresses des autres apps (`.env.local` racine ; en production, `vars` de wrangler.jsonc). Repli = ports de dev. */
export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:6300';
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:6301';
export const ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL ?? 'http://localhost:6302';
