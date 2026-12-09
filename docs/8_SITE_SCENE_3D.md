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
| `/blog` | Articles (livre de police, confiés, prix au cours…) | OrthoSync |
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
| Laminoir à manivelle + bobine de fil d'argent | Box, cylindres, `TubeGeometry` (fil en spirale) | 3 |
| Triboulet (cône) + bague + maillet | `ConeGeometry`, `TorusGeometry`, cylindres | 4 |
| Scie de bijoutier, cisaille, pinces, limes au mur | Tubes, box fines, panneau mural | 4 |
| Balance de précision à affichage | Box arrondie + écran canvas (poids) | 1 |
| Bocal de vieux bijoux | `LatheGeometry` transparent léger (toon, opacité) + petits tores/chaînes | 1 |
| Plateau de bijoux finis + étiquettes QR | Plateau, bijoux simples, étiquettes = plans texturés | 5 |
| Registre relié « Livre de police » + poinçon de maître | Box (couverture, pages), cylindre (poinçon) | 7 |
| Boîte de dépôt kraft + bon | Box (couleur `cream`), plan papier | 6 |
| Portable (Ma journée), téléphone (scan, caisse), lampe d'établi, plante | Repris d'OrthoSync, adaptés | 0, 3, 5 |

## 5. Stations et moments

| # | Station (caméra) | Moment animé | Écran affiché |
|---|---|---|---|
| 0 | Vue d'ensemble de l'atelier | La lampe s'allume, légère poussière dans le faisceau | Portable : Ma journée |
| 1 | Bocal de vieux bijoux | Quelques bijoux glissent du bocal sur la balance ; le poids s'affiche | Téléphone : achat à un particulier |
| 2 | Creuset et chalumeau | Flamme ; métal gris → rouge orangé lumineux, étincelles, coulée dans la lingotière, refroidit en lingot argenté | Téléphone : Fonte n° 12, entrée, sortie, perte au feu |
| 3 | Laminoir et fil | Manivelle tourne, lingot aplati ; fil se déroule et se torsade en spirale | Portable : lot de fabrication |
| 4 | Triboulet et scie | Bague descend sur le triboulet, deux coups de maillet ; la scie coupe, chutes sur la peau | Portable : coût de revient et prix au cours |
| 5 | Plateau et téléphone | Téléphone au-dessus du plateau, rayon qui balaie les QR, chaque pièce se coche | Téléphone : inventaire de retour de dépôt |
| 6 | Boîte de dépôt | Bijoux rangés, couvercle fermé, bon posé dessus | Portable : dépôt chez une boutique |
| 7 | Livre de police | Registre s'ouvre, une ligne s'écrit, le poinçon frappe la page | Portable : livre de police |
| 8 | Vue de dessus | Tout l'atelier au repos | — |

`type Moment = 'lamp' | 'weigh' | 'melt' | 'roll' | 'ring' | 'scan' | 'box' | 'registry'`.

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
