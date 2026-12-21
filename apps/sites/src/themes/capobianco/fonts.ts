/**
 * Polices libres du thème (équivalents de la direction artistique d'origine, dont les polices sont sous licence) :
 * - texte : EB Garamond (Garamond d'après Egenolff-Berner) ;
 * - titres : Cormorant (garalde de titrage, empattements calligraphiques : la plus proche d'Orpheus et du logo) ;
 * - navigation, étiquettes : Familjen Grotesk, en capitales espacées.
 * Remplacées par les fichiers de l'atelier s'il en fournit (`content.brand.fonts`).
 */
import { Cormorant, EB_Garamond, Familjen_Grotesk } from 'next/font/google';

export const body = EB_Garamond({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--cap-font-body', display: 'swap' });
export const heading = Cormorant({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--cap-font-heading', display: 'swap' });
export const ui = Familjen_Grotesk({ subsets: ['latin'], variable: '--cap-font-ui', display: 'swap' });

export const fontVariables = `${body.variable} ${heading.variable} ${ui.variable}`;
