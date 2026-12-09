import 'server-only';
import type { NextRequest } from 'next/server';

/**
 * Adresses publiques de l'app : NEXT_PUBLIC_APP_URL + APP_EXTRA_ORIGINS (séparées par des virgules,
 * ex. une adresse Tailscale HTTPS pour tester sur iPad). Chaque adresse doit aussi être déclarée
 * chez Google / Microsoft (URI de redirection).
 */
export function appOrigins(): string[] {
  return [process.env.NEXT_PUBLIC_APP_URL ?? '', ...(process.env.APP_EXTRA_ORIGINS ?? '').split(',')]
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/** Adresse par laquelle l'utilisatrice est arrivée, si elle fait partie de la liste ; sinon l'adresse principale.
 *  (Jamais une adresse arbitraire tirée des en-têtes : pas de redirection ouverte.) */
export function publicOrigin(req: NextRequest): string {
  const list = appOrigins();
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0]!.trim().toLowerCase();
  return list.find((o) => new URL(o).host.toLowerCase() === host) ?? list[0] ?? req.nextUrl.origin;
}
