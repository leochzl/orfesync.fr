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
- Téléphone (< 768 px ; demandé par Léo le 2026-12-14, remplace la barre d'onglets en bas) : **rail d'icônes à gauche** (56 px : toutes les rubriques, pastilles de retard, Aide et Réglages en bas). En haut du rail, la **poignée** (marque + chevrons) se **tire vers la droite** pour ouvrir le menu complet avec les libellés : le tiroir suit le doigt et s'ouvre si on le lâche au-delà de 30 % ; un toucher l'ouvre aussi. Il se ferme en le repoussant vers la gauche, par son chevron, en touchant le voile ou en changeant d'écran. Scanner : bouton de l'en-tête.
- iPad portrait (768-1023 px) : même rail (64 px) et même poignée que le téléphone. ≥ 1024 px (iPad paysage, ordinateur) : barre latérale complète, repliable.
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
3. Où vivent vos données ? (Google Drive recommandé et présélectionné / OneDrive / Nextcloud / Cloud OrfèSync / Sur cet appareil seulement ; Cloud OrfèSync présélectionné si Drive n'est pas configuré sur le serveur). Un service en ligne se **connecte dans l'étape** : Google Drive et OneDrive partent sur la page du service (« Connecter maintenant ») et reviennent à cette étape (`/bienvenue?drive=ok`, réponses gardées en `sessionStorage` le temps de l'aller-retour) ; Nextcloud se connecte sur place (même formulaire que Réglages). Tant que le service choisi n'est pas connecté, « Continuer » reste grisé : jamais de mode choisi sans connexion. Un service non configuré sur le serveur est grisé.
4. Vos prix : taux horaire, coefficient pro, coefficient public (valeurs d'exemple expliquées).
5. Qui fait votre compta ? (moi seule / expert-comptable).
6. Premières matières : cases à cocher (Argent 925, Or 750…) avec stock de départ = mouvement `adjustment` « stock initial ».

### 5.2 Ma journée
Cartes empilées, dans l'ordre : commandes à avancer (prochaine étape), dépôts arrivant à échéance (< 14 j), factures à relancer (relance due : J+7, J+15, J+30 après l'échéance, même règle que la fiche facture, voir §5.9), prochain salon (lot à préparer), alertes matière (sous le seuil), cours du jour (or, argent, variation ; « Modifier » / « Saisir » mène à Réglages › Mes prix › Cours des métaux, ancre `#cours`), rappel URSSAF (du 1er au 10 si mensuelle, sur le mois/trimestre selon réglage). Une carte vide n'apparaît pas.

### 5.3 Achat à un particulier (téléphone)
Une page, de haut en bas : vendeur (recherche ou nouveau : nom, adresse, **photo de la pièce d'identité**), lignes (désignation, métal, titre, **pesée**), prix (suggéré : poids fin × cours × taux de rachat réglable), paiement (virement, chèque ; espèces signalées : plafond légal à paramétrer), signature à l'écran. Validation → mouvement + écriture au livre de police + reçu PDF.

### 5.4 Lot de fonte
Entrées (scan de pièces ou choix de matières, pesées), sortie (forme, poids, titre obtenu), perte au feu affichée en g et en % (alerte si > seuil réglable, 3 % par défaut). Valider génère les mouvements.

### 5.5 Lot de fabrication
Modèle → déclinaisons × quantités → matière pesée (g) + fournitures → temps passé → coût de revient par pièce, prix calculé vs prix actuel. Valider crée les pièces et propose « Imprimer les étiquettes de ces N pièces » (`/pieces/etiquettes?lot=`). Même proposition à la fin d'un import qui crée des pièces (`?import=`).

### 5.6 Fiche pièce
Photo, référence + QR, déclinaison, poids réel, titre, poinçonnée oui/non, emplacement et statut, historique de ses mouvements, prix (public / pro / revient), actions : vendre, mettre en dépôt, réserver, certificat, étiquette. Ligne « Étiquette » : imprimée le … / jamais imprimée ; bandeau si l'étiquette n'a jamais été imprimée ou si le prix a changé depuis.

**Pièce manquante → « Retrouvée »** : sur la fiche d'une pièce au statut « Manquante » (inventaire, retour de salon ou de dépôt), bouton « Retrouvée » : emplacement « Retrouvée à » (atelier par défaut), « Raison » (reprise dans l'historique). Écrit le contre-mouvement de la sortie « manquante » (la pièce retrouve son statut d'avant), puis un transfert si elle est retrouvée ailleurs que là d'où elle était sortie. Rien n'est effacé du journal.

### 5.7 Scanner
Plein écran caméra, retour haptique et sonore à chaque code lu, liste qui se remplit en bas. Modes : chercher (ouvre la fiche), inventaire (coche les pièces attendues, signale les inattendues), caisse (panier), dépôt (ajoute au dépôt en préparation). Saisie manuelle de la référence toujours possible.

Inventaire : compteur trouvées / attendues, liste repliable « Encore à trouver (N) », scan en cours gardé sur l'appareil jusqu'à « Terminer l'inventaire » (écran verrouillé, page rechargée). Une pièce « Manquante » scannée affiche « Retrouvée » (emplacement par défaut : celui de l'inventaire) ; en mode caisse ou dépôt, la fenêtre « Retrouvée » s'ouvre directement (atelier par défaut).

### 5.8 Caisse de salon (téléphone, hors ligne)
Panier (scan), total, remise éventuelle, encaissement (espèces / carte via son terminal / virement / autre), ticket par e-mail (mis en file `outbox` si hors ligne), facture sur demande. Clôture de journée : total par mode de paiement.
Annuler un ticket (Clôture de journée › Tickets du jour, liste des tickets de la fiche salon, ticket qui vient d'être encaissé) : confirmation, puis contre-mouvement de chaque vente (la pièce revient dans le lot du salon, à l'atelier si le salon est clos), contre-écriture au livre de police si la vente y figurait, ticket conservé et barré « Annulé » (`cancelledAt`), hors bilan du salon et hors clôture ; au livre des recettes, ligne négative du même montant et même mode à la date de l'annulation (`cancelPosSale`, `src/lib/domain/pos.ts`). Refusé si une pièce a bougé depuis la vente ou si le ticket a donné lieu à une facture (avoir depuis la fiche facture).

### 5.9 Factures
Liste par statut, éditeur de lignes avec **nature** obligatoire (Vente de bijou / Prestation : réparation, transformation, gravure), mentions légales générées selon statut et TVA, aperçu PDF, émettre (fige et numérote), envoyer par e-mail, enregistrer un paiement, relances.

**Retard et relances (règle unique, `reminderDue` dans `apps/app/src/lib/domain/invoices.ts`)** : une facture (ou un acompte) émise et non soldée est **« En retard »** dans la liste dès J+1 après l'échéance. Une **relance est due** aux paliers J+7, J+15 et J+30 (`DEFAULT_REMINDER_STEPS`) : la fiche affiche « Relance n° N à envoyer » et Ma journée « Relancer … » **au même moment**, puis plus rien une fois la relance envoyée, jusqu'au palier suivant. Une relance envoyée en retard couvre le palier déjà passé (envoyée à J+20 → la suivante à J+30). N = nombre de relances déjà envoyées + 1.

**Cours des métaux (Réglages › Mes prix, carte « Cours des métaux », ateliers métaux précieux)** : pour l'or, l'argent, le platine et le palladium, cours automatique (date, source) s'il existe, saisie en € par gramme de fin datée du jour (enregistrée sur l'appareil, marche hors ligne), bouton « Revenir au cours automatique » (« Effacer ma saisie » sans cours automatique). Règle (`effectivePrices`, `apps/app/src/lib/domain/metal-prices.ts`) : **le cours le plus récent l'emporte ; à date égale, la saisie manuelle**. Un badge dit lequel est utilisé.

## 6. Composants à ajouter à `packages/ui`

`WeightInput` (g avec 2 décimales, mg en interne), `FinenessSelect` (750, 585, 375, 925, 999, autre), `MetalBadge`, `MoneyInput`, `PieceCard`, `QrLabel` (aperçu étiquette), `ScanView`, `SignaturePad`, `StatusPill` (statuts de pièce et de dépôt), `PhotoPicker` (caméra + redimensionnement).

## 7. Étiquettes

Formats proposés : étiquette bijou « Queue de rat 22 × 10 mm » (QR + réf. + prix) pour imprimante thermique, et « Planche A4 · 65 étiquettes » 38,1 × 21,2 mm autocollantes. Le QR encode `ofs:p:{ref}` (court, lisible hors ligne, sans URL publique). À tester avec Juliette (taille du QR lisible à l'appareil photo).

**Impression en nombre** (`/pieces/etiquettes`) :
- Source : `?ids=` (sélection dans la liste), `?lot=` (lot validé), `?import=` (pièces créées par un import) ; sans paramètre, les **étiquettes à imprimer** : pièces en stock jamais étiquetées ou dont le prix a changé depuis l'étiquette (« Afficher » : Étiquettes à imprimer / Toutes les pièces en stock). Filtres Emplacement, Modèle, Lot (`emplacement`, `modele` repris de la liste).
- Liste des pièces cochables (« Tout cocher »), état de l'étiquette (Jamais imprimée / Prix changé / Imprimée le …), nombre d'étiquettes par pièce (1, ou une par exemplaire en stock pour une série) ; « Exemplaires par pièce » les règle toutes.
- Planche A4 : « Commencer à l'étiquette n° » (cases déjà utilisées d'une planche entamée), plusieurs planches numérotées « Planche 1 / N ». Après une impression confirmée, la case suivante est retenue pour la prochaine fois.
- « Imprimer » (« Tout imprimer » sans sélection) ouvre la fenêtre d'impression puis demande **« Les étiquettes sont-elles bien sorties ? »** : « Oui, elles sont sorties » pose `labelPrintedAt` (et `labelPriceCents` si le prix est imprimé) ; « Non, rien à marquer » ne touche à rien (impression annulée ou ratée).
- « Déjà étiquetées » : marque sans imprimer (stock étiqueté avant OrfèSync).
- Pièces & stock : bouton « Étiquettes à imprimer (N) » (filtre de statut du même nom) et, dans ce filtre, « Tout imprimer (N) » ; mention « prix changé depuis l'étiquette » sur la ligne.
