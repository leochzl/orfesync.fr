import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Sites d'ateliers : tout est rendu à la demande (données par atelier), aucun cache incrémental.
export default defineCloudflareConfig({});
