import type { HelpArticle } from '../types';

/** Ma compta : le relevé bancaire (docs/12_RELEVE_BANCAIRE.md). */
const U = '2026-12-12';

export const COMPTA: HelpArticle[] = [
  {
    slug: 'releve-bancaire',
    title: 'Importer et classer son relevé bancaire',
    summary: 'Une fois par mois : le relevé du compte pro, des propositions à valider, et les encaissements oubliés ou les dépenses sans justificatif qui sautent aux yeux.',
    category: 'compta',
    screens: ['/compta'],
    keywords: ['relevé', 'banque', 'bancaire', 'csv', 'ofx', 'rapprochement', 'virement', 'encaissement', 'dépense', 'justificatif', 'pointer', 'compte pro', 'qonto', 'shine'],
    minutes: 4,
    updated: U,
    order: 2,
    body: `Le relevé sert de contrôle : il montre ce qui est passé sur votre compte professionnel et vérifie qu’OrfèSync le connaît déjà. OrfèSync ne se connecte pas à votre banque : vous exportez un fichier, il est lu sur votre appareil, rien n’est envoyé.

## 1. Exporter le relevé depuis votre banque

1. Sur ordinateur, ouvrez votre banque en ligne, compte professionnel.
2. Cherchez **Télécharger**, **Exporter** ou **Relevé d’opérations**.
3. Choisissez le format **CSV** (ou Excel CSV), **OFX**, **Money** ou **Quicken**. Le PDF n’est pas lu.

Dans **Ma compta › Relevé**, choisissez **Ma banque** : le chemin propre à votre banque s’affiche sous **Où trouver le fichier ?**.

## 2. Importer

Glissez le fichier dans la zone d’import, ou cliquez pour le choisir. Vous pouvez en mettre plusieurs d’un coup.

Les opérations déjà importées sont reconnues et ignorées : exportez large, sans crainte de doublon. La zone d’import vous rappelle la date de la dernière opération importée.

## 3. Valider les propositions

Chaque opération **À traiter** porte une proposition :

- **Paiement de** une facture : le virement correspond au reste dû d’une facture émise. **Valider** enregistre le paiement sur la facture, qui passe en **Payée** et entre dans vos recettes.
- **Versement de votre boutique en ligne** ou **de vos ventes par carte** : ces ventes sont déjà comptées (tickets de caisse, ventes en ligne importées). Valider les marque comme vues, sans rien compter deux fois.
- **Dépense déjà saisie** ou **Achat de matière** : le prélèvement correspond à ce que vous avez déjà enregistré.
- **Cotisations URSSAF** : ce n’est pas une dépense en micro-entreprise. **Ignorer** la range à part.

Les propositions sûres (nom du client ou numéro de facture dans le libellé, montant exact…) se valident d’un coup avec **Valider les … propositions sûres**.

## 4. Classer le reste

- **Créer la dépense** : la saisie s’ouvre, pré-remplie (date, montant, fournisseur, catégorie devinée). Vérifiez, ajoutez la photo du **Justificatif**, **Enregistrer** : l’opération est liée.
- Le menu **⋯** propose les autres choix : **Paiement d’une facture…** (toutes vos factures à encaisser, le même montant en tête), **Créer une dépense…**, **Personnel ou virement interne**, **Cotisations URSSAF**, **Ignorer**.

Une erreur ? **Défaire** remet l’opération à traiter. Si elle avait enregistré un paiement de facture, ce paiement est retiré.

## Le bon moment

Chaque début de mois, avant de [déclarer à l’URSSAF](aide:declarer-urssaf) : un virement de cliente oublié manquerait dans votre chiffre d’affaires. Voir [Chaque mois : compta, URSSAF et matière](aide:routine-chaque-mois).

> **Bon à savoir** — Le relevé ne crée jamais de recette tout seul : vos recettes viennent des paiements de factures et des tickets. Un versement de plateforme regroupe des ventes moins des commissions ; demandez à votre experte-comptable comment elle souhaite traiter ces frais.`,
  },
];
