'use client';
import { useEffect, useMemo, useState } from 'react';
import type { MetalPrice, PreciousMetal } from '@orfesync/metals';
import { useWorkshop } from './hooks';
import { effectivePrices, type PriceRow } from './domain/metal-prices';

const KEY = 'ofs-metal-prices';

/**
 * Cours des métaux (centimes / g de fin) : derniers cours du serveur, gardés en cache pour le hors-ligne,
 * complétés ou remplacés par la saisie manuelle de l'atelier (Réglages › Mes prix › Cours des métaux).
 * Règle de choix : `effectivePrices` (le plus récent l'emporte ; à date égale, la saisie manuelle).
 */
export function useMetalPrices(): {
  prices: MetalPrice[];
  byMetal: Partial<Record<PreciousMetal, PriceRow>>;
  /** Cours automatiques seuls (dernier reçu du serveur, même hors connexion). */
  automatic: Partial<Record<PreciousMetal, PriceRow>>;
} {
  const w = useWorkshop();
  const [rows, setRows] = useState<PriceRow[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as PriceRow[]; } catch { return []; }
  });
  useEffect(() => {
    if (!navigator.onLine) return;
    void fetch('/api/metal-prices', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { prices?: PriceRow[] } | null) => {
        if (!j?.prices?.length) return;
        setRows(j.prices);
        localStorage.setItem(KEY, JSON.stringify(j.prices));
      })
      .catch(() => {});
  }, []);
  return useMemo(() => {
    const automatic: Partial<Record<PreciousMetal, PriceRow>> = {};
    for (const r of rows) automatic[r.metal] = r;
    const byMetal = effectivePrices(rows, w.manualPrices);
    const prices = Object.values(byMetal).map((r) => ({ metal: r!.metal, date: r!.date, pricePerGramCents: r!.pricePerGramCents, source: r!.source }));
    return { prices, byMetal, automatic };
  }, [rows, w.manualPrices]);
}
