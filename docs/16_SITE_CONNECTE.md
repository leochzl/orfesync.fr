# OrfèSync — Page « Site connecté » (création de site relié à l'atelier)

> Version 0.1 — 2026-12-15 · `apps/web`. Statut : **front livré, à valider par Léo** (réponses FAQ, points ouverts §7).
> Version de lecture (artefact partagé) : https://claude.ai/artifact/YAKVqJXdhdAvtJbrU4bEGP

> **Suite (2026-12-18)** : la plateforme des sites (rendu multi-sites, thèmes, Stripe Connect, domaines, commandes) est spécifiée dans `17_SITE_BOUTIQUE.md`.

## 1. Objet

OrfèSync vend, en plus de l'app (9 €/mois), un **service de création de sites** (vitrine ou boutique) **reliés à l'atelier** : catalogue, photos, prix et pièces disponibles viennent d'OrfèSync ; les commandes du site reviennent dans l'app. Sur devis.

Livré : encart sur l'accueil, page `/site-internet`, formulaire de devis envoyé par e-mail. **Non développé** : API de synchronisation, éditeur visuel dans l'app (annoncé « en préparation »).

Règles : aucun nom de concurrent ; atelier fictif « Atelier des Lices » ; aucun prix ni délai promis ; l'éditeur porte la mention « En préparation ».

## 2. Périmètre

| Élément | Statut | Fichier |
|---|---|---|
| Encart d'accueil après « Vendu en ligne, sorti du stock » | livré | `src/components/home/site-teaser.tsx` |
| Page `/site-internet` | livré | `app/(site)/site-internet/page.tsx` |
| Héros 3D épinglé | livré | `src/components/site/site-hero.tsx`, `src/components/three/site-scene.ts`, `site-screens.ts` |
| Offre, synchronisation, éditeur (aperçu), étapes | livré | `src/components/site/site-sections.tsx` |
| Formulaire de devis + e-mail | livré | `src/components/site/site-quote-form.tsx`, `src/site-quote.ts`, `app/api/devis/route.ts` |
| Footer « Création de site », sitemap, llms.txt | livré | `site-footer.tsx`, `app/sitemap.ts`, `src/llms.ts` |
| API de synchronisation | à construire avant la 1re livraison | `apps/app` |
| Éditeur visuel « Mon site » | **présenté comme inclus** (décision Léo 2026-12-15) ; à livrer avant le premier site | `apps/app` |

## 3. Encart d'accueil

Feuille grenat (`.sheet-garnet`), texte 5 colonnes à gauche, illustration HTML + SVG à droite (pas de WebGL de plus sur l'accueil). Annotation « nouveau · sur devis », titre « Un site à votre image, relié à votre atelier. », 3 puces, boutons « En savoir plus » (→ `/site-internet`) et « → demander un devis » (→ `/site-internet#devis`). Illustration : navigateur « atelierdeslices.fr » + carte « OrfèSync · Modèles », fil pointillé doré avec deux étincelles (sens inverses, `animateMotion`), badge de stock qui alterne « 2 en stock » / « 1 en stock ». Tout est coupé par `prefers-reduced-motion`.

## 4. Page `/site-internet`

| # | Section | Contenu |
|---|---|---|
| 1 | Héros 3D | piste 540 svh (marge basse -100 svh, 3,4 écrans pour les 3 légendes, progression lissée), cadre sticky 100 svh ; la suite de la page monte par-dessus en rideau et la scène ne se décroche qu’une fois recouverte, la 3e légende remonte et s’efface pendant ce temps ; H1 « Votre site, relié à votre atelier. », 2 boutons (`#devis`, `#synchro`) ; 3 légendes au fil du scroll ; 3 points de progression à droite |
| 2 | Offre `#offre` | Design sur mesure · Boutique branchée sur OrfèSync · Mise en ligne et suivi |
| 3 | Synchronisation `#synchro` | « D'OrfèSync vers votre site » / « De votre site vers OrfèSync », fil animé ; note : boutiques existantes = échange par fichiers |
| 3 bis | Plateformes `#plateformes` | « Gardez votre Squarespace. On le relie. » : Squarespace, Shopify, WooCommerce, Wix, Etsy reliés à OrfèSync (stock, prix/photos, commandes) ; schéma animé (pastilles « relié » → bloc OrfèSync) ; réserve : ce qui se synchronise dépend de la plateforme et de la formule, vérifié avant devis ; deux cartes « Vous avez déjà un site » / « Vous partez de zéro » |
| 3 ter | Paiement `#paiement` | feuille grenat : Stripe (carte CB/Visa/Mastercard, Apple Pay, Google Pay, PayPal, plusieurs fois, lien de paiement) ; argent sur le compte de l'atelier, frais Stripe par paiement sans abonnement ; maquette de paiement sur téléphone (toucher Apple Pay → « Paiement accepté » → carte « Commande n° 1042 » OrfèSync) |
| 4 | Éditeur `#editeur` | pastille « Inclus avec votre site », maquette « Mon site » ; curseur fantôme qui sélectionne et réécrit le titre puis clique « Publier » (une fois) ; le titre reste modifiable (`contentEditable`) ; « Publier » affiche « Aperçu seulement » |
| 5 | Étapes | Échange · Maquette · Construction et connexion · Mise en ligne |
| 6 | FAQ | boutique existante, abonnement requis, propriété du site et du domaine, paiement, prix et délai, modification par soi-même |
| 7 | Devis `#devis` | formulaire §6 |

**Décisions de Léo (2026-12-15)** : abonnement OrfèSync obligatoire ; domaine au nom du client ; paiement par Stripe par défaut, ou le prestataire choisi par le client, ou le paiement natif de sa boutique Shopify / Squarespace synchronisée ; hébergement des sites sur Cloudflare Workers ; l'éditeur « Mon site » est présenté comme inclus. Réalisations : section `#realisations` (Hélas, Rêvimmo, MY Sauna, liens vers soboweb.agency/realisations).

## 5. Scène 3D (`site-scene.ts`)

Même rendu que l'atelier (`8_SITE_SCENE_3D.md` §3) : toon 2 tons, ambiante grenat, soleil blanc, contours encre, fond `#f6f1ea`. L'or sert aux étincelles de données.

Objets : site (dalle 6,4 × 4, écran `drawSiteScreen`), app (3,6 × 2,4, `drawAppScreen`), téléphone (1,25 × 2,5, `drawPhoneScreen`), 2 câbles (courbe de Bézier qui sort perpendiculaire au chant, gaine grenat, fiche à chaque bout, flux doré additif qui défile app → site → téléphone ; app → site pend sous les deux écrans ; jamais sous le sol), étincelles dorées en continu, 3 anneaux et 2 pierres qui flottent (aucun dans le coin bas gauche, derrière le titre), carte produit volante (`drawFlyingCard`, même dessin que la case du site pour un fondu sans saut).

Temps (`SITE_BEATS`, progression p de la piste) :
1. 0 → 0,15 : vue d'ensemble, titre ; la scène est remontée (`setViewOffset`) pour laisser la place au titre.
2. 0,18 → 0,48 : la carte quitte la ligne « Bague « Lices » » de l'app, suit un arc et se pose dans la 4e case du site → écran site état 1, éclat doré.
3. 0,56 → 0,84 : étincelle grenat téléphone → site (état 2 « Vendue ») → app (état 2 : commande n° 1042, coches stock, recettes, livre de police, fiche cliente).
4. 0,84 → 1 : recul.

Ombres : `VSMShadowMap` floutée (rayon 10, 6 tactile), carte 2048 (1024 tactile), reçues par le seul sol via un `ShadowMaterial` grenat à 16 % (ombres légères, sans escalier) ; les écrans ne reçoivent pas d'ombre.

Tout est fonction de p : en remontant, tout revient. Portrait (largeur/hauteur < 0,85) : app au-dessus, téléphone en bas à droite, champ 40°. Performances : DPR ≤ 1,75 (1,25 tactile), baisse auto < 48 i/s, GPU logiciel = sans antialias ni animation au repos ; sans WebGL : fond papier + textes ; mouvement réduit : pas d'étincelles au repos ni de dérive.

## 6. Formulaire de devis

Champs : prénom*, nom, e-mail*, téléphone, nom de l'atelier*, site actuel, plateforme (Aucune, Squarespace, Shopify, WooCommerce, Etsy, Wix, Autre), besoins* (cases multiples : site vitrine, boutique en ligne, reprise d'un site existant, identité visuelle, photos des bijoux, rédaction des textes), budget (< 1 500 €, 1 500–3 000 €, 3 000–6 000 €, > 6 000 €, je ne sais pas), délai (dès que possible, d'ici 3 mois, pas pressée), message.

`POST /api/devis` : pot de miel `website`, Turnstile, 5 envois / IP / heure, listes fermées revérifiées (`src/site-quote.ts`), e-mail à `CONTACT_EMAIL` (repli `SUPERADMIN_EMAIL`), `reply-to` = la demandeuse, objet `[Devis site] {atelier} — {nom}`. Rien n'est stocké.

## 7. Vision (non développé) et points ouverts

- **Synchronisation** : l'app étant local-first, le site lit un **catalogue publié** côté serveur (`apps/app`) que l'app pousse à chaque changement (modèles « en ligne », déclinaisons, prix, pièces disponibles, photos `/api/p/`) ; API en lecture seule, clé par site. Retour : file de commandes côté serveur, récupérée par l'app à la synchro et transformée en ventes comme l'import actuel (`11_ESHOP.md` : dédoublonnage par numéro, effets stock, recettes, livre de police, fiche cliente). Le stock reste calculé depuis le journal des mouvements. Pièce unique vendue deux fois (salon + site) : conflit à traiter dans l'app, règle à écrire.
- **Éditeur « Mon site »** : aperçu du site dans l'app, zones modifiables déclarées par nous, textes en place, photos depuis la galerie des modèles, « Publier » ; contenu éditorial = document JSON versionné publié comme le catalogue.
- **Boutiques existantes** : connecteurs par plateforme (API Squarespace Commerce, Shopify Admin, WooCommerce REST, Wix, Etsy) à vérifier une à une (formules requises, limites) ; l'échange par fichiers reste le repli.
- **Décidé** : hébergement Cloudflare Workers, abonnement obligatoire, domaine au client, paiement Stripe ou au choix. **Reste** : prix de maintenance, qui signe les devis (OrfèSync ou Sobo). **Engagement** : l'éditeur « Mon site » et la synchro API doivent être livrés avec le premier site vendu (la page les présente comme inclus). Squarespace : API Commerce uniquement sur l'offre Commerce Advanced.

## 8. Offres et prix (fixés par Léo le 2026-12-21)

Le site fait partie de l'offre OrfèSync : chaque abonnement **comprend l'app** (seule : 9 €/mois). **La synchro API avec une boutique existante est comprise dans les 9 €** ; à défaut, l'atelier travaille par export (fichiers). Source unique : `apps/web/src/site-offers.ts` (page `/site-internet` section `#offres`, page `/tarifs`, encart d'accueil, formulaire).

| Offre | Mensuel | Annuel | Départ | Contenu |
|---|---|---|---|---|
| Boutique connectée | 9 € (= l'app) | 90 € | aucun | app + synchro API Shopify / Squarespace (Commerce Advanced) : produits, photos, prix, stock → boutique ; commandes, clientes, recettes, livre de police → app. Paiement et envois gérés par la plateforme. Repli : export / import de fichiers. |
| Site & boutique OrfèSync | 19 € | 190 € | création dès 1 490 € | app + site sur mesure conçu par Sobo, hébergé (Cloudflare Workers) et maintenu ; mini-boutique : panier, paiement Stripe (ou prestataire choisi), frais de port par zone, commandes à préparer / expédiées avec numéro de suivi envoyé à la cliente, clientes et stock synchronisés ; écran « Mon site ». Domaine au nom du client. |

À construire avant la première vente : synchro API Shopify / Squarespace, mini-boutique (panier, Stripe, frais de port, suivi d'envoi), écran « Mon site ». Formulaire : le choix « budget » est remplacé par « offre qui vous intéresse ».

Sobo : encart sous les offres (« conçu par Sobo » + lien vers soboweb.agency/realisations), plus de section réalisations détaillée. Menu principal, pied de page et fil d’Ariane : « Votre site internet » (adresse inchangée `/site-internet`). Spec réutilisable pour AvoSync : artefact « Page Votre site internet » (https://claude.ai/artifact/YAKVqJXdhdAvtJbrU4bEGP).

Navigation : **aucun lien en `#`** (choix de Léo). `ScrollLink` (`src/components/scroll-link.tsx`) fait défiler en douceur via Lenis sans modifier l'URL ; depuis une autre page, la cible est mise en `sessionStorage` et `SmoothScroll` défile à l'arrivée.
