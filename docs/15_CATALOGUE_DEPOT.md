# 15 — Catalogue de dépôt et page de gestion boutique

> Version 0.3 — 2026-12-15 · Statut : **version 1 codée** (« go » de Léo, 2026-12-15), non testée en navigateur ni avec la boutique. Pièces vendues : §4.0, interprétation de Léo à confirmer.
> Code : pur `@orfesync/consignment` (`src/catalog.ts`) ; domaine `apps/app/src/lib/domain/portal.ts` ; écran `features/consignment/catalog/*` (vue, aperçu, envoi) et `portal-card.tsx` ; pages `app/c/[jeton]`, `app/depot/[jeton]` ; serveur `server/sale-notice.ts`, `server/qr-png.ts`, `api/qr/[jeton]`, `api/cron/hourly` ; e-mail `packages/auth/src/email.ts` (logo, mosaïque, encadré secondaire).

## 1. Constat

Quand Juliette confie un lot à une boutique, la boutique reçoit un bon de dépôt (PDF, tableau) et, si le portail est publié, une liste brute (vignette, réf., prix). Rien de présentable : la boutique ne peut ni montrer les pièces à ses vendeuses, ni les retrouver d'un coup d'œil, ni savoir à quoi correspond une étiquette.

On veut **une belle page, à l'image de l'atelier**, qui présente le lot comme un catalogue de boutique en ligne. C'est aussi la vitrine d'OrfèSync : chaque boutique qui la reçoit voit ce qu'un créateur équipé d'OrfèSync peut lui envoyer.

## 2. Deux pages, deux liens

| | **Catalogue** (public) | **Gestion** (privée) |
|---|---|---|
| Adresse | `app.orfesync.fr/c/[jeton]` | `app.orfesync.fr/depot/[jeton]` (le portail actuel, refait) |
| Pour qui | Tout le monde : la boutique, ses vendeuses, ses clients, un écran en boutique | La gérante de la boutique |
| Contenu | Pièces **en boutique** : modèles, déclinaisons, photos, prix public | Tout le lot : en boutique, vendues (saisies par l'atelier), échéance, totaux |
| Vue par défaut | Catalogue (cartes) si le lot est bien illustré, sinon tableau (§4.3) | Tableau |
| Actions | Ouvrir une fiche, imprimer / PDF | **Déclarer une vente** (et l'annuler sous 24 h), ouvrir une fiche, imprimer / PDF, fiche d'accès avec QR, CSV |
| Indexation | Non (`noindex`, lien non devinable) | Non |
| Jeton | 256 bits, distinct | 256 bits, distinct (connaître le lien du catalogue ne donne pas la gestion) |

Les deux liens sont créés par la même publication (une ligne `publication` de type `consignment_portal`, `payload` enrichi, deux jetons). Retrait : à la clôture du dépôt, à l'échéance + 60 j, ou d'un clic ; les deux pages tombent ensemble.

**La boutique ne déclare ses ventes que sur la page de gestion** (bouton « Vendue », mécanique actuelle du portail : événement `portal_event`, annulation 24 h, appliqué par l'app à la synchro). Le catalogue public n'a aucune action. L'atelier peut toujours saisir les ventes lui-même (relevé, retour). Les deux pages se mettent à jour à chaque republication automatique (`refreshPortal`).

La page de gestion n'existe que si l'atelier l'a jointe à l'envoi (§7.2) ; sinon seul le catalogue est publié.

## 3. Contenu publié

Ajout au `PortalPayload` (version `v: 2`) :

- **Atelier** : nom commercial, logo (copie publique sur R2, `photos/{userId}/pub/logo-{sha}.webp`), couleur d'accent, ville (si renseignée), lien Instagram / site (si renseignés). Pas d'adresse, pas de SIRET.
- **Modèles** présents dans le lot : nom, collection, catégorie, description, **jusqu'à 10 photos** (copies publiques R2, 1500 px + vignette 320 px, plus de data URL dans le payload).
- **Déclinaisons** présentes : libellé, taille, métal, titre (‰ → « Argent 925 », « Or 750 »), finition, pierres, poids indicatif (option, décochée par défaut), **prix public**, nombre de pièces en boutique / vendues.
- **Pièces** : réf., déclinaison, statut (en boutique / vendue le…), photo propre si la pièce en a une (sinon celles du modèle).

**Jamais** (inchangé) : coût de revient, prix pro, commission, prix net, autres boutiques, clients, photos d'achats ou de matière cliente.

Les photos publiées sont retirées de R2 avec la publication (`2_ARCHITECTURE.md` §5.4).

## 4. Page Catalogue (`/c/[jeton]`)

### 4.0 Pièces vendues
Le catalogue n'est **lié à rien d'autre** (ni vitrine, ni boutique en ligne : les pièces confiées n'y sont souvent pas). Une pièce vendue sort du catalogue public ; un modèle dont toutes les pièces du lot sont vendues reste affiché, en fin de liste, avec la mention « Plus disponible chez {Boutique} » (on ne bloque pas l'accès à la fiche) (à confirmer).

### 4.1 En-tête
Logo de l'atelier (ou monogramme aux initiales sur la couleur d'accent), nom, ligne « Pièces disponibles chez **{Boutique}** », nombre de pièces, fourchette de prix. Filtres en puces : collection, catégorie (bague, collier…), métal ; tri prix. Bouton **Imprimer / PDF** (icône, en haut à droite).

### 4.2 Vue catalogue (cartes)
- Grille : 2 colonnes sur téléphone, 3 sur iPad, 4 sur ordinateur. Une carte = **un modèle** : grande photo (survol / glissement : 2ᵉ photo), nom, collection, prix (« dès 89 € » si les déclinaisons diffèrent), pastilles des déclinaisons disponibles (« 16 cm · 18 cm », « Poli · Brossé »).
- Design : celui du site (`apps/web` : typographie display, grenat OrfèSync), mais **l'accent de l'atelier** remplace le grenat pour les liens, pastilles et boutons. Fond clair, photos carrées, beaucoup d'air.

### 4.3 Choix automatique de la vue
Catalogue si **au moins 60 % des modèles du lot ont une photo**, sinon tableau. Un sélecteur « Catalogue / Liste » reste toujours visible ; le choix de la personne est retenu (stockage local du navigateur).

### 4.4 Vue liste (tableau)
Tableau soigné : **en-tête collant** (sticky) au défilement, colonnes Photo (vignette) · Modèle · Déclinaison · Réf. · Prix ; tri en touchant l'en-tête ; une ligne = une pièce ; sur téléphone, lignes compactes sur deux niveaux (comme les tableaux de l'app, `13_ERGONOMIE.md` §8). Une ligne ouvre la fiche.

### 4.5 Fiche produit (fenêtre)
- **Téléphone** : plein écran, croix en haut à droite (zone tactile ≥ 44 px), glissement vers le bas pour fermer.
- **iPad / ordinateur** : fenêtre centrée (~720 px), fond assombri, croix, Échap.
- Contenu : galerie (glissement, points), nom, collection, description, **déclinaisons** en tableau (libellé, taille, métal et titre, finition, prix, « 2 en boutique »), réf. des pièces disponibles.
- L'adresse change (`?ref=TL-26-0004` ou `?m={modèle}`) : la fiche s'ouvre directement depuis un lien ou un QR, et le bouton retour du téléphone la ferme.

### 4.6 Impression et PDF
Bouton **Imprimer / PDF** : feuille de style d'impression (A4, 2 modèles par ligne avec photo, déclinaisons et prix ; en-tête atelier ; pied OrfèSync). « Exporter en PDF » = la boîte d'impression du navigateur (« Enregistrer au format PDF »), expliqué dans une info-bulle. Pas de génération serveur en V1.

### 4.7 Pied de page OrfèSync (toujours présent)
Toujours affiché, même si l'atelier a décoché la mention sur ses documents : la page est hébergée par OrfèSync.
- Ligne : logo OrfèSync + « Catalogue propulsé par **OrfèSync** », couleurs OrfèSync.
- Encadré discret, sous le catalogue (masqué à l'impression) — voir §8.

## 5. Page Gestion (`/depot/[jeton]`)

- Même en-tête atelier, puis bandeau du dépôt : n°, dates, échéance (« dans 23 jours »), **en boutique / vendues / valeur en boutique** (prix public).
- Vue **tableau par défaut** (même composant qu'en §4.4, colonnes en plus : statut, vendue le), filtres En boutique / Vendues ; bascule Catalogue possible.
- Fiche produit identique (§4.5), avec le statut de chaque pièce.
- Bouton **« Vendue »** sur chaque pièce en boutique (date du jour modifiable, confirmation), annulable 24 h ; au-delà, « contactez l'atelier ».
- **Fiche d'accès (PDF à garder)** : bouton « Imprimer la fiche d'accès » → une page A4, **pas pour le public** : en-tête atelier, n° du dépôt, boutique, échéance, gros **QR vers la page de gestion**, mode d'emploi en trois lignes (« Une pièce vendue ? Scannez, touchez Vendue »), mention « Document interne, ne pas afficher en boutique ». À ranger près de la caisse ou dans le classeur des dépôts.
- Bouton « Lien du catalogue public » (copier / partager) : la gérante peut le donner à ses vendeuses ou le mettre sur une tablette.
- Imprimer / PDF (liste des pièces en dépôt, avec cases à cocher pour l'inventaire), **CSV** (réf., modèle, déclinaison, prix, statut).
- Pied OrfèSync + encadré boutique (§8).

### 5.1 L'atelier est prévenu
À chaque vente déclarée (ou annulée) sur la page de gestion :
- **e-mail à l'atelier** (gabarit OrfèSync) : « {Boutique} a vendu {Modèle — déclinaison} (réf.) le {date} », lien vers la fiche du dépôt dans l'app ; les déclarations faites dans la même heure sont regroupées en un seul e-mail ;
- dans l'app : la vente arrive à la synchro (mouvement `sale`, livre de police), carte **Ventes en boutique** de Ma journée (`9_PROPAGATION.md` §2), badge sur Confiés.
Réglage : Réglages → Notifications → « Me prévenir par e-mail des ventes déclarées par les boutiques » (coché par défaut).

## 6. Étiquettes et QR

- Les **étiquettes de l'atelier** ne changent pas : leur QR (`ofs:p:{réf}`) sert à l'atelier, dans l'app (fiche, caisse, retour de dépôt).
- Côté confiés, les QR sont ceux des **pages** : QR de la page de gestion (fiche d'accès PDF §5, e-mail §7.3). Pas de QR par pièce destiné au public en V1.
- Plus tard (hors V1, à rediscuter) : une étiquette « boutique » dont le QR ouvre la fiche du catalogue.

## 7. Envoi par e-mail

### 7.1 Bouton
Fiche dépôt (Confiés) : bouton **« Envoyer le catalogue »** (publie si besoin, puis ouvre la fenêtre d'envoi). Remplace « Envoyer à la boutique » pour le portail ; le bon de dépôt PDF reste joignable.

### 7.2 Fenêtre d'envoi
- Destinataire (e-mail de la fiche boutique, modifiable), objet, message préremplis (modifiables).
- Case **« Joindre l'accès gestion du dépôt »** (cochée par défaut pour le premier envoi à la boutique, décochée ensuite) : publie la page de gestion si besoin et ajoute un **2ᵉ bouton** et le QR vers elle. Sans la case, l'e-mail n'a que le bouton du catalogue.
- Case « Joindre le bon de dépôt (PDF) ».
- **Aperçu** de l'e-mail et bouton **« Voir le catalogue »** (§9).
- **Dernier envoi** affiché : « Envoyé le 12 décembre à 14 h 05 à boutique@… ». Si < 24 h : confirmation « Déjà envoyé il y a 3 h. Renvoyer ? ».
- Côté serveur : au plus **1 envoi par dépôt et par 10 min**, **5 par dépôt et par jour** (journal `mail_log` existant).

### 7.3 Contenu de l'e-mail
Gabarit OrfèSync (le même que les autres e-mails), en-tête **à l'atelier** :
- haut : logo de l'atelier (image hébergée sur R2, jamais en pièce jointe) ou monogramme, nom de l'atelier, couleur d'accent ;
- titre « {n} pièces de {Atelier} chez {Boutique} », message ;
- **mosaïque de 4 à 6 photos** du lot (images R2), qui donne envie de cliquer ;
- bouton principal **« Voir le catalogue »** ;
- si la case est cochée : encadré « Gestion du dépôt » : 2ᵉ bouton **« Gérer le dépôt »** (« pour indiquer une vente, suivre l'échéance, imprimer votre fiche d'accès ») + QR vers la page de gestion + « Lien personnel, ne pas transférer » ;
- pied : « Envoyé avec **OrfèSync** », lien parrainé, invitation pro (`9_PROPAGATION.md` §5).

Envoi de la part de l'atelier (Reply-To = e-mail de l'atelier), comme les autres e-mails à la boutique.

## 8. Faire venir des créateurs (et des boutiques)

La page doit **donner envie d'avoir la même**, sans jamais passer devant l'atelier :

1. **La page elle-même est la publicité** : une boutique qui reçoit un catalogue soigné de Juliette et une liste Excel des autres créateurs fait la comparaison toute seule.
2. **Encadré boutique** (catalogue et gestion, après la liste) : « Vos autres créateurs peuvent vous envoyer le même catalogue. Leurs pièces, leurs prix, leurs étiquettes qui s'ouvrent au téléphone. » → « Le leur recommander » : ouvre un e-mail prérempli (mailto, sans donnée envoyée à OrfèSync) avec le lien parrainé de l'atelier + page site `/boutiques`.
3. **Encadré créateur** (catalogue public, plus bas encore) : « Vous créez des bijoux ? Ce catalogue s'est fait tout seul, depuis le stock de {Atelier}. » → « Essayer OrfèSync » (lien parrainé, `utm_source=catalogue`).
4. **La fiche d'accès** imprimée reste dans la boutique, avec le pied OrfèSync : chaque créateur qui passe voit qu'un autre est équipé.
5. **Page site `/catalogue-de-depot`** (nouvelle, `apps/web`) : capture du catalogue de l'atelier fictif, « Envoyez à vos boutiques un catalogue qui donne envie », lien depuis le pied de page.
6. **Mesure** (admin) : consultations par publication (journal `viewed` existant, ajouté au catalogue), clics sur les encadrés (`utm_source=catalogue|gestion|etiquette`), inscriptions issues de ces codes.

Garde-fous : rien d'OrfèSync en tête de page ; pas de fenêtre surgissante ; pas de pistage tiers ; aucune donnée de la boutique ou du client final collectée.

## 9. Aperçu dans l'app (et mode démonstration)

Bouton **« Voir le catalogue »** dans la fiche dépôt : affiche dans l'app, **sans rien publier**, exactement la même page (même composant, construit depuis les données locales). Utilisable :
- avant d'envoyer, pour vérifier ;
- **en mode démonstration**, où rien ne quitte l'appareil : c'est là qu'on voit le rendu avec de belles données.

## 10. Données de démonstration avec photos

- Photos **libres de droits** (licence Unsplash ou Pexels : usage commercial, sans attribution obligatoire ; crédits tenus quand même dans `apps/app/public/demo/CREDITS.md`), recadrées carré, WebP 1500 px + vignette, dans `apps/app/public/demo/`.
- 2 à 4 photos par modèle de l'atelier fictif (Triple lien, Maillon, Lien d'or, Écume, Laisse de mer), cohérentes avec la description (argent martelé, or jaune, laiton). Quelques modèles en plus si besoin pour remplir une grille (6 à 8 modèles), et un dépôt de démonstration bien garni chez « La Boutique du Quai ».
- Chargées par `seedDemo` comme des photos ordinaires (blobs locaux). **Jamais** dans le compte réel, **jamais** les données ni les photos de l'Atelier Capobianco.

## 11. Décisions (Léo, 2026-12-15)

1. **Deux boutons dans l'e-mail** si la case est cochée : catalogue public + gestion. La page de gestion sert à déclarer les ventes ; elle imprime une fiche d'accès PDF avec QR vers elle (usage interne) ; **l'atelier est prévenu** des ventes déclarées (§5.1).
2. **Étiquettes de l'atelier inchangées** (QR vers l'app). Côté confiés, seuls les QR des pages (§6).
3. **Aucune liaison** du catalogue avec la vitrine ou la boutique en ligne : les pièces confiées n'y sont souvent pas. Pièces vendues : §4.0 (à confirmer).
4. Poids indicatif masqué par défaut sur la fiche publique.
5. Bouton « Vendue » : seulement sur la page de gestion (déduit de 1).

## 12. Choix d'implémentation (v1)

- **Deux publications** pour un dépôt (pas de migration) : `consignment_catalog` (`/c/{jeton}`) et `consignment_portal` (`/depot/{jeton}`, jeton distinct), même `refId`, même expiration. Le catalogue lit aussi les déclarations faites sur la gestion. Un portail publié en v1 s'affiche toujours (`upgradePayload`).
- **Photos et logo** : même stockage que l'e-shop (`pub/eshop/{sha256}.jpg`, servi par `/api/p/…`, adresse impossible à deviner), adresse gardée en cache sur l'appareil. Écart avec §3 : ces copies **ne sont pas retirées** avec la publication (contenu adressé par empreinte, partagé avec l'e-shop) ; à reprendre si besoin.
- **Impression** : 3 modèles par ligne (au lieu de 2), plus lisible sur A4.
- **E-mail à l'atelier** : envoyé à la déclaration si aucun dans l'heure, sinon par le cron horaire (`/api/cron/hourly`, déjà déclenché par le worker mais sans route jusque-là). Réglage : case de la carte « Catalogue boutique » (`workshop.notifyPortalSales`), appliqué au dépôt republié ; pas encore de section Notifications dans Réglages.
- **QR de l'e-mail** : PNG servi par `/api/qr/{jeton}.png` (publication active seulement), encodeur PNG maison (pas de dépendance Node).
- **Limites d'envoi** : 1 envoi par 10 min et 5 par jour au même destinataire (journal `email_log`), confirmation dans l'app si moins de 24 h.
- **Démonstration** : 18 photos CC0 (`apps/app/public/demo/`), 11 modèles, dépôt « Maison Garance » de 20 pièces ; l'aperçu marche en démo.
- Pas encore fait : mesure côté admin (§8.6).

## 13. Découpage

1. Photos de démonstration + `seedDemo` (6 à 8 modèles, dépôt garni).
2. Payload v2, photos et logo publiés sur R2, deux jetons ; composant catalogue partagé (cartes, tableau collant, fiche) + aperçu dans l'app.
3. Pages `/c/[jeton]` et `/depot/[jeton]` (gestion), impression, CSV.
4. E-mail « Envoyer le catalogue », dernier envoi, limites.
5. Déclaration des ventes sur la gestion, fiche d'accès PDF, e-mail « vente déclarée » à l'atelier.
6. Encadrés de propagation, page site `/catalogue-de-depot`, mesure admin.

Tests Vitest (fonctions pures dans `@orfesync/consignment`) : regroupement pièces → modèles → déclinaisons, choix automatique de la vue, fourchette de prix, payload sans aucun champ interdit, regroupement des déclarations par heure pour l'e-mail à l'atelier.
