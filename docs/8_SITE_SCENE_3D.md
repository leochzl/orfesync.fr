# OrfèSync — Site orfesync.fr et scène 3D de l'atelier

> Version 0.1 — 2026-12-09 · `apps/web`, port 6300. Moteur repris de `orthosync.fr/apps/web/src/components/three/desk-scene.ts` et `screens.ts`.
> Statut : **à valider par Léo** (palette, liste d'objets). Construite en phase 7.

## 1. Pages

| Route | Contenu | Reprise |
|---|---|---|
| `/` | Héros + **scène 3D au scroll** (parcours de l'atelier), argument « Votre livre de police se remplit tout seul », tarifs, FAQ, CTA essai | Structure OrthoSync (`home/journey.tsx`, `scene-frame.tsx`) |
| `/fonctionnalites/[slug]` | Une page par station (achat, fonte, fabrication, prix, scan, confiés, livre de police) avec la scène en mode station | OrthoSync `18_SOUS_PAGES` |
| `/tarifs` | 9 €/mois, 90 €/an, essai gratuit | |
| `/vos-donnees` | Les trois lieux de stockage | |
| `/aide`, `/aide/[slug]`, `/aide/nouveautes` | Centre d'aide partagé (`packages/help`) | OrthoSync |
| `/ressources` (+ `/categorie/[c]`, `/page/[n]`, `/[slug]`, `rss.xml`) | Guides pour créateurs de bijoux (ex-`/blog`, voir §8) | OrthoSync `/ressources` |
| `/catalogue-de-depot` | Catalogue de dépôt (`15_CATALOGUE_DEPOT.md` §8.5) : maquette HTML/CSS (atelier fictif « Atelier des Lices », boutique « Maison Garance », photos CC0 `public/demo/`), catalogue public, page de gestion, e-mail à 2 boutons + QR, fiche d'accès, « jamais vos coûts », lien `/boutiques` | nouveau |
| `/logiciel-gestion-atelier-bijoux` | Page d'atterrissage SEO : OrfèSync en une page, liens vers les 9 fonctionnalités et les guides | nouveau |
| `/a/[atelier]` | **Vitrine publique** de chaque atelier (publication) | nouveau |
| `/contact`, `/cgu`, `/cgv`, `/confidentialite`, `/mentions-legales` | | OrthoSync, textes réécrits |

## 2. Ce qu'on garde du moteur

Tout le moteur de `desk-scene.ts` : stations de caméra pilotées par le scroll (`setProgress`, `knots`, interpolation sinus, petite pose sur chaque station), mode station orbitant (`setStation`), **moments** animés rejoués à l'envers en remontant (`setMoment`, `leave: 'reverse' | 'oneshot'`), matériaux toon à rampe 2 tons, contours fins (`EdgesGeometry`), ombres de contact (plans dégradés), cadrage automatique des ombres (`fitShadow`), carte d'ombres recalculée seulement si un objet bouge, rendu à la demande (`dirty`), qualité adaptative (DPR à la baisse), **GPU logiciel** détecté (pas d'antialias, caméra immobile), tablettes allégées (ombres 1024), `prefers-reduced-motion` (moments sautés à l'état final), pré-construction des moments pendant les temps morts (`requestIdleCallback`), API `start/stop/resize/setClip/setPointer/dispose`.

`screens.ts` : écrans dessinés en canvas 2D (portable et téléphone), redessinés en temps mort ; on refait les dessins.

On refait : **les objets, les écrans, la palette, les stations, les moments**.

## 3. Style

- Même rendu bicolore : objets blancs en toon, **lumière ambiante grenat** (les ombres deviennent grenat), soleil blanc rasant, contours fins encre.
- Palette scène : `grenat #8a2a35`, `grenatDeep #5a1820`, `ink #2a1418`, `paper #ffffff`, `bench #f6f1ea` (blanc cassé chaud : l'établi n'est **pas** un bois réaliste), `cream #efe6da`, **`gold #d9a441` réservé à la lueur du métal en fusion** et aux étincelles.
- Fond et brouillard : `bench`.

## 4. Objets de l'atelier

| Objet | Construction (primitives) | Station |
|---|---|---|
| Établi de bijoutier + cheville en bois échancrée + peau tendue dessous | Box arrondies, `ExtrudeGeometry` pour l'échancrure, peau = plan courbé (`ParametricGeometry`) | 0, 4 |
| Chalumeau, creuset, lingotière, bloc de brasure | Cylindres, `LatheGeometry` (creuset), box | 2 |
| Laminoir à manivelle (lingot posé sur l'établi, ressort en plaque posée devant) | Box, cylindres | 3 |
| Triboulet (cône) + bague + maillet | `ConeGeometry`, `TorusGeometry`, cylindres | 4 |
| Scie de bijoutier, cisaille, pinces, limes au mur | Tubes, box fines, panneau mural | 4 |
| Balance de précision à affichage | Box arrondie + écran canvas (poids) | 1 |
| Bocal de vieux bijoux | `LatheGeometry` transparent léger (toon, opacité) + petits tores/chaînes | 1 |
| Plateau de bijoux finis + étiquettes QR | Plateau, bijoux simples, étiquettes = plans texturés | 5 |
| Registre relié « Livre de police » + poinçon de maître | Box (couverture, pages), cylindre (poinçon) | 7 |
| Boîte de dépôt kraft + bon | Box (couleur `cream`), plan papier | 6 |
| Coin photo : fond papier courbé sur planchette, présentoir, bague « Lices » (argent, grenat) | `ParametricGeometry` (fond), box, tore, octaèdre | 11 |
| Portable (Ma journée), téléphone (scan, caisse), lampe d'établi, plante | Repris d'OrthoSync, adaptés | 0, 3, 5 |

## 5. Stations et moments

| # | Station (caméra) | Moment animé | Écran affiché |
|---|---|---|---|
| 0 | Vue d'ensemble de l'atelier | La lampe s'allume, légère poussière dans le faisceau | Portable : Ma journée |
| 1 | Bocal de vieux bijoux | Quelques bijoux glissent du bocal sur la balance ; le poids s'affiche | Téléphone : achat à un particulier |
| 2 | Creuset et chalumeau | Flamme ; métal gris → rouge orangé lumineux, étincelles, coulée dans la lingotière, refroidit en lingot argenté | Téléphone : Fonte n° 12, entrée, sortie, perte au feu |
| 3 | Laminoir | Lingot pris sur l'établi, manivelle tourne, plaque aplatie posée devant | Portable : lot de fabrication |
| 4 | Triboulet et scie | Bague descend sur le triboulet, deux coups de maillet ; la scie coupe, chutes sur la peau | Portable : coût de revient et prix au cours |
| 5 | Plateau et téléphone | Téléphone au-dessus du plateau, rayon qui balaie les QR, chaque pièce se coche | Téléphone : inventaire de retour de dépôt |
| 6 | Boîte de dépôt | Bijoux rangés, couvercle fermé, bon posé dessus | Portable : dépôt chez une boutique |
| 7 | Livre de police | Registre s'ouvre, une ligne s'écrit, le poinçon frappe la page | Portable : livre de police |
| 11 | Coin photo (sur le parcours : entre 4 et 5) | Le téléphone se lève et vient tout près de la bague : 2 prises (trois-quarts, gros plan), éclair à chaque déclenchement, la photo arrive dans la grille de l'écran ; puis il se repose, 2 photos à l'écran. **`leave: 'hold'`** (comme le scan, station 5) : en remontant rien ne bouge ; remis à zéro d'un coup une fois l'objet hors champ (ou 3 stations plus haut), rejoué à la descente. L'écran du téléphone suit le moment qui le tient (photo ou scan), pas la station la plus proche | Téléphone : fiche du modèle, grille de photos (redessinée à chaque prise) ; portable : boutique en ligne |
| 8 | Vue de dessus | Tout l'atelier au repos | — |

`type Moment = 'lamp' | 'weigh' | 'melt' | 'roll' | 'ring' | 'photo' | 'scan' | 'box' | 'registry'`.

Parcours de l'accueil (`PATH`) : stations 0, 1, 2, 3, 4, **11**, 5, 6, 7, 8 ; knots `[0, 0.16, 0.25, 0.34, 0.43, 0.53, 0.63, 0.72, 0.81, 0.95]` (repris par `KNOTS` dans `home/journey.tsx`, section `1100svh`, 8 panneaux). Les règles « station dépassée » comparent le **rang sur le parcours**, pas le numéro de station.

Modes de sortie d'un moment : `reverse` (rejoué à l'envers en remontant avant sa station), `oneshot` (remis à zéro hors champ), `keep` (joué une fois quand on le regarde, puis figé dans son état final ; survolé sans être vu, il attend).

## 6. Contraintes

- Flamme et étincelles en **sprites additifs** (`SpriteMaterial`, `AdditiveBlending`), nombre limité (≤ 40 étincelles, ≤ 12 sur tablette, 0 en GPU logiciel).
- Couleur du métal en fusion : interpolation `paper → gold → #ff7a2e` puis refroidissement vers `#d8dbe0` ; seule exception au bicolore.
- **Aucune animation en boucle quand la caméra ne bouge pas**, sauf la flamme quand on est à sa station 2.
- `prefers-reduced-motion` : tout s'arrête, moments à l'état final, défilement sans interpolation.
- Textures d'écrans dessinées pendant les temps morts.
- Écrans : **vraies données d'exemple cohérentes** d'un atelier fictif (`apps/web/src/demo-atelier.ts` : « Atelier des Lices, Rennes » par exemple — nom à valider), jamais Capobianco sans son accord. Les mêmes données servent aux captures des pages fonctionnalités.
- Budget : JS de la scène ≤ 180 Ko gzip (three tree-shaké compris), 60 i/s sur MacBook Air M1, ≥ 30 i/s sur iPad 9e gén.

## 7. Vitrine `/a/[atelier]`

Page sobre aux couleurs neutres (la marque de l'atelier, pas celle d'OrfèSync) : nom, présentation, photos des modèles choisis par collection, prix public (option), **points de vente actifs** (boutiques en dépôt en cours, salons à venir), formulaire « Demande de sur-mesure » (Turnstile, envoyé par e-mail à l'atelier, rien stocké hors file d'envoi), lien Instagram / e-shop. Petit « Propulsé par OrfèSync » en pied. ISR, revalidée à chaque publication.

## 8. Ressources et référencement (2026-12-15)

- **Rubrique Ressources** (`/ressources`) : remplace `/blog`. Articles Markdown dans `apps/web/content/ressources/<slug>.md` (en-tête `title`, `description`, `date`, `updated`, `category`, `keywords`), embarqués au build par `scripts/gen-content.mjs`. Une `date` future = article programmé (invisible en production jusqu'au rebuild du jour J).
- **Catégories** (`src/content.ts`) : Métaux précieux · Prix & fabrication · Vendre ses bijoux · Gestion & statut. Filtres = liens indexables `/ressources/categorie/<slug>` ; pagination `/ressources/page/<n>` (12 par page).
- **Fiche article** : fil d'Ariane, catégorie, date de publication et de mise à jour, temps de lecture, sommaire (H2), encadré de prudence, CTA vers la fonctionnalité liée (`features.ts` → `articles`, 1er de la liste = article principal) ou l'essai, article précédent/suivant, 3 articles liés, image OG par article (`/ressources/<slug>/og.png`).
- **Rédaction** : 900 à 1 600 mots, un H1 (titre), H2/H3, encadré daté « à vérifier auprès de… » (bureau de garantie, douane, URSSAF, impôts, expert-comptable, assureur), aucun chiffre réglementaire non vérifié, aucun concurrent, exemples d'ateliers fictifs ; FAQ finale `## Questions fréquentes` (→ JSON-LD FAQPage) ; 3 à 5 liens internes.
- **SEO technique** : canonique et Open Graph par page (`pageMeta`), JSON-LD `BlogPosting` + `BreadcrumbList` + `FAQPage` sur les articles, `CollectionPage`/`ItemList` sur les listes, graphe `Organization`/`WebSite`/`SoftwareApplication` dans le layout ; sitemap (articles avec image, catégories), RSS `/ressources/rss.xml`, `llms.txt`.
- **Redirections 301** (`next.config.ts`) : `/blog` → `/ressources` ; `/blog/tenir-son-livre-de-police` → `/ressources/livre-de-police-bijoutier` ; `/blog/depot-vente-bijouterie-s-organiser` → `/ressources/depot-vente-bijoux-boutique` ; `/blog/*` → `/ressources/*`.
- Les slugs des pages `/fonctionnalites/*` sont inchangés.
- `/catalogue-de-depot` : liée depuis `/fonctionnalites/confies-portail` (encadré « À voir aussi », champ `seeAlso` de `features.ts`), `/logiciel-gestion-atelier-bijoux`, l'article `depot-vente-bijoux-boutique` et le pied de page ; dans le sitemap. Remplacer la maquette par une capture réelle quand le catalogue sera testé.
