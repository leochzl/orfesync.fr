# OrfèSync — Registres légaux (livre de police, garantie, certificats)

> Version 0.1 — 2026-12-09 · Package `@orfesync/registry` (TS pur).
> ⚠️ **Rien ici n'est un conseil juridique.** Les règles sont des **paramètres datés** (`packages/registry/src/params.ts`), à faire valider par le **bureau de garantie** (douane) et l'experte-comptable avant l'ouverture. Les références d'articles sont à vérifier sur Légifrance / douane.gouv.fr au moment du développement.

## 1. Contexte (à vérifier)

Les professionnels qui fabriquent ou commercialisent des ouvrages en métaux précieux (or, argent, platine, palladium) ont, selon la douane :
- une **déclaration d'existence** auprès du bureau de garantie ;
- un **poinçon de maître** (pour les fabricants) insculpé à la garantie ;
- l'obligation de tenir un **registre des achats, ventes, réceptions et livraisons** de matières et ouvrages en métaux précieux, dit **livre de police**, présenté à toute réquisition, conservé (durée à confirmer, 6 ans retenu dans le brief) ;
- des règles de paiement pour les **achats à des particuliers** (paiement en espèces limité ou interdit : à confirmer).

OrfèSync **aide** à tenir ces obligations ; la créatrice reste responsable. L'app ne dit jamais « conforme » sans validation.

## 2. Livre de police

### 2.1 Alimentation automatique

Une écriture est créée **automatiquement** par chaque mouvement concernant un métal précieux, sans action de la créatrice :

| Mouvement | Sens | Contrepartie obligatoire |
|---|---|---|
| `purchase`, `purchase_individual` | Entrée (achat) | Fournisseur ou particulier (identité + pièce d'identité) |
| `client_material_in` | Entrée (réception, propriété cliente) | Cliente |
| `client_material_out` | Sortie (restitution / livraison) | Cliente |
| `assay_out` / `assay_in` | Sortie / entrée (livraison à et réception de la garantie) | Bureau de garantie |
| `sale` | Sortie (vente) | Acheteur (anonyme autorisé pour une vente au détail : à confirmer) |
| `return` | Entrée | Client |

Les mouvements internes (fonte, fabrication, transferts vers une boutique en dépôt) **n'entrent pas** au livre : le métal ne change pas de propriétaire. *Point à confirmer avec la garantie : un dépôt-vente doit-il être inscrit à la remise et au retour ?* (paramètre `consignmentInRegistry`, faux par défaut).

### 2.2 Contenu d'une écriture

`seq` (numéro d'ordre), date, sens (entrée / sortie), nature, désignation de l'objet, métal, titre (‰), poids (g, 2 décimales), poinçons constatés (texte), nom, prénom, adresse de la contrepartie, type et n° de pièce d'identité (particulier), prix, mode de paiement, référence du document (reçu, facture), lien vers la photo.

### 2.3 Intégrité

- **Non modifiable** : aucune écriture n'est éditée ni supprimée ; une erreur = **contre-écriture** (`reverses = id`) puis la bonne écriture, toutes deux visibles.
- **Chaînage** : `hash = SHA-256(canonicalJSON(écriture sans hash) ‖ prevHash)`. `verifyChain(entries)` signale la première rupture.
- **Multi-appareils** : une chaîne **par série d'appareil** (cohérent avec la numérotation, `2_ARCHITECTURE.md` §5.2) ; l'affichage et l'export fusionnent les séries par date puis `seq`. *Alternative à discuter : numéro définitif attribué à la synchro.*
- **Horodatage** : `at` de l'appareil + `hlc` ; option ultérieure : ancrage quotidien du dernier hash côté serveur (`registry_anchor`) pour prouver qu'aucune écriture n'a été réécrite.

### 2.4 Écran `/registres?onglet=police`

Tableau filtrable (période, sens, métal, contrepartie), total des poids fins par métal et par sens, badge « Chaîne vérifiée ✓ » (ou alerte), boutons **Exporter PDF** (mise en page registre, paginé, en-tête atelier + n° de déclaration d'existence + poinçon) et **Exporter CSV** (`;`, UTF-8 BOM). Mode « Contrôle » : plein écran, lecture seule, pour présenter à un agent.

## 3. Achats à des particuliers

- Formulaire dédié (`4_UI_UX.md` §5.3) : identité complète, photo de la pièce d'identité (stockée localement, chiffrement local recommandé), signature du vendeur, reçu PDF remis au vendeur.
- Moyen de paiement : paramètre `individualCashLimit` (montant au-delà duquel les espèces sont refusées par l'app) — valeur à confirmer ; avertissement bloquant si dépassé.
- Prix suggéré : poids fin × cours du jour × taux de rachat (réglable, ex. 70 %).

## 4. Garantie (`/registres?onglet=garantie`)

- Bordereau d'envoi au bureau de garantie : liste des pièces (réf., désignation, métal, titre, poids), mouvements `assay_out`, PDF.
- Réception : pièces cochées au scan → `assay_in`, `hallmarked = true`, frais de garantie saisis (charge).
- Informations atelier : n° de déclaration d'existence, bureau de rattachement, image du poinçon de maître.
- v1.1 : déclaration annuelle pré-remplie.

## 5. Certificats d'authenticité (`/registres?onglet=certificats`)

PDF A6 ou carte imprimée, numérotée, figée à l'émission : photo, désignation, métal, titre, poids, poinçon (maître + garantie si poinçonnée), **origine recyclée** (si la matière vient d'une fonte de vieux bijoux : traçable par le journal), date, signature, QR vers la vitrine. Jamais de mention de valeur d'assurance.

## 6. Données personnelles

Le livre de police contient des identités de particuliers : données personnelles (RGPD). Base légale : obligation légale. Jamais publiées ni envoyées au serveur hors sauvegarde de la créatrice. Purge proposée après la durée légale. Mention dans la politique de confidentialité d'OrfèSync (l'atelier est responsable de traitement, OrfèSync sous-traitant pour le Cloud).

## 7. Paramètres datés (`params.ts`)

| Clé | Valeur provisoire | À valider par |
|---|---|---|
| `retentionYears` | 6 | Bureau de garantie |
| `individualCashLimit` | à définir | Douane / CMF |
| `consignmentInRegistry` | false | Bureau de garantie |
| `minWeightForRegistry` | 0 g (tout) | Bureau de garantie |
| `metalsInScope` | au, ag, pt, pd | Bureau de garantie |
| `effectiveFrom` | 2026-01-01 | — |

## 8. Tests (Vitest, ≥ 90 %)

Écriture créée pour chaque nature concernée et pas pour les internes ; contre-écriture ; chaîne valide ; altération d'un champ détectée ; fusion de deux séries triée ; export CSV (colonnes, BOM, décimales FR) ; limite d'espèces.
