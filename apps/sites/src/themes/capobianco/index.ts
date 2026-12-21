/**
 * Thème `capobianco` : noir, blanc, crème ; sections noires pleine largeur ; Garamond pour le texte, didone pour les
 * titres, grotesque en capitales espacées pour la navigation ; photographie plein cadre. Thème par défaut : il ne
 * contient AUCUNE donnée d'atelier (logo, textes, photos viennent du contenu publié).
 */
import './theme.css';
import type { Theme } from '@/core/theme';
import { fontVariables } from './fonts';
import { Layout } from './Layout';
import { Home } from './Home';
import { Archives, Collection, Shop } from './Shop';
import { Product } from './Product';
import { About, Contact, Legal, Status, ThankYou } from './Editorial';
import { Cart } from './Cart';

export const capobianco: Theme = {
  id: 'capobianco',
  name: 'Capobianco',
  tokens: {
    colors: { ink: '#0b0b0a', paper: '#ffffff', cream: '#fdf8e3', stone: '#8a877d', line: '#d9d5c7' },
    fonts: { heading: 'Bodoni Moda', body: 'EB Garamond', ui: 'Familjen Grotesk' },
  },
  htmlClassName: fontVariables,
  Layout, Home, Shop, Product, Collection, Archives, About, Contact, Cart, Legal, ThankYou, Status,
};
