/**
 * Contrat d'un thème (docs/17_SITE_BOUTIQUE.md §7). Un thème ne fait QUE de l'affichage : il reçoit des vues
 * préparées par le cœur (`views.ts`) et s'appuie sur les composants techniques du cœur (panier, formulaire,
 * images) pour toute interaction. Aucune donnée d'atelier dans un thème : tout vient de `site.content` et du catalogue.
 */
import type { ComponentType, ReactNode } from 'react';
import type { LegalPage, TextBlock } from '@orfesync/site-kit';
import type { CollectionView, NavLink, ProductCard, ProductDetail, SiteView } from './views';

/** Mention « Propulsé par » des sites (lien provisoire vers l'agence, en attendant la page dédiée d'OrfèSync). */
export const POWERED_BY = { name: 'OrfèSync', href: 'https://soboweb.agency' } as const;

export interface ThemeTokens {
  colors: Record<string, string>;
  /** Familles CSS par rôle (variables posées par le thème). */
  fonts: { heading: string; body: string; ui: string };
}

export interface LayoutProps { site: SiteView; children: ReactNode }
export interface HomeProps {
  site: SiteView;
  intro: TextBlock[];
  featured: { title: string; href: string; products: ProductCard[]; collection?: CollectionView };
  collections: CollectionView[];
}
export interface ShopProps {
  site: SiteView;
  title: string;
  intro: TextBlock[];
  /** Filtres : « Tout » puis chaque catégorie utilisée. */
  filters: (NavLink & { active: boolean })[];
  products: ProductCard[];
  collections: CollectionView[];
}
export interface ProductProps { site: SiteView; product: ProductDetail }
export interface CollectionProps { site: SiteView; collection: CollectionView }
export interface ArchivesProps { site: SiteView; collections: CollectionView[] }
export interface AboutProps { site: SiteView; title: string; lead?: string; blocks: TextBlock[] }
export interface ContactProps { site: SiteView; title: string; blocks: TextBlock[] }
export interface CartProps { site: SiteView }
export interface LegalProps { site: SiteView; page: LegalPage; /** Avertissement « texte type », montré en aperçu seulement. */ disclaimer?: string }
export interface ThankYouProps { site: SiteView; number?: number }
export interface StatusProps { site: SiteView; kind: 'soon' | 'paused' | 'notfound'; /** Page entière (sans en-tête ni pied du site) ou bloc dans la mise en page. */ standalone?: boolean }

export interface Theme {
  id: string;
  name: string;
  tokens: ThemeTokens;
  /** Classes à poser sur <html> (variables de polices). */
  htmlClassName: string;
  Layout: ComponentType<LayoutProps>;
  Home: ComponentType<HomeProps>;
  Shop: ComponentType<ShopProps>;
  Product: ComponentType<ProductProps>;
  Collection: ComponentType<CollectionProps>;
  Archives: ComponentType<ArchivesProps>;
  About: ComponentType<AboutProps>;
  Contact: ComponentType<ContactProps>;
  Cart: ComponentType<CartProps>;
  Legal: ComponentType<LegalProps>;
  ThankYou: ComponentType<ThankYouProps>;
  /** Pages d'état, rendues sans la navigation du site : bientôt en ligne, fermé, introuvable. */
  Status: ComponentType<StatusProps>;
}
