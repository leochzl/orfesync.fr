import type { HelpArticle } from '../types';

/**
 * Guides par tâche, courts, en français. Libellés en **gras** exactement comme dans l'app.
 * Aucune règle juridique ou fiscale présentée comme certaine : on renvoie au bureau de garantie,
 * à l'URSSAF ou à l'experte-comptable.
 */
const U = '2026-12-09';

export const ARTICLES: HelpArticle[] = [
  // ——————————————————————————————————————— Bien démarrer
  {
    slug: 'premiere-heure',
    title: 'Votre première heure',
    summary: 'Les cinq choses à faire en arrivant, dans l’ordre, pour qu’OrfèSync travaille pour vous dès demain.',
    category: 'demarrer',
    screens: ['/aujourdhui', '/reglages'],
    keywords: ['démarrer', 'premiers pas', 'début', 'commencer', 'installation', 'ma journée'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `Une heure suffit pour que votre atelier soit prêt. Inutile de tout saisir : commencez par ce qui vous servira cette semaine.

## 1. Renseigner votre atelier

Ouvrez **Réglages › Mon atelier** : nom, statut, SIRET, régime de TVA. Si vous travaillez l’or ou l’argent, activez **Métaux précieux** : les fontes et le livre de police apparaissent. Le détail est dans [Configurer son atelier](aide:configurer-son-atelier).

## 2. Choisir où vivent vos données

Par défaut, tout est sauvegardé dans le **Cloud OrfèSync** et synchronisé entre vos appareils. Vous pouvez préférer votre Drive ou votre seul appareil : voir [Où vivent mes données](aide:ou-vivent-mes-donnees).

## 3. Créer deux ou trois modèles

Dans **Modèles**, créez les pièces que vous faites le plus souvent, avec leurs tailles et leur poids de référence. Le reste viendra au fil des lots.

## 4. Saisir votre matière

Dans **Matières**, saisissez ce que vous avez en stock (argent 925 en fil, en plaque, chutes…). C’est un **report de départ** : ensuite, le stock se calcule tout seul à partir de vos achats, fontes et lots.

## 5. Regarder Ma journée

**Ma journée** rassemble ce qui attend : commandes à avancer, dépôts à échéance, factures impayées, prochain salon, alerte de matière. C’est votre page d’accueil.

> **Astuce** — Installez OrfèSync sur votre téléphone (menu du navigateur › **Ajouter à l’écran d’accueil**) : c’est lui qui sert au scan, à la caisse et aux achats.`,
  },
  {
    slug: 'configurer-son-atelier',
    title: 'Configurer son atelier',
    summary: 'Identité, statut, TVA, métaux précieux, taux horaire et coefficients : les réglages qui servent partout.',
    category: 'demarrer',
    screens: ['/reglages'],
    keywords: ['réglages', 'siret', 'tva', 'franchise', 'poinçon', 'bureau de garantie', 'coefficient', 'taux horaire', 'modules'],
    minutes: 4,
    updated: U,
    order: 2,
    body: `Ces réglages se font une fois. Ils alimentent vos factures, vos prix et vos registres.

## Mon atelier

Dans **Réglages › Mon atelier** : nom commercial, adresse, SIRET, statut (micro-entreprise, entreprise individuelle, société) et régime de TVA. Les mentions de vos factures en découlent.

> **Important** — Le choix du statut et du régime de TVA vous appartient. En cas de doute, demandez à votre experte-comptable : OrfèSync applique votre choix, il ne le fait pas à votre place.

## Métaux précieux

Activez **Métaux précieux** si vous travaillez l’or, l’argent ou le platine. Vous pouvez alors renseigner votre **poinçon de maître** et votre **bureau de garantie**. Les modules **Fontes** et **Registres** s’affichent.

## Prix

Dans **Réglages › Prix** :

1. Indiquez votre **taux horaire**.
2. Choisissez vos **coefficients** pro et public (par exemple ×1,8 et ×2,6).
3. Choisissez la règle d’arrondi (à l’euro, au 5 € près…).
4. Choisissez la base de la matière : **cours du jour** ou **prix d’achat**.

## Mes modules

Dans **Réglages › Mes modules**, masquez ce qui ne vous sert pas (Commandes, Confiés, Salons, Ma compta, Ma vitrine). Masquer n’efface rien.`,
  },

  // ——————————————————————————————————————— Vos données
  {
    slug: 'ou-vivent-mes-donnees',
    title: 'Où vivent mes données',
    summary: 'Cloud OrfèSync, votre Drive ou uniquement votre appareil : ce que chaque choix implique.',
    category: 'donnees',
    screens: ['/reglages'],
    keywords: ['données', 'stockage', 'cloud', 'sauvegarde', 'google drive', 'onedrive', 'nextcloud', 'hors ligne', 'confidentialité'],
    minutes: 3,
    updated: U,
    order: 1,
    body: `OrfèSync travaille d’abord sur votre appareil : tout fonctionne sans réseau. La question est : où part la sauvegarde ?

::schema[ou-sont-les-donnees]

## Les trois choix

- **Cloud OrfèSync** (par défaut) : sauvegarde et synchronisation sur nos serveurs. Rien à configurer, idéal si vous utilisez un ordinateur et un téléphone.
- **Votre Drive** : Google Drive, OneDrive ou Nextcloud. Les sauvegardes vont dans un dossier « OrfèSync » de votre compte. Bouton **Connecter** dans **Réglages › Stockage**.
- **Sur cet appareil** : rien ne sort de l’appareil. Pensez à [exporter vos données](aide:exporter-ses-donnees) régulièrement.

## Changer d’avis

Vous pouvez changer à tout moment dans **Réglages › Stockage**. OrfèSync copie vos données vers le nouvel endroit avant de vous confirmer le changement.

## Ce qui passe toujours par nos serveurs

Votre compte et votre abonnement, et ce que vous **publiez** volontairement : votre vitrine, le portail d’un dépôt, une facture envoyée. Chaque publication se retire d’un clic.`,
  },
  {
    slug: 'plusieurs-appareils',
    title: 'Plusieurs appareils',
    summary: 'Ordinateur à l’atelier, téléphone au salon : retrouver le même atelier partout.',
    category: 'donnees',
    screens: ['/reglages'],
    keywords: ['appareils', 'synchronisation', 'téléphone', 'tablette', 'ordinateur', 'synchro', 'connexion'],
    minutes: 2,
    updated: U,
    order: 2,
    body: `Avec le **Cloud OrfèSync** ou **votre Drive**, vos appareils partagent le même atelier.

## Ajouter un appareil

1. Sur le nouvel appareil, ouvrez app.orfesync.fr et connectez-vous avec le même compte.
2. OrfèSync retrouve votre atelier et récupère les données.
3. Installez l’app (menu du navigateur › **Ajouter à l’écran d’accueil**) pour l’ouvrir comme une application.

## Hors ligne

Chaque appareil fonctionne sans réseau : une vente au salon, un achat à l’atelier. Les changements partent dès que le réseau revient. L’indicateur **Synchronisé** en haut de l’écran vous dit où vous en êtes.

> **Bon à savoir** — Si deux appareils modifient la même fiche hors ligne, OrfèSync garde les deux versions et vous demande laquelle conserver. Les mouvements de stock, eux, s’additionnent : aucun n’est perdu.

## Avec « Sur cet appareil »

Les données restent sur un seul appareil. Pour en changer, exportez le fichier de sauvegarde et importez-le sur le nouveau.`,
  },
  {
    slug: 'exporter-ses-donnees',
    title: 'Exporter ses données',
    summary: 'Un fichier de sauvegarde complet, ou des exports lisibles pour votre comptable.',
    category: 'donnees',
    screens: ['/reglages', '/compta', '/registres'],
    keywords: ['export', 'sauvegarde', 'csv', 'pdf', 'fichier', 'récupérer', 'quitter', 'comptable'],
    minutes: 2,
    updated: U,
    order: 3,
    body: `Vos données sont à vous : vous pouvez tout récupérer, à tout moment, même en fin d’essai ou d’abonnement.

## Le fichier de sauvegarde

**Réglages › Stockage › Exporter une sauvegarde** crée un fichier \`.orfe\` qui contient tout votre atelier. Il se réimporte sur n’importe quel appareil.

## Les exports lisibles

- **Ma compta › Exporter** : livre des recettes, registre des achats, justificatifs (CSV, PDF, ZIP).
- **Registres › Exporter** : le livre de police en PDF ou CSV, sur la période voulue.
- **Pièces & stock › Exporter** : inventaire valorisé.
- **Clients › Exporter** : votre fichier clients.

> **Astuce** — Avec le stockage **Sur cet appareil**, faites une sauvegarde au moins une fois par semaine et rangez-la ailleurs (clé USB, disque).`,
  },

  // ——————————————————————————————————————— Atelier
  {
    slug: 'acheter-vieux-bijoux',
    title: 'Acheter de vieux bijoux à un particulier',
    summary: 'Vendeur, pièce d’identité, pesée par métal, paiement : l’achat entre au stock et au livre de police.',
    category: 'atelier',
    screens: ['/achats', '/matieres'],
    keywords: ['achat', 'particulier', 'vieux bijoux', 'or', 'argent', 'pesée', 'identité', 'rachat', 'récupération'],
    minutes: 3,
    updated: U,
    order: 1,
    body: `L’écran est pensé pour le téléphone, posé à côté de la balance.

## Pas à pas

1. **Achats › Nouvel achat › À un particulier**.
2. **Vendeur** : nom, adresse, type et numéro de pièce d’identité. Touchez **Photo** pour photographier la pièce.
3. **Pesée** : une ligne par objet ou par métal. Choisissez le métal et le titre (**Au 750**, **Ag 925**…), saisissez le poids en grammes.
4. **Prix** : la valeur au cours du jour s’affiche en repère ; saisissez votre prix par ligne ou pour le lot.
5. **Paiement** : moyen et date. Touchez **Enregistrer**.

L’achat entre dans **Matières** (à refondre ou à revendre) et, pour les métaux précieux, une ligne s’ajoute au [livre de police](aide:livre-de-police).

## Une cliente qui apporte sa matière

Choisissez **Matière confiée par une cliente** : la matière est pesée et photographiée, un reçu est prêt à signer. Le poids utilisé sera rendu sur sa facture.

> **Important** — Les règles d’achat de métaux précieux aux particuliers (identité, moyens de paiement, plafonds) évoluent. OrfèSync vous aide à noter les informations ; vérifiez vos obligations auprès du bureau de garantie.`,
  },
  {
    slug: 'faire-une-fonte',
    title: 'Faire une fonte',
    summary: 'Choisir les entrées, peser la sortie, et laisser OrfèSync calculer la perte au feu.',
    category: 'atelier',
    screens: ['/fontes', '/matieres'],
    keywords: ['fonte', 'fondre', 'lingot', 'perte au feu', 'creuset', 'chutes', 'titre', 'fil', 'plaque'],
    minutes: 2,
    updated: U,
    order: 2,
    body: `Une fonte a un métal. Fondez l’or et l’argent séparément.

## Pas à pas

1. **Fontes › Nouvelle fonte**, choisissez le métal.
2. **Entrées** : cochez les achats et les chutes à fondre. Ajoutez du grain si vous corrigez un titre. OrfèSync additionne.
3. Fondez. La fonte reste **en cours** tant que vous n’avez pas pesé.
4. **Sortie** : forme (lingot, fil, plaque), titre obtenu, poids. Plusieurs sorties sont possibles.
5. **Clôturer la fonte**.

La **perte au feu** s’affiche en grammes et en pourcentage. Les entrées sortent du stock, la sortie y entre, prête pour un [lot de fabrication](aide:lancer-un-lot).

> **Bon à savoir** — Le stock ne se saisit jamais à la main : il découle de ces mouvements. Une erreur de pesée se corrige par **Corriger**, qui crée un mouvement contraire et garde l’historique.`,
  },
  {
    slug: 'lancer-un-lot',
    title: 'Lancer un lot de fabrication',
    summary: 'Un modèle, des tailles, une pesée et du temps : le coût de revient et les prix se calculent.',
    category: 'atelier',
    screens: ['/fabrication', '/modeles'],
    keywords: ['lot', 'fabrication', 'coût de revient', 'prix', 'coefficient', 'cours', 'déclinaisons', 'tailles', 'temps'],
    minutes: 3,
    updated: U,
    order: 3,
    body: `Le poids de référence d’un modèle sert d’estimation ; la consommation réelle se saisit par lot, d’après la pesée.

## Pas à pas

1. **Fabrication › Nouveau lot**, choisissez le modèle.
2. Ajoutez les déclinaisons et les quantités (par exemple T50, T52, deux T54, T56, T58).
3. **Matière** : choisissez la matière utilisée (le lingot d’une fonte, du fil…) et saisissez le poids réellement utilisé pour tout le lot. Les chutes peuvent retourner au stock.
4. **Fournitures** et **Temps** : au chronomètre ou à la main.
5. Avancez les étapes, puis **Terminer le lot** : les pièces sont créées en stock, prêtes à [étiqueter](aide:etiquettes-et-scan).

## Le coût de revient et les prix

Sur la fiche du modèle, **Prix calculé** détaille : matière (au cours du jour ou à votre prix d’achat), fournitures, temps × taux horaire, frais. Vos coefficients donnent le prix pro et le prix public.

> **Astuce** — Quand le cours monte, OrfèSync liste les modèles dont la marge passe sous votre seuil. Vous décidez ensuite, modèle par modèle.`,
  },

  // ——————————————————————————————————————— Catalogue
  {
    slug: 'etiquettes-et-scan',
    title: 'Étiquettes et scan',
    summary: 'Imprimer les étiquettes QR des pièces, et scanner avec le téléphone pour l’inventaire.',
    category: 'catalogue',
    screens: ['/pieces', '/scanner', '/modeles'],
    keywords: ['étiquette', 'qr', 'scan', 'scanner', 'inventaire', 'imprimer', 'stock', 'pièce', 'référence'],
    minutes: 3,
    updated: U,
    order: 1,
    body: `Chaque pièce (ou série) a une référence, un emplacement et un statut. L’étiquette porte la référence, le prix et un QR code.

## Imprimer

1. **Pièces & stock**, sélectionnez les pièces (ou ouvrez un lot terminé).
2. **Imprimer les étiquettes**, choisissez le gabarit de votre planche et le prix affiché (public ou pro).
3. Imprimez, collez, rangez.

## Scanner

Ouvrez **Scanner** sur le téléphone et passez-le au-dessus des étiquettes. Selon ce que vous faites :

- **Inventaire** : chaque pièce scannée est cochée ; celles qui manquent sont listées.
- **Retour de dépôt** ou **retour de salon** : voir [Déposer des bijoux en boutique](aide:deposer-en-boutique) et [Caisse de salon](aide:caisse-de-salon).
- **Fiche** : un scan ouvre la fiche de la pièce (historique, emplacement).

> **Bon à savoir** — Le scan utilise l’appareil photo du téléphone : pas de douchette à acheter. Il fonctionne sans réseau.`,
  },

  // ——————————————————————————————————————— Ventes
  {
    slug: 'deposer-en-boutique',
    title: 'Déposer des bijoux en boutique',
    summary: 'Bon de dépôt, portail boutique, relevé et retour : le dépôt-vente du début à la fin.',
    category: 'ventes',
    screens: ['/confies', '/clients'],
    keywords: ['dépôt', 'dépôt-vente', 'confiés', 'boutique', 'dépositaire', 'commission', 'portail', 'relevé', 'consignation'],
    minutes: 4,
    updated: U,
    order: 1,
    body: `::schema[cycle-depot]

## Créer le dépôt

1. **Confiés › Nouveau dépôt**, choisissez la boutique (ou créez-la dans **Clients**, type **Boutique**).
2. Vérifiez la **commission** et l’**échéance**.
3. Scannez les pièces qui partent.
4. **Bon de dépôt** : imprimez-le ou envoyez-le en PDF, à signer par les deux parties.

## Le portail boutique

Touchez **Partager le portail** : la boutique reçoit un lien privé. Elle y voit les pièces du dépôt et déclare une vente en un clic, sans créer de compte. Vous voyez la déclaration dans **Ma journée**. **Retirer le lien** le coupe immédiatement.

## Le relevé

À la date convenue, **Relevé** liste les ventes, la commission et le montant à facturer. **Valider** prépare la [facture](aide:faire-une-facture) à la boutique.

## Le retour

**Retour de dépôt** : scannez ce qui revient. Les écarts sont listés (vendue, manquante), le stock est à jour et le dépôt se clôture.

> **Important** — Les conditions du dépôt (durée, commission, assurance, responsabilité) se fixent entre vous et la boutique. Le bon de dépôt les met par écrit ; faites relire un contrat si vous en avez besoin.`,
  },
  {
    slug: 'caisse-de-salon',
    title: 'Caisse de salon',
    summary: 'Préparer le lot, encaisser au téléphone même sans réseau, faire l’inventaire du retour.',
    category: 'ventes',
    screens: ['/salons', '/scanner'],
    keywords: ['salon', 'marché', 'caisse', 'encaisser', 'ticket', 'hors ligne', 'terminal', 'carte', 'espèces'],
    minutes: 3,
    updated: U,
    order: 2,
    body: `## Avant le salon

1. **Salons › Nouveau salon** : nom, dates, lieu, frais d’emplacement.
2. **Préparer le lot** : scannez les pièces qui partent dans la valise.
3. Ouvrez la caisse une fois avant de partir, avec du réseau : tout est prêt pour fonctionner hors ligne.

## Pendant

1. **Caisse** : scannez la pièce (ou cherchez-la).
2. Ajoutez une remise si besoin, choisissez le moyen de paiement : **Espèces**, **Carte** (via votre terminal habituel), **Virement**.
3. **Encaisser**. Le ticket s’affiche, ou part par e-mail dès que le réseau revient.

Comptez le **fond de caisse** à l’ouverture et à la fermeture.

## Après

**Retour de salon** : scannez ce qui revient. Le bilan affiche ventes, frais et pièces vendues.

> **Important** — La caisse de salon émet des tickets ; ce n’est pas un logiciel de caisse certifié. Vérifiez avec votre experte-comptable les obligations qui s’appliquent à votre activité.`,
  },
  {
    slug: 'faire-une-facture',
    title: 'Faire une facture',
    summary: 'Devis, acompte, facture, avoir : numérotation continue, ventes et prestations séparées.',
    category: 'ventes',
    screens: ['/factures', '/commandes', '/clients'],
    keywords: ['facture', 'devis', 'avoir', 'acompte', 'numérotation', 'prestation', 'vente', 'tva', 'relance', 'impayé'],
    minutes: 3,
    updated: U,
    order: 3,
    body: `## Créer une facture

1. **Factures › Nouvelle facture** (ou **Facturer** depuis une commande, un relevé de dépôt ou une vente de salon).
2. Choisissez le client.
3. Ajoutez les lignes. Pour chacune, la **nature** : **Vente** (un bijou) ou **Prestation** (réparation, transformation, mise à taille).
4. Matière apportée par la cliente : ajoutez la ligne **Matière cliente** pour déduire le poids utilisé.
5. **Valider** : le numéro est attribué, sans trou, et la facture ne se modifie plus.

## Envoyer et suivre

**Envoyer** part par e-mail avec un lien de consultation. Les factures impayées remontent dans **Ma journée** ; **Relancer** prépare l’e-mail.

## Corriger

Une facture validée ne se modifie pas : faites un **Avoir**, lié à la facture d’origine, puis une nouvelle facture si besoin.

> **Bon à savoir** — Les mentions de vos factures découlent de vos réglages (statut, TVA). Elles sont à vérifier avec votre experte-comptable lors de votre installation.`,
  },
  {
    slug: 'publier-sa-vitrine',
    title: 'Publier sa vitrine',
    summary: 'Une page publique pour votre atelier : modèles choisis, points de vente, demande de sur-mesure.',
    category: 'ventes',
    screens: ['/vitrine'],
    keywords: ['vitrine', 'page publique', 'site', 'instagram', 'sur-mesure', 'points de vente', 'publier', 'lien'],
    minutes: 2,
    updated: U,
    order: 4,
    body: `Votre vitrine est une page sobre, à vos couleurs, à l’adresse orfesync.fr/a/votre-atelier.

## Publier

1. **Ma vitrine** : choisissez l’adresse, écrivez une courte présentation.
2. Choisissez les modèles à montrer, par collection, avec ou sans prix public.
3. Cochez les points de vente à afficher : boutiques où vous êtes en dépôt, salons à venir.
4. Ajoutez vos liens (Instagram, e-shop).
5. **Publier**.

Seul ce que vous cochez est envoyé. Chaque modification republie la page.

## La demande de sur-mesure

Les visiteurs peuvent vous écrire depuis la vitrine. Vous recevez la demande par e-mail ; rien n’est conservé sur nos serveurs en dehors de l’envoi.

> **Astuce** — **Retirer la vitrine** la dépublie immédiatement. Vos modèles restent dans l’app.`,
  },

  // ——————————————————————————————————————— Administratif
  {
    slug: 'livre-de-police',
    title: 'Le livre de police',
    summary: 'Comment OrfèSync tient le registre tout seul, corriger une ligne, exporter.',
    category: 'administratif',
    screens: ['/registres', '/achats'],
    keywords: ['livre de police', 'registre', 'métaux précieux', 'garantie', 'contre-écriture', 'export', 'contrôle'],
    minutes: 3,
    updated: U,
    order: 1,
    body: `Avec **Métaux précieux** activé, chaque achat, vente, fonte, réception ou livraison de métal précieux ajoute sa ligne au livre de police.

::schema[vie-d-une-piece]

## Ce que vous faites

Rien dans le registre lui-même : vous travaillez dans **Achats**, **Fontes**, **Factures**… et les lignes s’écrivent. Ouvrez **Registres › Livre de police** pour les consulter.

## Corriger une ligne

Les lignes ne se modifient pas. Corrigez l’opération d’origine (**Corriger** sur l’achat, l’avoir d’une facture) : une **contre-écriture** datée s’ajoute, la ligne d’origine reste visible.

## Vérifier et exporter

- **Vérifier la chaîne** contrôle que chaque ligne suit bien la précédente.
- **Exporter** produit un PDF lisible ou un CSV, sur la période voulue.

## Reprendre un ancien registre

Saisissez un **report de départ** et gardez votre ancien registre papier à côté.

> **Important** — Le format du livre de police est fixé par la réglementation. Celui d’OrfèSync est à faire valider par votre bureau de garantie : rien dans l’app ne vaut validation officielle.`,
  },
  {
    slug: 'declarer-urssaf',
    title: 'Déclarer son chiffre d’affaires à l’URSSAF',
    summary: 'Retrouver les montants de ventes et de prestations du mois ou du trimestre à reporter.',
    category: 'administratif',
    screens: ['/compta', '/aujourdhui'],
    keywords: ['urssaf', 'déclaration', 'chiffre d’affaires', 'micro-entreprise', 'ventes', 'prestations', 'relevé bancaire', 'recettes'],
    minutes: 2,
    updated: U,
    order: 2,
    body: `En micro-entreprise, le chiffre d’affaires se déclare en séparant ventes de marchandises et prestations de services. OrfèSync prépare les deux montants.

## Pas à pas

1. **Ma compta › Déclaration** (ou la carte **Déclaration du mois** dans **Ma journée**).
2. Choisissez la période : mois ou trimestre, selon votre choix de périodicité.
3. Relevez les deux montants : **Ventes** et **Prestations**.
4. Reportez-les sur votre espace URSSAF, puis touchez **Marquer déclaré**.

Les montants viennent des encaissements de vos factures et de vos ventes de salon, classés selon la nature de chaque ligne.

## Avant de déclarer

Importez votre relevé bancaire (**Ma compta › Relevé bancaire**) et validez les rapprochements proposés : un encaissement oublié se voit tout de suite.

> **Important** — Taux, seuils et échéances changent. OrfèSync les affiche datés, à titre indicatif : vérifiez-les sur votre espace URSSAF ou avec votre experte-comptable.`,
  },

  // ——————————————————————————————————————— Compte
  {
    slug: 'abonnement-et-essai',
    title: 'Abonnement et essai',
    summary: 'L’essai gratuit, les formules, et ce qui se passe à la fin de l’essai.',
    category: 'compte',
    screens: ['/reglages'],
    keywords: ['abonnement', 'essai', 'prix', 'tarif', 'facture', 'résilier', 'carte', 'lecture seule'],
    minutes: 2,
    updated: U,
    order: 1,
    body: `## L’essai

L’essai gratuit démarre à votre première connexion, sans carte bancaire. Toutes les fonctionnalités sont ouvertes. Sa durée est affichée dans **Réglages › Abonnement**.

## Les formules

- **Mensuelle** : 9 € TTC par mois, sans engagement.
- **Annuelle** : 90 € TTC par an.

**Réglages › Abonnement › S’abonner** ouvre le paiement sécurisé. Vos factures d’abonnement se téléchargent au même endroit.

## À la fin de l’essai, ou si vous arrêtez

L’app passe en **lecture seule** : vous consultez tout et vous pouvez [exporter vos données](aide:exporter-ses-donnees). Rien n’est effacé. Vous reprenez où vous en étiez en vous abonnant.

> **Bon à savoir** — En cas d’échec de paiement, vous gardez l’accès complet pendant un délai de grâce, le temps de mettre à jour votre carte.`,
  },
  {
    slug: 'ecrire-a-l-equipe',
    title: 'Écrire à l’équipe',
    summary: 'Signaler un problème, poser une question, proposer une idée depuis l’app.',
    category: 'compte',
    screens: ['/aide'],
    keywords: ['aide', 'contact', 'support', 'problème', 'bug', 'question', 'idée', 'équipe'],
    minutes: 1,
    updated: U,
    order: 2,
    body: `Une vraie personne vous répond.

## Depuis l’app

1. Ouvrez **Aide** (ou le bouton **?** en haut de l’écran).
2. **Écrire à l’équipe**, choisissez : **Un problème**, **Une question** ou **Une idée**.
3. Décrivez ce qui se passe. Une capture d’écran aide beaucoup.
4. **Envoyer**.

La réponse arrive dans **Aide › Mes demandes** et par e-mail.

## Sans l’app

Écrivez à contact@orfesync.fr, ou utilisez le formulaire de la page Contact du site.

> **Astuce** — Avant d’écrire, tapez votre question dans la recherche de l’aide : un guide y répond peut-être déjà, comme celui-ci sur [votre première heure](aide:premiere-heure).`,
  },
];
