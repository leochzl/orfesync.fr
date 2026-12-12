import type { HelpArticle } from '../types';

/**
 * Guides « Ventes » et « Ma compta » : boutique en ligne, commandes, clients, réparations, relances, compta.
 * Libellés en **gras** vérifiés dans le code de l'app le 2026-12-12.
 * Aucune règle juridique ou fiscale présentée comme certaine : renvoi à l'URSSAF, au bureau de garantie
 * ou à l'experte-comptable.
 */
const U = '2026-12-12';

export const VENTES: HelpArticle[] = [
  // ——————————————————————————————————————— Boutique en ligne
  {
    slug: 'boutique-en-ligne',
    title: 'Relier sa boutique en ligne',
    summary: 'Squarespace, Shopify, WooCommerce ou Etsy : vos ventes en ligne sortent du stock et entrent en compta, votre boutique affiche les pièces vraiment disponibles.',
    category: 'ventes',
    screens: ['/boutique', '/reglages', '/modeles'],
    keywords: ['boutique en ligne', 'e-shop', 'site', 'squarespace', 'shopify', 'woocommerce', 'wordpress', 'etsy', 'commandes en ligne', 'synchroniser', 'stock en ligne', 'export produits', 'import commandes', 'csv'],
    minutes: 6,
    updated: U,
    order: 7,
    body: `OrfèSync devient la référence de votre stock : une pièce existe une fois, qu’elle soit à l’atelier, en dépôt, au salon ou vendue en ligne. Tout passe par des fichiers que vous gardez en main : aucun mot de passe de votre boutique n’est demandé.

## Activer le module

1. **Réglages › Mes modules** : activez **Boutique en ligne** (ou **Réglages › Import & export**, carte **Boutique en ligne**, bouton **Activer**).
2. **Boutique en ligne** apparaît dans le menu **Ventes**.

Pour l’enlever du menu, désactivez-le dans **Mes modules** : rien n’est effacé.

## Relier la boutique (la première fois)

1. Ouvrez **Boutique en ligne**.
2. **1. Où vendez-vous en ligne ?** : choisissez **Squarespace**, **Shopify**, **WooCommerce** ou **Etsy**.
3. **2. Votre catalogue** : trois possibilités.
   - **Lire ma boutique** (Squarespace et Shopify) : collez l’adresse de votre page boutique, OrfèSync lit ce que voit un visiteur.
   - **Importer l’export…** : le fichier produits exporté depuis votre plateforme.
   - **Mon catalogue est déjà dans OrfèSync** : si vos modèles existent déjà.
4. L’assistant d’import s’ouvre : vérifiez les **Colonnes**, touchez **Vérifier**, puis **Importer**.

Chaque produit devient un modèle, chaque option (taille, longueur) une déclinaison, et chaque exemplaire en stock une pièce à l’atelier. Les identifiants de la boutique sont gardés pour lui renvoyer prix et stock.

> **Bon à savoir** — Une boutique en ligne n’indique ni le métal, ni le titre, ni le poids. Complétez-les ensuite sur vos [modèles](aide:creer-un-modele) : ils servent au prix de revient et au livre de police.

Si vos modèles existaient déjà, l’assistant propose **Compléter les fiches existantes** : seuls les champs vides sont remplis, et aucune pièce n’est créée en double.

## Importer les ventes en ligne

Carte **1. Ventes en ligne → OrfèSync** :

1. Exportez les commandes depuis votre plateforme (le détail est sous **Où cliquer ?**, et dans [Boutique en ligne : où cliquer](aide:boutique-en-ligne-par-plateforme)).
2. Touchez **Importer les commandes** et choisissez le fichier.
3. À la **Vérification**, OrfèSync annonce combien de commandes deviendront des ventes. Touchez **Importer**.

Chaque commande payée devient un ticket daté du jour de la commande :

- la pièce sort du stock de l’atelier ;
- une ligne s’ajoute au [livre de police](aide:livre-de-police) pour l’or, l’argent, le platine et le palladium ;
- le montant entre dans vos recettes (**Ma compta › Recettes**).

Les commandes remboursées, annulées ou non payées sont ignorées. Une commande déjà importée est reconnue (même numéro, même article) : elle n’est jamais vendue deux fois, vous pouvez donc réimporter une période qui chevauche la précédente.

> **Important** — OrfèSync ne prend que des pièces **disponibles à l’atelier** (ni en dépôt, ni au salon, ni réservées) et entrées **avant** la commande. Si aucune ne correspond, la ligne est signalée sans rien vendre : vérifiez votre stock.

Une commande remboursée **après** son import est signalée, mais la vente n’est pas modifiée automatiquement : enregistrez vous-même le retour de la pièce. Un import fait par erreur s’annule depuis l’écran de fin (**Annuler cet import**) ou plus tard dans **Réglages › Import & export** : les pièces reviennent à l’atelier et des contre-écritures s’ajoutent au livre de police.

## Renvoyer prix et stock à la boutique

1. Onglet **Produits** : l’interrupteur de chaque modèle le met **en ligne**. Seuls les modèles en ligne partent dans le fichier.
2. Les filtres **En ligne**, **À ajouter**, **À mettre à jour**, **Hors ligne**, **Tous** vous montrent où vous en êtes. **tout mettre en ligne** et **tout retirer** agissent sur les modèles affichés.
3. Carte **2. OrfèSync → …** : touchez **Fichier pour Squarespace** (ou **Shopify**, **WooCommerce**). Pour Etsy, **Quantités à reporter sur Etsy**.
4. Importez ce fichier dans votre plateforme (voir **Où cliquer ?**).

Le fichier contient, par déclinaison, le prix public et le nombre de pièces **disponibles à l’atelier** : celles en dépôt, au salon, réservées ou vendues n’y comptent pas. Les nouveaux produits arrivent masqués ou en brouillon : ajoutez photos et texte sur la boutique avant de les publier. Les photos ne sont pas exportées.

## Le bon rythme

Une fois par semaine, et après chaque salon : d’abord **1** (importer les commandes), puis **2** (renvoyer le fichier). Entre deux, une pièce vendue ailleurs peut rester affichée sur la boutique.

L’onglet **Ventes en ligne** liste les commandes importées et le total du mois, compté dans vos recettes.

> **Important** — Les ventes à distance au livre de police (identité et adresse de l’acheteur, date retenue) sont à faire valider par votre bureau de garantie. Les frais de port et les commissions de la plateforme ne sont pas importés : voyez avec votre experte-comptable comment les enregistrer.`,
  },
  {
    slug: 'boutique-en-ligne-par-plateforme',
    title: 'Boutique en ligne : où cliquer',
    summary: 'Les exports et imports à faire dans Squarespace, Shopify, WooCommerce et Etsy, plateforme par plateforme.',
    category: 'ventes',
    screens: ['/boutique'],
    keywords: ['squarespace', 'shopify', 'woocommerce', 'wordpress', 'etsy', 'export csv', 'import csv', 'commandes', 'produits', 'annonces', 'où cliquer'],
    minutes: 4,
    updated: U,
    order: 8,
    body: `Le principe est expliqué dans [Relier sa boutique en ligne](aide:boutique-en-ligne). Voici où cliquer sur chaque plateforme. Les menus des plateformes changent de temps en temps : si un libellé diffère, cherchez « Exporter » ou « Importer » dans l’aide de la plateforme.

## Squarespace

**Catalogue** (première fois) :

- soit l’adresse de votre page boutique (ex. https://votre-site.fr/shop) dans **Lire ma boutique** ;
- soit **Commerce → Produits → ⋯ → Exporter** (CSV), puis **Importer l’export Squarespace**.

**Commandes** : **Commerce → Commandes → Exporter les données → Télécharger CSV**. Choisissez la période depuis votre dernier import ; les commandes déjà importées sont reconnues de toute façon.

**Renvoyer prix et stock** : touchez **Fichier pour Squarespace**, puis dans Squarespace **Commerce → Produits → ⋯ → Importer** et choisissez le fichier. Les produits déjà présents sont mis à jour (prix, stock) ; les nouveaux arrivent masqués.

## Shopify

**Catalogue** :

- soit l’adresse de la boutique (ex. https://votre-boutique.myshopify.com) dans **Lire ma boutique** : le catalogue public est lu, sans le stock ;
- soit **Produits → Exporter → « Tous les produits »**, CSV, puis **Importer l’export Shopify**.

**Commandes** : **Commandes → Exporter**, choisissez la période, format CSV pour Excel.

**Renvoyer prix et stock** : touchez **Fichier pour Shopify**, puis **Produits → Importer**, choisissez le fichier et cochez **Remplacer les produits ayant le même identifiant**. Les nouveaux produits arrivent en brouillon.

> **Bon à savoir** — Shopify ne reprend le stock du fichier que si votre boutique a un seul emplacement.

## WooCommerce

Pas de lecture par adresse : tout passe par fichier.

**Catalogue** : dans WordPress, **Produits → Tous les produits → Exporter → « Générer le CSV »** (toutes les colonnes, tous les types de produits), puis **Importer l’export WooCommerce**. Les en-têtes en français ou en anglais sont reconnus.

**Commandes** : **WooCommerce → Statistiques → Commandes**, choisissez la période, **Télécharger**. Un export « une ligne par article » (avec référence et quantité), fourni par une extension d’export, est plus précis : OrfèSync le reconnaît aussi.

**Renvoyer prix et stock** : touchez **Fichier pour WooCommerce**, puis **Produits → Tous les produits → Importer**, choisissez le fichier et cochez **Mettre à jour les produits existants**. Seuls le nom, le prix, le stock et les déclinaisons sont envoyés : vos photos, descriptions et catégories restent intactes.

## Etsy

Pas de lecture par adresse.

**Catalogue** : **Gérer ma boutique → Paramètres → Options → Télécharger les données → Annonces** (CSV), puis **Importer l’export Etsy**.

**Commandes** : **Gérer ma boutique → Paramètres → Options → Télécharger les données → Commandes**, type **Articles commandés**, choisissez le mois, **Télécharger**.

**Renvoyer le stock** : Etsy n’importe pas de fichier. Touchez **Quantités à reporter sur Etsy** : la liste donne, annonce par annonce, la quantité à indiquer dans **Gérer ma boutique → Annonces**.

> **Astuce** — Sur chaque carte de l’écran **Boutique en ligne**, le lien **Où cliquer ?** rappelle ces étapes pour votre plateforme.`,
  },

  // ——————————————————————————————————————— Commandes
  {
    slug: 'commande-sur-mesure',
    title: 'Suivre une commande sur-mesure',
    summary: 'De la demande à la facture : étapes, devis, acompte, matière de la cliente, statuts et suivi par e-mail.',
    category: 'ventes',
    screens: ['/commandes', '/factures', '/clients'],
    keywords: ['commande', 'sur-mesure', 'création', 'transformation', 'devis', 'acompte', 'matière cliente', 'or de la cliente', 'étapes', 'statut', 'livraison', 'suivi'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `Une commande rassemble tout ce qui concerne une pièce faite pour quelqu’un : étapes, photos, devis, factures et matière confiée.

## Créer la commande

1. **Commandes › Nouvelle commande** (ou le bouton **Commande** sur la fiche du client).
2. **Cliente ou client** : choisissez-la, ou touchez **Nouveau** pour la créer.
3. Choisissez le type : **Création**, **Sur-mesure**, **Transformation** ou **Réparation**. Chaque type propose ses étapes (par exemple pour le sur-mesure : rendez-vous et mesures, dessin validé, devis accepté, acompte reçu, fabrication, essayage, finitions, livraison).
4. **Titre**, date **Pour le** et **Notes** (tour de doigt, pierre, budget…).
5. **Créer la commande**.

## Avancer étape par étape

Sur la fiche, cochez chaque étape faite. Ajoutez-en (**Ajouter une étape**) ou retirez celles qui ne servent pas. Dans **Photos**, gardez croquis, pièce d’origine et rendu final.

Le **Statut** se change à droite : **En cours**, **Prête**, **Livrée** ou **Annulée**. Une commande **Prête** remonte dans **Ma journée** (« Livrer … ») ; une commande en retard sur sa date aussi.

## Devis et acompte

Carte **Devis et factures** :

1. **Faire le devis** : un devis prérempli s’ouvre. Ajoutez les lignes, puis **Émettre…** et envoyez-le (**Envoyer par e-mail**).
2. Devis accepté : ouvrez-le et touchez **Facture d’acompte…**, indiquez le pourcentage (30 % proposé), puis émettez la facture d’acompte.
3. À la livraison : **Transformer en facture** depuis le devis. Les acomptes déjà facturés sont déduits automatiquement.

Sans devis, **Facture sans devis** crée directement la facture. Le détail est dans [Faire une facture](aide:faire-une-facture).

> **Astuce** — Un devis émis depuis plus de 7 jours sans suite apparaît dans **Ma journée** (« Devis sans réponse »).

## La matière de la cliente

Pour une **Transformation** (ou dès qu’une matière est reçue), la carte **Matière de la cliente** apparaît :

1. **Réception** : pesez et enregistrez la matière apportée. Elle reste sa propriété et entre au [livre de police](aide:livre-de-police) si c’est un métal précieux.
2. À la livraison, **Restituer / intégrer** : choisissez **Intégrée à la pièce livrée** ou **Restituée à la cliente**, saisissez le poids, **Valider**.

Si vous passez la commande en **Livrée** avec de la matière encore à l’atelier, OrfèSync vous le rappelle.

## Tenir la cliente au courant

**Suivi par e-mail › Envoyer le suivi** prépare un message avec les étapes faites et la suivante. Relisez-le, puis **Envoyer**. Il faut une adresse e-mail sur la fiche du client.

> **Bon à savoir** — Une commande qui a des documents émis ou de la matière reçue ne se supprime pas : passez-la en **Annulée**.`,
  },
  {
    slug: 'reparations-et-prestations',
    title: 'Réparations et prestations',
    summary: 'Suivre une réparation, une mise à taille ou une transformation, et la facturer en prestation.',
    category: 'ventes',
    screens: ['/commandes', '/factures'],
    keywords: ['réparation', 'prestation', 'mise à taille', 'soudure', 'sertissage', 'chaîne cassée', 'gravure', 'transformation', 'service', 'nature'],
    minutes: 3,
    updated: U,
    order: 2,
    body: `Une réparation se suit comme une commande, avec ses propres étapes, et se facture en **Prestation** plutôt qu’en vente de bijou.

## Enregistrer la réparation

1. **Commandes › Nouvelle commande**, choisissez le client.
2. Type **Réparation** (soudure, mise à taille, sertissage, chaîne cassée…). Étapes proposées : diagnostic, devis accepté, réparation, livraison.
3. Donnez un titre clair (« Chaîne cassée, fermoir à changer ») et la date **Pour le**.
4. **Créer la commande**. Ajoutez une photo du bijou à son arrivée dans **Photos** : utile en cas de question au retrait.

Le bijou de la cliente n’entre pas dans votre stock : rien à saisir dans **Pièces & stock**.

## Devis, si besoin

Pour une réparation importante, **Faire le devis** depuis la commande, puis **Transformer en facture** une fois le travail fait. Pour une petite réparation, **Facture sans devis** suffit.

## Facturer en prestation

Depuis une commande de type **Réparation** ou **Transformation**, la première ligne de la facture est déjà en nature **Prestation**. Sur une facture libre, choisissez la nature de chaque ligne :

- **Vente de bijou** : un bijou vendu (création, pièce du stock) ;
- **Prestation** : réparation, transformation, gravure, mise à taille…

Une même facture peut mélanger les deux (un bijou neuf et une gravure, par exemple). Les totaux **Ventes de bijoux** et **Prestations** s’affichent séparément.

## Pourquoi c’est important

Ventes et prestations sont additionnées à part dans **Ma compta** (onglets **Recettes** et **URSSAF**), car elles ne se déclarent pas de la même façon. Voir [Déclarer son chiffre d’affaires à l’URSSAF](aide:declarer-urssaf).

> **Important** — Le classement d’une opération en vente ou en prestation dépend de votre activité. En cas de doute (une transformation avec fourniture de métal, par exemple), demandez à votre experte-comptable.

## Une transformation avec son or

Si la cliente apporte son métal, utilisez le type **Transformation** : la carte **Matière de la cliente** permet de peser la matière à la réception et d’indiquer à la livraison ce qui a été intégré ou restitué. Voir [Suivre une commande sur-mesure](aide:commande-sur-mesure).`,
  },

  // ——————————————————————————————————————— Clients
  {
    slug: 'clients',
    title: 'Le fichier clients',
    summary: 'Particuliers et boutiques : coordonnées, tours de doigt, historique d’achats, commandes, dépôts et export.',
    category: 'ventes',
    screens: ['/clients'],
    keywords: ['client', 'cliente', 'fichier clients', 'particulier', 'boutique', 'professionnel', 'dépositaire', 'tour de doigt', 'historique', 'export', 'excel', 'import'],
    minutes: 3,
    updated: U,
    order: 10,
    body: `**Clients** rassemble les particuliers et les boutiques avec qui vous travaillez. Une boutique est aussi votre dépositaire quand vous lui confiez des pièces.

## Ajouter un client

1. **Clients › Nouveau client** (ou **Nouveau** depuis une commande ou une facture).
2. Choisissez **Particulier** ou **Boutique, professionnel**.
3. Renseignez au moins le nom. Pour une boutique : raison sociale, SIRET et n° de TVA intracommunautaire si vous les avez.
4. **Ajouter** : la fiche s’ouvre.

Les deux onglets **Particuliers** et **Boutiques** séparent vos listes ; la recherche porte sur le nom, l’e-mail, le téléphone et la ville.

## La fiche

- **Coordonnées** : modifiables à tout moment, puis **Enregistrer**. Pour un particulier : **Tours de doigt** (séparés par des virgules), **Anniversaire**, **Notes** (goûts, allergies au nickel…), et l’accord pour recevoir des nouvelles de l’atelier.
- **Commandes** : toutes ses commandes et leur statut. **Nouvelle** en crée une.
- **Devis et factures** : chaque document avec son statut (payée, en retard…).
- **Bijoux achetés** : les bijoux facturés, avec leur référence.
- En haut, le total facturé, et les boutons **Commande**, **Devis** et **Facture**.

Dans la liste, un montant en rouge signale ce qui reste dû.

## Les boutiques

Sur la fiche d’une boutique, **Conditions de dépôt par défaut** : commission ou prix pro, durée du dépôt, rythme du relevé, conditions particulières. Elles sont reprises à chaque nouveau dépôt. La carte **Dépôts** liste tous ses dépôts. Voir [Déposer des bijoux en boutique](aide:deposer-en-boutique).

## Exporter ou importer

Bouton **Importer / Exporter** de la liste :

- **Excel (.xlsx)** ou **CSV (point-virgule)** exporte la liste affichée (onglet et recherche compris) ;
- **Depuis un fichier Excel ou CSV** ou **Coller un tableau** importe un fichier existant. Voir [Importer ses données](aide:importer-ses-donnees).

> **Bon à savoir** — Un client qui a des documents émis, des commandes ou des dépôts ne se supprime pas : il reste dans l’historique.

> **Important** — Ce fichier contient des données personnelles. Ne gardez que ce qui vous sert, et n’envoyez des nouvelles qu’aux personnes qui l’ont accepté.`,
  },

  // ——————————————————————————————————————— Relances
  {
    slug: 'relances-impayes',
    title: 'Relancer une facture impayée',
    summary: 'Repérer les factures en retard et envoyer une relance polie, avec le PDF joint.',
    category: 'ventes',
    screens: ['/factures', '/aujourdhui', '/clients'],
    keywords: ['relance', 'impayé', 'retard', 'rappel', 'paiement', 'échéance', 'facture en retard', 'encaisser', 'reste dû'],
    minutes: 2,
    updated: U,
    order: 4,
    body: `OrfèSync suit les échéances de vos factures et vous propose une relance au bon moment. Rien ne part sans votre accord.

## Repérer les retards

- **Factures** : une facture passe **En retard** dès le lendemain de son échéance. L’onglet **En retard** et l’encart **En retard** (montant total) ; l’onglet **À encaisser** liste tout ce qui attend un paiement.
- **Clients** : le montant dû s’affiche en rouge sur la liste.

L’échéance d’une facture vient du **Délai de paiement (jours)** de **Réglages › Atelier** (30 jours par défaut), modifiable facture par facture.

## Envoyer la relance

1. Ouvrez la facture.
2. La carte **Relance n° 1 à envoyer** apparaît 7 jours après l’échéance (puis n° 2 à 15 jours, n° 3 à 30 jours), avec le nombre de jours de retard et le reste dû.
3. Au même moment, **Ma journée** affiche une ligne **Relancer …** pour cette facture : les deux suivent la même règle.
4. **Envoyer la relance** : un message courtois est prêt, avec la facture en PDF. Relisez, ajustez, **Envoyer**.

Hors connexion, l’e-mail part dès le retour du réseau. Les dates des relances envoyées s’affichent sous la carte. Une fois la relance envoyée, la carte et la ligne de Ma journée disparaissent jusqu’au palier suivant ; une relance envoyée en retard (par exemple à 20 jours) compte pour le palier déjà passé, la suivante attend 30 jours.

## Quand le paiement arrive

Sur la facture, **Enregistrer un paiement** : montant, date et mode. La facture passe en **Payée** (ou **Payée en partie**) et l’encaissement entre dans **Ma compta › Recettes**. Une saisie erronée se supprime depuis la liste des paiements.

> **Astuce** — Pour un litige ou une erreur de prix, ne modifiez pas la facture : faites un avoir (**Faire un avoir**), voir [Faire une facture](aide:faire-une-facture).

> **Important** — Pénalités de retard, indemnité forfaitaire et recouvrement obéissent à des règles précises. Vérifiez les mentions de vos factures et la marche à suivre avec votre experte-comptable.`,
  },

  // ——————————————————————————————————————— Ma compta
  {
    slug: 'ma-compta',
    title: 'Ma compta en un coup d’œil',
    summary: 'Livre des recettes, dépenses avec justificatif, registre des achats, relevé bancaire, URSSAF, seuils et exports pour l’experte-comptable.',
    category: 'compta',
    screens: ['/compta'],
    keywords: ['compta', 'comptabilité', 'recettes', 'dépenses', 'justificatif', 'ticket', 'achats', 'registre', 'seuils', 'export', 'experte-comptable', 'csv', 'micro-entreprise'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `**Ma compta** tient vos livres au fil de vos ventes et de vos achats. Ce sont des estimations à faire valider par votre experte-comptable : OrfèSync prépare, elle vérifie.

Choisissez l’année en haut à droite. Six onglets :

## Recettes

Le **Livre des recettes** de l’année : chaque encaissement, dans l’ordre chronologique, avec la référence, le client, la nature (vente, prestation ou mixte) et le mode de paiement. En haut : **Encaissé**, **Dont ventes de bijoux**, **Dont prestations**.

Il se remplit tout seul avec :

- les paiements enregistrés sur vos factures et factures d’acompte ;
- les remboursements d’avoirs (en négatif) ;
- les tickets de caisse (salons, ventes à l’atelier, ventes en ligne importées).

Une facture émise mais non payée n’y figure pas : c’est l’encaissement qui compte. Pensez à **Enregistrer un paiement** sur la facture.

## Dépenses & achats

1. Touchez **Dépense**.
2. Renseignez **Date**, **Montant TTC**, **Fournisseur**, **Libellé**, **Catégorie** (fournitures, outillage, salons et marchés, emballages…) et **Paiement**.
3. **Justificatif** : touchez **Ticket** pour photographier la facture ou le ticket.
4. **Enregistrer**.

Une dépense sans photo est marquée « sans justificatif ». Touchez une dépense pour la modifier ou la supprimer. Le bouton d’import à côté de **Dépense** reprend une liste depuis Excel.

Le **Registre des achats** dessous additionne vos dépenses et vos achats de matière (fournisseurs, rachats à des particuliers) saisis dans **Achats & récupérations** : inutile de les ressaisir.

## Relevé

Importez le relevé de votre compte pro (CSV ou OFX) : chaque opération est rapprochée d’une facture, d’un versement, d’une dépense ou d’un achat, ou classée en un clic. Voir [Importer et classer son relevé bancaire](aide:releve-bancaire).

## URSSAF

Les montants de chiffre d’affaires à déclarer sur la période, ventes et prestations séparées, et une estimation des cotisations. Voir [Déclarer son chiffre d’affaires à l’URSSAF](aide:declarer-urssaf).

## Seuils

Votre chiffre d’affaires encaissé de l’année comparé aux seuils (micro-entreprise, franchise de TVA), avec une jauge et un message quand vous vous en approchez.

## Exports

**Pour votre experte-comptable** : **Livre des recettes**, **Registre des achats** et **Factures et avoirs** de l’année, en CSV (ouverts par n’importe quel tableur). **Contrôle de la numérotation** vérifie qu’aucun numéro de facture ne manque ni n’est en double.

> **Important** — Taux et seuils sont des paramètres datés, affichés à titre indicatif. Ils ne remplacent ni votre espace URSSAF ni le conseil de votre experte-comptable.`,
  },
];
