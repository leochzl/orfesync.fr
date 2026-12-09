# OrfèSync — Structure UI / UX

> Version 0.1 — 2026-12-09 · Reprend le design system d'OrthoSync (`packages/ui`, sidebar groupée, ⌘K, bouton « ? », sélecteurs custom) avec une nouvelle palette.
> Statut : **à valider par Léo** (palette en particulier, §2).

## 1. Principes

- **Le métier d'abord** : les mots de l'atelier (titre, poinçon, perte au feu, dépositaire, confié), jamais de jargon logiciel (« SKU », « entité »).
- **On ne saisit qu'une fois** : un achat de métal alimente stock, livre de police et compta ; une vente déclarée par une boutique sort du stock, entre au livre et prépare la facture.
- **Téléphone pour le geste, ordinateur pour la gestion** : scan, pesée, caisse, inventaire au téléphone, en une main ; catalogue, factures, compta sur grand écran.
- **Hors ligne sans le dire** : aucun indicateur permanent ; un bandeau seulement en cas de problème avéré de synchro (comme OrthoSync).
- **Rien d'irréversible sans aperçu** : émettre une facture, valider une fonte ou un retour de dépôt montre d'abord le résultat (« 3 pièces reviennent, 5 vendues → facture de 412 € »).
- **Un libellé = un seul endroit**.

## 2. Direction artistique — « Établi clair »

Même grammaire qu'OrthoSync (fond blanc, angles droits, ombres « feuille », titres display, boutons primaires sombres, aucun mode sombre), palette changée.

| Token | Proposition | Usage |
|---|---|---|
| `--primary` (**Grenat**) | `oklch(0.42 0.13 20)` ≈ `#8a2a35` | Actions principales, focus, marque, ombres de la scène 3D |
| `--primary-soft` | `oklch(0.95 0.02 20)` | Sélection, fonds doux |
| `--accent` (**Or chaud**) | `oklch(0.78 0.13 80)` ≈ `#d9a441` | Rare : valeur au cours, lueur du métal en fusion, badges « or » |
| `--silver` | `oklch(0.80 0.005 250)` | Badges « argent » |
| `--background` | `oklch(0.99 0.004 80)` blanc cassé chaud | Fond |
| `--success` / `--warning` / `--danger` / `--info` | repris d'OrthoSync | Payé, échéance, impayé/manquant, neutre |

- Typo : **Geist Sans** (interface), **Geist Mono** tabulaire pour poids, titres ‰, montants, références de pièces.
- Unités toujours affichées : `12,40 g`, `925 ‰`, `412,00 €`. Virgule décimale française.
- Badges de métal : pastille or / argent / autre + titre (`Ag 925`).
- Logo : monogramme au trait (bague stylisée formant un « O ») — à dessiner.

## 3. Navigation (AppShell repris d'OrthoSync)

```
[Logo OrfèSync]
Ma journée
— Atelier ——————  Matières · Achats & récupérations · Fontes · Fabrication
— Catalogue —————  Modèles · Pièces & stock
— Ventes ————————  Commandes · Clients · Confiés · Salons · Factures
— Administratif ——  Registres · Ma compta · Ma vitrine
(bas)  Aide & contact · Réglages
```

- En-tête : recherche ⌘K (pièces par référence, clients, modèles, factures, guides), bouton **Nouveau** (achat, pièce, facture, dépôt, commande), bouton **Scanner** (téléphone), « ? », cloche.
- Barre d'onglets téléphone : Ma journée · **Scanner** (central) · Pièces · Ventes · Plus.
- Modules masquables (Réglages › Mes modules) ; atelier « fantaisie » : Fontes et Registres masqués d'office.

## 4. Routes `apps/app` (statiques, ids en query string)

| Route | Écran |
|---|---|
| `/aujourdhui` | Ma journée |
| `/matieres`, `/matieres/fiche?id=` | Matières, stock par emplacement, mouvements, valeur au cours |
| `/achats`, `/achats/nouveau?type=fournisseur\|particulier\|cliente` | Achats & récupérations |
| `/fontes`, `/fontes/lot?id=` | Fontes |
| `/fabrication`, `/fabrication/lot?id=` | Lots de fabrication |
| `/modeles`, `/modeles/fiche?id=` | Modèles et déclinaisons |
| `/pieces`, `/pieces/fiche?id=`, `/pieces/etiquettes` | Pièces & stock, impression d'étiquettes |
| `/scanner?mode=chercher\|inventaire\|caisse\|depot` | Scanner (caméra) |
| `/commandes`, `/commandes/fiche?id=` | Commandes |
| `/clients`, `/clients/fiche?id=` | Clients B2C / B2B |
| `/confies`, `/confies/depot?id=`, `/confies/retour?id=` | Confiés (`7_CONFIES.md`) |
| `/salons`, `/salons/fiche?id=`, `/salons/caisse?id=` | Salons + caisse |
| `/factures`, `/factures/fiche?id=` | Devis, factures, avoirs |
| `/registres?onglet=police\|garantie\|certificats` | Registres (`6_REGISTRES_LEGAUX.md`) |
| `/compta` | Ma compta (reprise OrthoSync, adaptée BIC) |
| `/vitrine` | Ma vitrine |
| `/reglages?onglet=atelier\|modules\|prix\|numerotation\|stockage\|abonnement\|securite\|donnees` | Réglages |
| `/aide`, `/aide/lire?a=`, `/aide/demandes` | Aide (reprise) |
| `/bienvenue` | Configuration guidée |

Routes publiques (dynamiques, hors précache) : `/depot/[jeton]` (portail boutique) sur `app.orfesync.fr` ; `/a/[atelier]` (vitrine) sur `orfesync.fr`.

## 5. Écrans clés

### 5.1 Configuration guidée (`/bienvenue`)
1. Votre atelier : nom, SIRET (recherche automatique de l'adresse), statut, TVA.
2. **Travaillez-vous l'or, l'argent ou le platine ?** Oui → module métaux précieux : poinçon de maître, bureau de garantie, n° de déclaration d'existence. Non → atelier fantaisie.
3. Où vivent vos données ? (Cloud OrfèSync recommandé / Google Drive / Sur cet appareil).
4. Vos prix : taux horaire, coefficient pro, coefficient public (valeurs d'exemple expliquées).
5. Qui fait votre compta ? (moi seule / expert-comptable).
6. Premières matières : cases à cocher (Argent 925, Or 750…) avec stock de départ = mouvement `adjustment` « stock initial ».

### 5.2 Ma journée
Cartes empilées, dans l'ordre : commandes à avancer (prochaine étape), dépôts arrivant à échéance (< 14 j), factures impayées (> échéance), prochain salon (lot à préparer), alertes matière (sous le seuil), cours du jour (or, argent, variation), rappel URSSAF (du 1er au 10 si mensuelle, sur le mois/trimestre selon réglage). Une carte vide n'apparaît pas.

### 5.3 Achat à un particulier (téléphone)
Une page, de haut en bas : vendeur (recherche ou nouveau : nom, adresse, **photo de la pièce d'identité**), lignes (désignation, métal, titre, **pesée**), prix (suggéré : poids fin × cours × taux de rachat réglable), paiement (virement, chèque ; espèces signalées : plafond légal à paramétrer), signature à l'écran. Validation → mouvement + écriture au livre de police + reçu PDF.

### 5.4 Lot de fonte
Entrées (scan de pièces ou choix de matières, pesées), sortie (forme, poids, titre obtenu), perte au feu affichée en g et en % (alerte si > seuil réglable, 3 % par défaut). Valider génère les mouvements.

### 5.5 Lot de fabrication
Modèle → déclinaisons × quantités → matière pesée (g) + fournitures → temps passé → coût de revient par pièce, prix calculé vs prix actuel. Valider crée les pièces et propose l'impression des étiquettes.

### 5.6 Fiche pièce
Photo, référence + QR, déclinaison, poids réel, titre, poinçonnée oui/non, emplacement et statut, historique de ses mouvements, prix (public / pro / revient), actions : vendre, mettre en dépôt, réserver, certificat, étiquette.

### 5.7 Scanner
Plein écran caméra, retour haptique et sonore à chaque code lu, liste qui se remplit en bas. Modes : chercher (ouvre la fiche), inventaire (coche les pièces attendues, signale les inattendues), caisse (panier), dépôt (ajoute au dépôt en préparation). Saisie manuelle de la référence toujours possible.

### 5.8 Caisse de salon (téléphone, hors ligne)
Panier (scan), total, remise éventuelle, encaissement (espèces / carte via son terminal / virement / autre), ticket par e-mail (mis en file `outbox` si hors ligne), facture sur demande. Clôture de journée : total par mode de paiement.

### 5.9 Factures
Liste par statut, éditeur de lignes avec **nature** obligatoire (Vente de bijou / Prestation : réparation, transformation, gravure), mentions légales générées selon statut et TVA, aperçu PDF, émettre (fige et numérote), envoyer par e-mail, enregistrer un paiement, relances.

## 6. Composants à ajouter à `packages/ui`

`WeightInput` (g avec 2 décimales, mg en interne), `FinenessSelect` (750, 585, 375, 925, 999, autre), `MetalBadge`, `MoneyInput`, `PieceCard`, `QrLabel` (aperçu étiquette), `ScanView`, `SignaturePad`, `StatusPill` (statuts de pièce et de dépôt), `PhotoPicker` (caméra + redimensionnement).

## 7. Étiquettes

Formats proposés : étiquette bijou « queue de rat » 22 × 10 mm (QR + réf. + prix) pour imprimante thermique, et planche A4 d'étiquettes autocollantes. Le QR encode `ofs:p:{ref}` (court, lisible hors ligne, sans URL publique). À tester avec Juliette (taille du QR lisible à l'appareil photo).
