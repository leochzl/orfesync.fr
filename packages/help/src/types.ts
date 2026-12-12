/** Centre d'aide OrfèSync — contenu partagé entre l'app (hors ligne) et le site (/aide). */

export type HelpCategoryId =
  | 'demarrer'
  | 'routines'
  | 'donnees'
  | 'atelier'
  | 'catalogue'
  | 'ventes'
  | 'compta'
  | 'administratif'
  | 'compte';

export interface HelpArticle {
  /** Identifiant d'URL, en minuscules avec tirets (ex. `faire-une-fonte`). Ne change plus une fois publié. */
  slug: string;
  /** Titre court, formulé comme l'action de la créatrice (« Faire une fonte »). */
  title: string;
  /** Une phrase : ce que l'article permet de faire. */
  summary: string;
  category: HelpCategoryId;
  /** Écrans de l'app où l'article est proposé dans l'aide contextuelle « ? » (préfixes de chemin, ex. `/achats`, `/compta`). */
  screens: string[];
  /** Mots que la créatrice pourrait taper dans la recherche (synonymes, termes métier). */
  keywords: string[];
  /** Temps de lecture estimé, en minutes. */
  minutes: number;
  /** Date de dernière vérification du contenu face à l'app (AAAA-MM-JJ). */
  updated: string;
  /** Ordre d'affichage dans sa catégorie (petit = en premier). */
  order: number;
  /**
   * Corps en Markdown. Conventions :
   * - titres de section en `##` (jamais `#`) ;
   * - étapes en liste numérotée ; libellés de boutons et d'écrans en **gras**, exactement comme dans l'app ;
   * - encadrés : `> **Astuce** — …`, `> **Important** — …`, `> **Bon à savoir** — …` ;
   * - lien vers un autre article : `[texte](aide:slug-de-l-article)`.
   */
  body: string;
}

export interface HelpCategory {
  id: HelpCategoryId;
  title: string;
  description: string;
  /** Nom d'icône lucide-react (résolu par chaque app). */
  icon: string;
}

export interface ChangelogEntry {
  date: string; // AAAA-MM-JJ
  title: string;
  items: string[];
  /** Article d'aide associé (facultatif). */
  article?: string;
}
