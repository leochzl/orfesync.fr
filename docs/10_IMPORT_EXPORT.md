# 10 — Import / export Excel

> Demande de Léo (2026-12-11) : « les artisans travaillent pas mal avec des fichiers Excel… pouvoir importer dans chaque module, qu'une popup s'ouvre pour configurer l'import et lier les colonnes à des champs ». Moteur repris d'OrthoSync (`packages/import`), entités neuves. Remplace l'import CSV de la phase 7 (catalogue et clients seulement, sans réglage des colonnes).

## 1. Principe

- Une créatrice arrive avec ses tableaux : catalogue et prix, fichier clientes, boutiques dépositaires, stock de pièces, cahier de dépenses. Les importer doit prendre **deux minutes, sans rien retaper**, et sans peur : on voit tout avant, et un import s'annule.
- Rien ne quitte l'appareil : le fichier est lu dans le navigateur (CSV, Excel `.xlsx/.xls`, OpenDocument `.ods`, collage depuis Excel / Numbers / Google Sheets). Numbers : message « Fichier → Exporter vers → Excel ».
- Sortir ses données est un droit : chaque liste s'exporte en **Excel** et en **CSV** (point-virgule, UTF-8 avec BOM, décimales à virgule : s'ouvre tel quel dans Excel en français).

## 2. Où

| Endroit | Ce qu'on y trouve |
|---|---|
| En-tête des listes : Modèles, Pièces, Matières, Clients, Achats (fournisseurs), Ma compta → Dépenses | Bouton **Importer / Exporter** : depuis un fichier, coller un tableau, modèle Excel à remplir, export Excel / CSV |
| Commandes, Factures | Bouton **Exporter** (documents numérotés : jamais importés) |
| Réglages → Import & export | Toutes les listes (importer, modèle, exporter), imports récents annulables, sauvegarde complète (inchangée) |
| N'importe quelle liste importable | **Coller** (⌘ V / Ctrl V hors champ de saisie) un tableau copié depuis Excel ouvre l'assistant directement |

## 3. L'assistant (fenêtre)

1. **Fichier** : choix de la liste (si ouvert depuis Réglages), dépôt du fichier ou collage, colonnes reconnues affichées, lien « Modèle Excel à remplir » (en-têtes + une ligne d'exemple d'atelier fictif). Classeur à plusieurs feuilles : choix de la feuille (liste devinée affichée).
2. **Colonnes** : chaque colonne du fichier (avec 3 valeurs d'exemple) → un champ OrfèSync ou « Ne pas importer ». Correspondance automatique (synonymes français, sans accents ni casse : « Prix TTC », « Matière », « Tour de doigt »…), corrigeable par une liste avec recherche. Champs obligatoires manquants signalés. Le réglage est **mémorisé** par jeu d'en-têtes (même fichier le mois suivant = rien à refaire). Deux colonnes vers un même champ texte (« Adresse 1 », « Adresse 2 ») : concaténées.
3. **Vérification** : prêtes / déjà présentes / en erreur, tableau ligne par ligne (cellule fautive en rouge, raison en clair), filtres. Doublons : **ignorer** (par défaut), **compléter les fiches existantes** (champs vides seulement, rien n'est écrasé) ou importer quand même. Stock de départ : rappel qu'il entre au journal comme un inventaire.
4. **Terminé** : créés / complétés / ignorés / en erreur, « Voir la liste », « Annuler cet import », **« Lignes à corriger (Excel) »** : les lignes refusées telles qu'elles étaient, avec une colonne « Erreur », à corriger puis réimporter.

## 4. Listes et champs

| Liste | Champs (obligatoires en gras) | Doublon | Remarques |
|---|---|---|---|
| Catalogue | **Modèle**, Collection, Catégorie, Déclinaison, Taille, Métal, Titre, Finition, Poids, Prix public, Prix pro, Référence, Temps de travail, Description | modèle + déclinaison + taille | Une ligne = une déclinaison ; les lignes d'un même modèle forment le modèle (créé s'il n'existe pas). Prix pro vide = prix public × coef. pro / coef. public des réglages |
| Pièces | **Désignation**, Référence, Modèle, Métal, Titre, Poids, Prix public, Prix pro, Coût de revient, Poinçonnée, Matière recyclée, Quantité | référence | Référence vide = attribuée (préfixe du modèle ou de la désignation). Quantité > 1 = série non suivie à l'unité. Entrée à l'atelier par un mouvement d'inventaire |
| Matières | **Nom**, Type, Métal, Titre, Forme, Dimensions, Unité, Stock de départ, Seuil d'alerte, Coût unitaire | nom | Type et unité déduits (métal → grammes, sinon pièces). Stock de départ = mouvement d'inventaire « Stock de départ (import) » |
| Clients | **Nom** (ou Nom complet « Camille DURAND » découpé), Prénom, Type, E-mail, Téléphone, Adresse, CP, Ville, Tours de doigt, Anniversaire, SIRET, TVA intra, Accepte les nouvelles, Notes | e-mail, sinon nom + prénom | SIRET ou TVA → boutique / pro |
| Dépenses | **Date**, Fournisseur, Libellé, Catégorie, **Montant TTC**, Moyen de paiement | date + montant + libellé | Montant négatif d'un relevé → positif |
| Fournisseurs | **Nom**, E-mail, Téléphone, Adresse | nom | Contreparties de type fournisseur |
| Commandes, Factures | export seul | — | Statut, client, avancement, total, encaissé |

Exports : mêmes colonnes que l'import (on peut exporter, corriger dans Excel, réimporter en « compléter »), plus les valeurs calculées : stock actuel d'une matière, statut et emplacement d'une pièce.

Conversions tolérantes : dates françaises, ISO, en toutes lettres ou numéro de série Excel ; montants « 1 234,50 € » ; poids « 3,2 », « 3,2 g », « 450 mg » ; titres « 750 », « 18k », « 18 carats », « 0,925 », « 92,5 % » ; oui/non, ✓, x ; téléphone dont Excel a mangé le 0 ; métal et catégorie par synonymes (« argent massif », « créoles », « BO »). Un métal précieux sans titre est refusé (garantie, livre de police).

## 5. Règles métier

- **Le stock ne se saisit jamais** : un stock de départ (matières, pièces) devient un mouvement `adjustment` hors stock → atelier, `docType: inventory`. Annuler l'import écrit le **contre-mouvement** ; le journal n'est jamais effacé.
- Les entrées de stock importées ne sont pas des acquisitions : **rien n'est écrit au livre de police**. Le traitement d'un stock existant de métal précieux à l'ouverture du livre est **à faire valider** par le bureau de garantie.
- Factures, devis, commandes, achats, ventes : **jamais importés** (numérotation, chaînage, mentions). Export seulement.
- Annulation : retire ce que l'import a créé et qui n'a pas servi depuis. Gardé : fiche modifiée depuis, pièce vendue / déposée / déplacée, matière consommée, modèle qui garde une déclinaison. Les fiches **complétées** ne sont pas annulées (dit dans l'assistant).
- Un import = un lot atomique (tout ou rien) journalisé dans `importBatches` (liste, source, créés, complétés). Fonctionne dans l'atelier d'exemple (base séparée).

## 6. Technique

- `packages/import` (TypeScript pur, testé ≥ 90 %) : lecture (`papaparse`, SheetJS chargé à la demande), conversions, correspondance automatique et mémorisation (`headerHash`), préparation et doublons, grilles d'export, CSV, XLSX, modèles.
- `apps/app/src/lib/domain/import.ts` : écriture d'un import (`commitImport`), annulation (`undoImport`), contexte d'export. `features/import/` : assistant, bouton de liste, carte de réglages, collage global.

## 7. Plus tard

- Import des commandes d'e-shop (Shopify, Etsy, Squarespace : fichiers de commandes) → ventes, en v1.1 (cf. PRD).
- Emplacement d'une pièce importée (en dépôt chez une boutique, au salon) : aujourd'hui tout entre à l'atelier, le dépôt se fait ensuite.
- Import des photos depuis un dossier d'images nommées par référence. (La première image d'un catalogue de boutique en ligne est déjà reprise comme photo du modèle : docs/11_ESHOP.md §3.)
- Recettes antérieures (année en cours avant OrfèSync) pour les seuils micro-BIC.
