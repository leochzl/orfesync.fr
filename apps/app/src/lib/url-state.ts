'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Filtres, tri et onglet gardés dans l'adresse (docs/13_ERGONOMIE.md §2) : retour arrière, lien partagé et favori
 * retrouvent la même vue. `router.replace` : pas d'entrée d'historique à chaque clic. Page sous <Suspense>.
 *
 * Plusieurs changements dans le même tour (« Effacer les filtres » qui remet 3 paramètres à zéro) ne s'écrasent pas :
 * chaque écriture part de la dernière adresse demandée (`pending`), pas de `location.search` qui n'est pas encore à jour.
 */
let pending: { path: string; qs: string } | null = null;

function useReplaceParams() {
  const router = useRouter();
  const path = usePathname();
  return useCallback((patch: Record<string, string | null | undefined>) => {
    const base = pending?.path === path ? pending.qs : window.location.search;
    const p = new URLSearchParams(base);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const qs = p.toString();
    pending = { path, qs };
    queueMicrotask(() => { if (pending?.qs === qs) pending = null; });
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [router, path]);
}

/**
 *   const [statut, setStatut] = useUrlParam('statut', 'stock');
 * La valeur par défaut n'est jamais écrite dans l'URL. Type union : `useUrlParam<'a' | 'b'>('k', 'a')`.
 */
export function useUrlParam<T extends string = string>(key: string, fallback: NoInfer<T>): [T, (v: T | '') => void] {
  const value = (useSearchParams().get(key) ?? fallback) as T;
  const replace = useReplaceParams();
  const set = useCallback((v: T | '') => replace({ [key]: v && v !== fallback ? v : null }), [replace, key, fallback]);
  return [value, set];
}

/** Change plusieurs paramètres d'un coup ; valeur vide = paramètre retiré. */
export function useSetUrlParams(): (patch: Record<string, string | null | undefined>) => void {
  return useReplaceParams();
}

const listKey = (path: string) => `ofs:list:${path}`;

/** À appeler dans une liste : mémorise sa vue (filtres, tri) pour l'onglet du navigateur. Rien ne sort de l'appareil. */
export function useRememberList(path: string) {
  const params = useSearchParams();
  const p = new URLSearchParams(params.toString());
  p.delete('nouveau'); // une fenêtre de création ne se rouvre pas au retour
  const qs = p.toString();
  useEffect(() => {
    try { sessionStorage.setItem(listKey(path), qs); } catch { /* navigation privée : retour à la liste nue */ }
  }, [path, qs]);
}

/** Adresse de retour vers une liste, avec la vue mémorisée par `useRememberList`. */
export function rememberedListHref(path: string): string {
  try {
    const qs = sessionStorage.getItem(listKey(path));
    return qs ? `${path}?${qs}` : path;
  } catch {
    return path;
  }
}

/** Même chose en hook (pour un lien construit dans la fiche) : `const href = useListHref('/confies')`. */
export function useListHref(path: string): string {
  const [href, setHref] = useState(path);
  useEffect(() => setHref(rememberedListHref(path)), [path]);
  return href;
}
