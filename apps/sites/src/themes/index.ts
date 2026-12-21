/** Registre des thèmes. Thème inconnu → `capobianco`, thème par défaut (docs/17_SITE_BOUTIQUE.md §7). */
import type { Theme } from '@/core/theme';
import { capobianco } from './capobianco';

export const themes: Record<string, Theme> = { capobianco };
export const DEFAULT_THEME = 'capobianco';

export function getTheme(id: string | null | undefined): Theme {
  return (id && themes[id]) || themes[DEFAULT_THEME]!;
}
