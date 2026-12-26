import type { HelpArticle } from '../types';

/**
 * Guides Atelier, Catalogue et registres (matières, achats fournisseur, modèles, pièces, inventaire,
 * garantie, certificats). Libellés en **gras** vérifiés dans l'app le 2026-12-12.
 */
const U = '2026-12-12';

export const ATELIER: HelpArticle[] = [
  // ——————————————————————————————————————— Atelier
  {
    slug: 'matieres-et-stock',
    title: 'Matières et stock',
    summary: 'Créer vos matières, saisir le stock de départ, lire le journal des mouvements et corriger une erreur sans rien effacer.',
    category: 'atelier',
    screens: ['/matieres'],
    keywords: ['matière', 'stock', 'métal', 'fil', 'plaque', 'grenaille', 'fournitures', 'emballages', 'journal', 'mouvement', 'contre-mouvement', 'corriger', 'stock de départ', 'seuil', 'alerte', 'cours', 'poids fin', 'valeur'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `Dans **Matières**, vous ne tapez jamais un stock : il se calcule à partir du journal des mouvements (achats, fontes, lots, inventaires).

## Créer une matière

1. **Matières › Nouvelle matière**.
2. **Type** : **Métaux**, **Fournitures** ou **Emballages**.
3. Pour un métal : **Métal**, **Titre**, **Forme** (fil, plaque, grenaille…) et **Dimensions**. Le **Nom** se propose tout seul.
4. Pour une fourniture : **Unité de stock** (pièces ou centimètres).
5. Facultatif : **Seuil d’alerte** (alerte sur Ma journée quand le stock de l’atelier passe dessous) et **Coût habituel**, utilisé pour le coût de revient.
6. **Stock de départ (facultatif)** : ce que vous avez aujourd’hui. Il s’écrit au journal comme un ajustement « Stock initial ».
7. **Créer la matière**.

> **Astuce** — Une matière se crée aussi au passage d’un achat : inutile de tout préparer à l’avance. Pour une longue liste, **Importer / Exporter** accepte un fichier Excel avec une colonne de stock de départ ([Importer ses données](aide:importer-ses-donnees)).

## Lire la fiche d’une matière

Cliquez une ligne : la fiche montre le **Stock à l’atelier**, **Tous emplacements**, le **Poids fin** et la **Valeur au cours** pour l’or, l’argent, le platine et le palladium. **Stock par emplacement** détaille où se trouve la matière.

Le cours du jour est récupéré automatiquement quand vous êtes connectée, s’il est disponible ; vous le retrouvez dans la carte **Cours du jour** de Ma journée. Vous pouvez aussi le saisir vous-même dans **Réglages › Mes prix**, carte **Cours des métaux** (voir [Configurer son atelier](aide:configurer-son-atelier)). S’il manque, la valeur affiche « — ».

La matière confiée par une cliente n’est jamais comptée dans votre stock ni dans sa valeur : elle apparaît à part sur la fiche.

## Le journal des mouvements

Chaque ligne dit ce qui s’est passé (**Achat fournisseur**, **Mise en fonte**, **Consommation (fabrication)**, **Ajustement d’inventaire**…), d’où vers où, la quantité et le prix. **Voir le document** ouvre l’achat ou la fonte d’origine.

## Corriger une erreur

1. Sur la ligne fautive, touchez **Corriger**.
2. Indiquez le **Motif** (« erreur de pesée »…), puis **Écrire le contre-mouvement**.
3. Saisissez ensuite le bon mouvement (nouvel achat, nouvelle pesée).

La ligne d’origine reste visible, barrée et marquée **Annulé** ; le contre-mouvement apparaît à côté. Pour une fonte, le bouton devient **Corriger depuis le lot**.

> **Bon à savoir** — Un écart constaté à la pesée se règle avec **Inventaire** sur la fiche : voir [Faire un inventaire](aide:inventaire). Un stock négatif signale presque toujours un achat ou un stock de départ oublié.`,
  },
  {
    slug: 'acheter-a-un-fournisseur',
    title: 'Enregistrer un achat fournisseur',
    summary: 'Fil, plaque, grenaille, fermoirs : la matière achetée entre en stock avec son prix, et au livre de police pour les métaux précieux.',
    category: 'atelier',
    screens: ['/achats', '/matieres'],
    keywords: ['achat', 'fournisseur', 'facture fournisseur', 'fil', 'plaque', 'grenaille', 'fournitures', 'apprêts', 'réassort', 'commande matière'],
    minutes: 2,
    updated: U,
    order: 2,
    body: `Un achat fournisseur fait entrer la matière en stock, avec son prix d’achat. Il se distingue de l’achat de vieux bijoux à un particulier, qui demande une pièce d’identité.

## Pas à pas

1. **Achats & récupérations › Fournisseur**.
2. **Fournisseur** : choisissez-le dans la liste ou laissez **+ Nouveau fournisseur** et remplissez **Raison sociale**, adresse, e-mail.
3. Notez le **N° de facture du fournisseur** et la **Date de l’achat** (une facture reçue en retard garde sa vraie date).
4. **Matières achetées** : pour chaque ligne, choisissez la **Matière** (ou **+ Nouvelle matière**), puis le **Poids** (ou la quantité) et le **Prix payé**. **Ajouter une ligne** pour la suivante.
5. **Paiement** : **Mode de paiement** et **Référence**.
6. **Vérifier et valider**, relisez l’aperçu, puis **Valider**.

La matière entre à l’atelier et le prix sert au coût de revient. Pour l’or, l’argent, le platine et le palladium, une écriture d’entrée s’ajoute au [livre de police](aide:livre-de-police) si **Métaux précieux** est activé.

## Une erreur dans l’achat

Un achat validé ne se modifie pas. Ouvrez-le et touchez **Annuler l’achat** : chaque ligne reçoit un contre-mouvement (et une contre-écriture au livre), puis ressaisissez l’achat juste.

> **Astuce** — Pour des vieux bijoux achetés à un particulier, suivez plutôt [Acheter de vieux bijoux à un particulier](aide:acheter-vieux-bijoux).`,
  },

  // ——————————————————————————————————————— Catalogue
  {
    slug: 'creer-un-modele',
    title: 'Créer un modèle et ses déclinaisons',
    summary: 'Modèle, tailles et finitions, poids de référence, nomenclature et prix calculé : la fiche qui sert à chaque lot.',
    category: 'catalogue',
    screens: ['/modeles'],
    keywords: ['modèle', 'déclinaison', 'taille', 'finition', 'poids de référence', 'nomenclature', 'fournitures', 'prix calculé', 'prix public', 'prix pro', 'coefficient', 'collection', 'photo', 'prix à revoir'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `Un modèle, c’est une création que vous refaites : une bague, un collier. Ses déclinaisons (tailles, métal, finition) portent le poids et le prix. Une pièce unique est un modèle à une seule déclinaison.

## Créer le modèle

1. **Modèles › Nouveau modèle**.
2. **Nom**, **Catégorie**, **Collection** (facultatif) et **Préfixe des références** (laissez vide pour le déduire du nom).
3. **Créer le modèle** : sa fiche s’ouvre.
4. Dans **Le modèle**, ajoutez des **Photos**, une **Description** et le **Temps par pièce (min)**. **Enregistrer**.

## Ranger par catégorie et collection

**Modèles › Catégories & collections** : ajoutez, renommez, ordonnez, désactivez ou supprimez vos catégories (bague, collier…) et vos collections (saisons, séries). Supprimer un rangement ne supprime jamais ses modèles. Avec votre site OrfèSync, cette liste fait aussi le menu de la boutique : pensez à **Publier sur le site** après un changement.

## Décrire la nomenclature

**Nomenclature** liste la matière et les fournitures pour UNE pièce : 4 g d’argent 925 en fil, un fermoir, un anneau… **Ajouter une matière**, puis **Enregistrer la nomenclature**. Elle sert au prix calculé et aux quantités proposées dans un lot ; la matière réelle se pèse au lot.

## Ajouter les déclinaisons

1. Dans **Déclinaisons**, touchez **Déclinaison**.
2. **Libellé** (ex. « T54 · argent poli »), **Taille**, **Finition, pierre**, **Métal** et **Titre**.
3. **Poids de référence** : le poids d’une pièce finie.
4. Si une taille consomme plus, cochez **Nomenclature propre à cette déclinaison**.
5. **Prix** : **Calculé** (mis à jour à chaque lot) ou **Fixé à la main**, avec **Prix pro** et **Prix public**.
6. **Ajouter**. Les icônes de la ligne permettent de **Dupliquer** une déclinaison pour aller plus vite.

## Le prix calculé

Pour chaque déclinaison, le tableau montre le **Revient**, le prix **Calculé (pro / public)** et le prix **Actuel**. Le calcul : matière (au cours du jour, sinon au coût d’achat) et fournitures, plus le temps au taux horaire, multipliés par vos coefficients de **Réglages › Mes prix**. L’icône **Appliquer le prix calculé** reprend le calcul.

> **Bon à savoir** — Quand le prix public actuel passe nettement sous le prix calculé (par exemple après une hausse du cours), l’écart s’affiche en rouge sur la déclinaison et le modèle porte **Prix à revoir** dans la liste. Vous décidez ensuite, modèle par modèle.

Pour fabriquer, touchez **Nouveau lot** en haut de la fiche : voir [Lancer un lot de fabrication](aide:lancer-un-lot).`,
  },
  {
    slug: 'pieces-et-stock',
    title: 'Suivre ses pièces',
    summary: 'Statut, emplacement, réservation et historique de chaque pièce, calculés à partir du journal.',
    category: 'catalogue',
    screens: ['/pieces'],
    keywords: ['pièce', 'stock', 'statut', 'emplacement', 'réserver', 'réservation', 'historique', 'référence', 'poids réel', 'poinçonnée', 'export', 'vendue', 'en dépôt', 'manquante', 'retrouvée', 'étiquette', 'prix changé'],
    minutes: 3,
    updated: U,
    order: 2,
    body: `Chaque pièce naît d’un lot de fabrication, avec une référence unique et un QR code. Son statut et son emplacement ne se saisissent pas : ils se déduisent des mouvements.

## La liste Pièces & stock

Filtrez par statut, par emplacement ou par modèle, ou cherchez une référence. Le haut de la liste donne le nombre de pièces en stock et leur valeur au prix public.

Les statuts : **À l’atelier**, **Réservée**, **En dépôt**, **Au salon**, **Chez la cliente**, **À la garantie**, **Vendue**, **Manquante**, **Sortie du stock**.

Cochez des pièces pour **Étiquettes** ou **Mettre en dépôt** d’un coup.

**Étiquettes à imprimer (N)**, en haut de la liste, montre les pièces en stock dont l’étiquette n’a jamais été imprimée ou dont le prix a changé depuis (mention « prix changé depuis l’étiquette » sur la ligne). **Tout imprimer** les envoie à l’impression : voir [Étiquettes et scan](aide:etiquettes-et-scan).

## La fiche d’une pièce

Touchez une pièce pour ouvrir sa fiche :

- photo, QR code, modèle, lot d’origine, **Emplacement** et **Étiquette** (imprimée le …, ou jamais imprimée) ;
- **Poids réel** (à peser, la référence du modèle est rappelée), **Prix public**, **Prix pro**, puis **Enregistrer** ;
- pour les métaux précieux : **Poinçonnée** et **Métal recyclé** ;
- **Historique** : tous les mouvements de la pièce, corrections comprises.

Les boutons du haut : **Vendre**, **Mettre en dépôt**, **Réserver**, **Étiquette** et, avec les métaux précieux, **Certificat**.

## Réserver une pièce

1. Sur la fiche, **Réserver**.
2. **Pour** : la cliente (facultatif), et une **Note** (« passe la chercher samedi »).
3. **Réserver**. La pièce reste à sa place, marquée réservée.

Pour libérer la pièce : **Lever la réservation**.

## Une pièce manquante est retrouvée

1. Ouvrez la fiche de la pièce (statut **Manquante**), ou scannez-la.
2. **Retrouvée** : choisissez **Retrouvée à** (l’atelier par défaut) et une **Raison** (« rangée au mauvais endroit »).
3. **Enregistrer « Retrouvée »**.

La sortie « manquante » est annulée par un contre-mouvement : la pièce retrouve son statut d’avant. Retrouvée ailleurs que là où elle avait disparu, elle y est transférée. L’historique garde les deux lignes.

## Exporter la liste

**Importer / Exporter › Excel (.xlsx)** ou **CSV (point-virgule)** : la liste des pièces avec statut et emplacement.

> **Bon à savoir** — Pour vérifier qu’une pièce est bien là où le journal la place, faites un [inventaire au scanner](aide:inventaire). Pour imprimer les étiquettes, voir [Étiquettes et scan](aide:etiquettes-et-scan).`,
  },
  {
    slug: 'inventaire',
    title: 'Faire un inventaire',
    summary: 'Scanner les pièces d’un emplacement, enregistrer les manquantes, et ajuster le stock d’une matière après pesée.',
    category: 'catalogue',
    screens: ['/scanner', '/pieces', '/matieres'],
    keywords: ['inventaire', 'scanner', 'scan', 'manquante', 'pesée', 'ajustement', 'écart', 'comptage', 'fin d’année', 'vérifier le stock'],
    minutes: 3,
    updated: U,
    order: 4,
    body: `Deux inventaires différents : celui des pièces, au scanner, et celui des matières, à la balance. Dans les deux cas, OrfèSync compare avec ce que dit le journal et écrit l’écart comme un mouvement motivé.

## Inventaire des pièces

1. **Pièces & stock › Inventaire** (ou **Scanner**, mode **Inventaire**).
2. Choisissez l’**Emplacement** : l’atelier, une boutique, un salon. Le compteur indique les pièces retrouvées sur les pièces attendues.
3. Passez le téléphone au-dessus de chaque étiquette. Une étiquette abîmée ? Tapez la référence à la main.
4. **Terminer l’inventaire** : le bilan liste les pièces **Non retrouvées** et celles **Inattendues à cet emplacement**.
5. Décochez les pièces que vous savez ailleurs, puis **Enregistrer … manquante(s)** (ou **Terminer** si tout est là).

Les pièces enregistrées sortent du stock avec le statut **Manquante**. Une pièce inattendue ouvre sa fiche : souvent, un dépôt ou un retour n’a pas été saisi.

Pendant le scan, **Encore à trouver (N)** déplie la liste des pièces attendues pas encore scannées. Le scan en cours reste sur le téléphone jusqu’à **Terminer l’inventaire**, même si l’écran se verrouille.

## Une pièce manquante réapparaît

Scannez-la (mode **Inventaire**, **Caisse** ou **Dépôt**) ou ouvrez sa fiche, puis **Retrouvée** : choisissez **Retrouvée à** et une **Raison**, puis **Enregistrer « Retrouvée »**. La sortie est annulée par un contre-mouvement, rien n’est effacé. Voir [Suivre ses pièces](aide:pieces-et-stock).

> **Astuce** — **Continuer à scanner** referme le bilan sans rien écrire : pratique si un tiroir a été oublié.

## Inventaire d’une matière

1. **Matières**, ouvrez la matière, puis **Inventaire**.
2. Choisissez l’**Emplacement** s’il y en a plusieurs. Le **Stock calculé** s’affiche.
3. Saisissez le **Poids constaté à la pesée** (ou la **Quantité comptée**) : l’écart apparaît.
4. **Motif** (obligatoire) : pesée d’inventaire, chute perdue…
5. **Enregistrer l’écart**.

Un **Ajustement d’inventaire** s’ajoute au journal ; rien n’est effacé.

> **Bon à savoir** — Pour un inventaire de fin d’exercice, demandez à votre experte-comptable ce qu’elle attend (date, valorisation) : OrfèSync fournit les quantités et les exports, pas la règle comptable.`,
  },

  // ——————————————————————————————————————— Administratif
  {
    slug: 'envoyer-au-poinconnage',
    title: 'Envoyer des pièces au poinçonnage',
    summary: 'Préparer un envoi au bureau de garantie, puis réceptionner les pièces poinçonnées.',
    category: 'administratif',
    screens: ['/registres'],
    keywords: ['garantie', 'bureau de garantie', 'poinçon', 'poinçonnage', 'poinçonnée', 'envoi', 'réception', 'poinçon de maître', 'déclaration d’existence'],
    minutes: 2,
    updated: U,
    order: 2,
    body: `Avec **Métaux précieux** activé, l’onglet **Registres › Garantie** suit vos envois au bureau de garantie. Il rappelle en tête votre bureau de rattachement, votre déclaration d’existence et votre poinçon de maître, saisis dans **Réglages › Atelier**.

## Envoyer

1. Pesez d’abord les pièces : sans **Poids réel**, elles ne peuvent pas figurer au livre de police.
2. **Registres › Garantie › Nouvel envoi**.
3. **Date d’envoi**, puis cochez les pièces. Seules apparaissent les pièces en métal précieux, à l’atelier, pas encore poinçonnées.
4. **Envoyer … pièce(s)**.

Les pièces passent au statut **À la garantie** et une écriture de sortie s’ajoute au [livre de police](aide:livre-de-police) pour chacune.

## Réceptionner

1. Sur la ligne de l’envoi, **Réceptionner**.
2. **Reçu le** et, pour mémoire, les **Frais de garantie**.
3. **Réceptionner**.

Les pièces reviennent à l’atelier, marquées **Poinçonnée**, et l’entrée s’inscrit au livre.

> **Bon à savoir** — Les frais notés ici ne passent pas en comptabilité : saisissez la dépense dans [Ma compta](aide:ma-compta).

> **Important** — Les règles du poinçonnage (seuils de poids, métaux concernés, formalités d’envoi) relèvent du bureau de garantie : vérifiez-les auprès de lui. OrfèSync garde la trace des envois et des retours.`,
  },
  {
    slug: 'certificats',
    title: 'Remettre un certificat d’authenticité',
    summary: 'Émettre un certificat numéroté pour une pièce vendue, le télécharger en PDF et l’envoyer à la cliente.',
    category: 'administratif',
    screens: ['/registres', '/factures', '/pieces'],
    keywords: ['certificat', 'authenticité', 'garantie', 'recyclé', 'poinçon', 'pdf', 'e-mail', 'cliente', 'cadeau'],
    minutes: 2,
    updated: U,
    order: 3,
    body: `Le certificat d’authenticité accompagne un bijou vendu : photo, désignation, métal, titre, poids, poinçons, origine recyclée et QR vers votre vitrine. Il est numéroté et figé à l’émission. Aucune valeur d’assurance n’y figure.

## Émettre un certificat

1. Depuis la fiche de la pièce (**Pièces & stock**), touchez **Certificat**. Ou, depuis la facture de la vente, touchez l’icône **Certificat d’authenticité** sur la ligne de la pièce.
2. La fenêtre **Certificat d’authenticité** s’ouvre.
3. Vérifiez la **Désignation** et les **Poinçons** (poinçon de maître et, si la pièce est poinçonnée, poinçon de garantie).
4. **Métal recyclé** est coché d’office si la pièce vient d’un lingot de fonte ou si sa fiche l’indique. Décochez si besoin.
5. **Émettre et télécharger** : le PDF s’enregistre.

> **Astuce** — Ajoutez une photo sur la fiche de la pièce avant d’émettre : elle figure sur le certificat. Le QR vers votre vitrine apparaît dès que [Ma vitrine](aide:publier-sa-vitrine) a une adresse.

## L’envoyer par e-mail

Dans la même fenêtre, sous **Déjà émis**, touchez l’enveloppe **Envoyer par e-mail**. L’adresse de la cliente est reprise de la facture. Relisez le **Message**, puis **Envoyer** : le PDF est joint. Hors connexion, l’e-mail part au retour du réseau.

## Retrouver les certificats

**Registres › Certificats** liste tous les certificats émis : numéro, date, pièce, métal, poids, origine. Les boutons de chaque ligne retéléchargent le PDF ou l’envoient par e-mail.

> **Important** — Un certificat engage votre parole sur le métal et le titre. Ne cochez **Métal recyclé** que si vous pouvez le justifier, et faites relire vos mentions si vous avez un doute.`,
  },
];
