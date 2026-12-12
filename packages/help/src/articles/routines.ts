import type { HelpArticle } from '../types';

/** Les routines : ce qu'il y a à faire, à quel rythme, et où cliquer. Renvoient vers les guides détaillés. */
const U = '2026-12-12';

export const ROUTINES: HelpArticle[] = [
  {
    slug: 'routine-chaque-semaine',
    title: 'Chaque semaine : ventes, dépôts et stock à jour',
    summary: 'Un quart d’heure fixe dans la semaine pour importer les ventes en ligne, suivre les dépôts, encaisser et garder un stock juste.',
    category: 'routines',
    screens: ['/aujourdhui', '/boutique', '/confies', '/factures'],
    keywords: ['routine', 'semaine', 'hebdomadaire', 'organisation', 'habitude', 'boutique en ligne', 'dépôt', 'encaisser', 'relance'],
    minutes: 3,
    updated: U,
    order: 1,
    body: `Choisissez un moment fixe, le lundi matin par exemple. Avec ce rendez-vous, votre stock reste juste partout : à l’atelier, en boutique et en ligne.

## 1. Ma journée d’abord

Ouvrez **Ma journée** et traitez la liste **À faire** de haut en bas : ce qui est en rouge est en retard. Chaque ligne ouvre la bonne fiche. Voir [Ma journée](aide:ma-journee).

## 2. Les ventes en ligne

Si vous vendez en ligne :

1. Exportez les commandes de la semaine depuis votre boutique.
2. **Boutique en ligne › Importer les commandes** : les pièces sortent du stock et les montants entrent en recettes.
3. Si des pièces ont été créées ou des prix changés, renvoyez le fichier (**Fichier pour …**) pour que la boutique affiche les vraies disponibilités.

Le détail par plateforme : [Relier sa boutique en ligne](aide:boutique-en-ligne).

## 3. Les dépôts en boutique

Dans **Confiés**, regardez les ventes déclarées par vos boutiques (**Vendu en boutique** dans **Ma journée**) et les dépôts proches de leur échéance. Envoyez un **Rappel d’échéance** ou préparez le retour. Voir [Déposer des bijoux en boutique](aide:deposer-en-boutique).

## 4. Encaisser et relancer

1. **Factures › À encaisser** : enregistrez les paiements reçus dans la semaine (**Enregistrer un paiement**).
2. **Factures › En retard** : envoyez les relances proposées. Voir [Relancer une facture impayée](aide:relances-impayes).

## 5. Les dépenses

Photographiez les tickets de la semaine dans **Ma compta › Dépenses & achats** pendant que vous les avez sous la main. Voir [Ma compta en un coup d’œil](aide:ma-compta).

> **Astuce** — Après un salon, faites ce rendez-vous le lendemain : inventaire de retour, ventes en ligne, fichier pour la boutique. Les pièces vendues au salon disparaissent ainsi de votre boutique en ligne.`,
  },
  {
    slug: 'routine-chaque-mois',
    title: 'Chaque mois : compta, URSSAF et matière',
    summary: 'En début de mois, une vingtaine de minutes : relevé bancaire classé, dépenses complètes, chiffre d’affaires à déclarer, matière et prix sous contrôle.',
    category: 'routines',
    screens: ['/compta', '/matieres', '/modeles', '/registres'],
    keywords: ['routine', 'mois', 'mensuel', 'compta', 'relevé', 'banque', 'urssaf', 'déclaration', 'justificatifs', 'cours', 'prix', 'marge', 'livre de police'],
    minutes: 3,
    updated: U,
    order: 2,
    body: `Entre le 1er et le 10 du mois, faites le point sur le mois écoulé. Si vous déclarez à l’URSSAF chaque trimestre, gardez quand même ce rendez-vous : la déclaration attend simplement la fin du trimestre.

## 1. Le relevé bancaire

Exportez le relevé du mois depuis votre banque et importez-le dans **Ma compta › Relevé**. Validez les propositions : paiements de factures, versements de la boutique en ligne et des ventes par carte, dépenses déjà saisies. Ce qui reste à traiter, c’est souvent un encaissement oublié ou une dépense à créer. Voir [Importer et classer son relevé bancaire](aide:releve-bancaire).

## 2. Les dépenses et justificatifs

Dans **Ma compta › Dépenses & achats**, ajoutez ce qui manque et photographiez les justificatifs. Les dépenses marquées « sans justificatif » sont à compléter. Jetez un œil à **Ma compta › Recettes** : factures payées, ventes de salon et ventes en ligne du mois doivent y figurer.

## 3. L’URSSAF

En micro-entreprise : **Ma compta › URSSAF**, relevez les montants **Ventes de marchandises** et **Prestations de services**, puis reportez-les sur votre espace URSSAF. Voir [Déclarer son chiffre d’affaires à l’URSSAF](aide:declarer-urssaf).

## 4. La matière

1. **Matières** : regardez les matières sous leur seuil d’alerte et prévoyez vos achats.
2. Si une pesée vous semble fausse, faites un [inventaire de la matière](aide:inventaire) : l’écart s’écrit comme un mouvement motivé.

## 5. Les prix

Le cours des métaux bouge. Dans **Modèles**, repérez le badge **Prix à revoir** : votre prix public est passé sous le prix calculé. Vous décidez, modèle par modèle. Voir [Créer un modèle](aide:creer-un-modele).

## 6. Le livre de police

Si vous travaillez les métaux précieux, ouvrez **Registres › Livre de police** et vérifiez le badge **Chaîne vérifiée**. Pas d’export obligatoire : il reste disponible à tout moment. Voir [Le livre de police](aide:livre-de-police).

> **Important** — Périodicité, échéances et taux dépendent de votre situation. OrfèSync les affiche à titre indicatif : votre espace URSSAF et votre experte-comptable font foi.`,
  },
  {
    slug: 'routine-chaque-annee',
    title: 'Chaque année : inventaire, exports et bilan',
    summary: 'Fin décembre et début janvier : inventaire des pièces et des matières, exports pour l’experte-comptable, seuils, sauvegarde et réglages de l’année.',
    category: 'routines',
    screens: ['/compta', '/pieces', '/matieres', '/reglages', '/registres'],
    keywords: ['routine', 'année', 'annuel', 'fin d’année', 'clôture', 'inventaire', 'bilan', 'experte-comptable', 'export', 'seuils', 'numérotation', 'sauvegarde'],
    minutes: 4,
    updated: U,
    order: 3,
    body: `Une fois par an, à la fin de votre exercice (le 31 décembre pour la plupart des micro-entreprises), prenez une demi-journée pour fermer l’année proprement.

## 1. L’inventaire

1. Rapatriez ce qui peut l’être : retours de dépôt échus, lot du dernier salon.
2. **Pièces & stock › Inventaire** : scannez chaque emplacement, enregistrez les pièces manquantes.
3. **Matières** : pesez chaque matière et enregistrez les écarts.

Le pas à pas est dans [Faire un inventaire](aide:inventaire). Demandez à votre experte-comptable à quelle date et sous quelle forme elle souhaite cet inventaire.

## 2. Les exports pour l’experte-comptable

1. **Ma compta › Exports**, choisissez l’année.
2. Téléchargez **Livre des recettes**, **Registre des achats** et **Factures et avoirs**.
3. Lancez **Contrôle de la numérotation** : aucun numéro ne doit manquer ni apparaître en double.
4. Exportez aussi l’inventaire (**Pièces & stock** et **Matières › Importer / Exporter**).

## 3. Les seuils

**Ma compta › Seuils** compare votre chiffre d’affaires de l’année aux seuils de la micro-entreprise et de la franchise de TVA. Si la jauge approche de la limite, parlez-en à votre experte-comptable **avant** de la dépasser.

## 4. Le livre de police

Exportez l’année en PDF (**Registres › Livre de police › Exporter PDF**) et rangez-le avec vos documents de l’année.

## 5. Sauvegarde et réglages

1. **Réglages › Données & synchro › Télécharger une sauvegarde** : gardez ce fichier \`.orfe\` de fin d’année hors de l’appareil.
2. Relisez **Réglages › Atelier** et **Mes prix** : statut, TVA, taux horaire, coefficients. Un changement de régime au 1er janvier se règle ici.
3. **Réglages › Numérotation** : vérifiez le format de vos numéros de facture pour la nouvelle année.

> **Important** — Les obligations de fin d’exercice (inventaire, conservation des documents, déclarations annuelles) dépendent de votre statut. OrfèSync prépare les chiffres et les fichiers ; votre experte-comptable vous dit ce qu’il faut en faire.`,
  },
];
