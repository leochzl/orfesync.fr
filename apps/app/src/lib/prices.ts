'use client';
import { useEffect, useMemo, useState } from 'react';
import type { MetalPrice, PreciousMetal } from '@orfesync/metals';
import { useWorkshop } from './hooks';

type Row = { metal: PreciousMetal; date: string; pricePerGramCents: number; source: string; previousCents?: number };
const KEY = 'ofs-metal-prices';

/**
 * Cours des métaux (centimes / g de fin) : derniers cours du serveur, gardés en cache pour le hors-ligne,
 * complétés ou remplacés par la saisie manuelle de l'atelier (Réglages › Mes prix) quand elle est plus récente.
 */
export function useMetalPrices(): { prices: MetalPrice[]; byMetal: Partial<Record<PreciousMetal, Row>> } {
  const w = useWorkshop();
  const [rows, setRows] = useState<Row[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Row[]; } catch { return []; }
  });
  useEffect(() => {
    if (!navigator.onLine) return;
    void fetch('/api/metal-prices', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { prices?: Row[] } | null) => {
        if (!j?.prices?.length) return;
        setRows(j.prices);
        localStorage.setItem(KEY, JSON.stringify(j.prices));
      })
      .catch(() => {});
  }, []);
  return useMemo(() => {
    const byMetal: Partial<Record<PreciousMetal, Row>> = {};
    for (const r of rows) byMetal[r.metal] = r;
    for (const [metal, m] of Object.entries(w.manualPrices ?? {}) as [PreciousMetal, { pricePerGramCents: number; date: string }][]) {
      if (!m) continue;
      const cur = byMetal[metal];
      if (!cur || m.date >= cur.date) byMetal[metal] = { metal, date: m.date, pricePerGramCents: m.pricePerGramCents, source: 'saisie manuelle' };
    }
    const prices = Object.values(byMetal).map((r) => ({ metal: r!.metal, date: r!.date, pricePerGramCents: r!.pricePerGramCents, source: r!.source }));
    return { prices, byMetal };
  }, [rows, w.manualPrices]);
}
