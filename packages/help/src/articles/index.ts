import type { HelpArticle } from '../types';
import { ATELIER } from './atelier';
import { COMPTA } from './compta';
import { DEMARRER } from './demarrer';
import { ROUTINES } from './routines';
import { VENTES } from './ventes';

/**
 * Guides par tâche, courts, en français. Libellés en **gras** exactement comme dans l'app.
 * Aucune règle juridique ou fiscale présentée comme certaine : on renvoie au bureau de garantie,
 * à l'URSSAF ou à l'experte-comptable.
 */
const U = '2026-12-09';

const BASE: HelpArticle[] = [
  // ——————————————————————————————————————— Bien démarrer
  {
    slug: 'premiere-heure',
    title: 'Votre première heure',
    summary: 'Les cinq choses à faire en arrivant, dans l’ordre, pour qu’OrfèSync travaille pour vous dès demain.',
    category: 'demarrer',
    screens: ['/aujourdhui', '/reglages'],
    keywords: ['démarrer', 'premiers pas', 'début', 'commencer', 'installation', 'ma journée'],
    minutes: 4,
    updated: '2026-12-12',
    order: 1,
    body: `Une heure suffit pour que votre atelier soit prêt. Inutile de tout saisir : commencez par ce qui vous servira cette semaine.

## 1. Renseigner votre atelier

La [configuration guidée](aide:bienvenue-configuration) vous l’a déjà fait remplir. Complétez-la dans **Réglages › Atelier** : nom, statut, SIRET, régime de TVA, IBAN, logo. Si vous travaillez l’or ou l’argent, activez **Je travaille des métaux précieux** : les fontes et le livre de police apparaissent. Le détail est dans [Configurer son atelier](aide:configurer-son-atelier).

## 2. Choisir où vivent vos données

Par défaut, tout est sauvegardé dans le **Cloud OrfèSync** et synchronisé entre vos appareils. Vous pouvez préférer Google Drive, OneDrive, Nextcloud ou votre seul appareil : voir [Où vivent mes données](aide:ou-vivent-mes-donnees).

## 3. Créer deux ou trois modèles

Dans **Modèles**, touchez **Nouveau modèle** et créez les pièces que vous faites le plus souvent, avec leurs déclinaisons et leur poids de référence. Le reste viendra au fil des lots. Vous avez déjà un tableau ? [Importez-le](aide:importer-ses-donnees).

## 4. Saisir votre matière

Dans **Matières**, touchez **Nouvelle matière** pour ce que vous avez en stock (argent 925 en fil, en plaque, chutes…) et indiquez un **Stock de départ**. Ensuite, le stock se calcule tout seul à partir de vos achats, fontes, lots et inventaires.

## 5. Regarder Ma journée

[Ma journée](aide:ma-journee) rassemble ce qui attend : factures impayées, dépôts à échéance, commandes à livrer, prochain salon, matière à racheter. C’est votre page d’accueil.

> **Astuce** — Installez OrfèSync sur votre téléphone : sur iPhone et iPad, touchez **Partager** puis **Sur l’écran d’accueil** ; sur Android, menu du navigateur › **Ajouter à l’écran d’accueil**. C’est lui qui sert au scan, à la caisse et aux achats. Sur iPhone et iPad, c’est indispensable pour que vos données restent sur l’appareil.`,
  },
  {
    slug: 'configurer-son-atelier',
    title: 'Configurer son atelier',
    summary: 'Identité, statut, TVA, métaux précieux, taux horaire et coefficients : les réglages qui servent partout.',
    category: 'demarrer',
    screens: ['/reglages'],
    keywords: ['réglages', 'siret', 'tva', 'franchise', 'poinçon', 'bureau de garantie', 'coefficient', 'taux horaire', 'modules', 'iban', 'arrondi', 'rachat', 'urssaf', 'numérotation', 'cours', 'cours des métaux', 'saisie manuelle', 'or', 'argent'],
    minutes: 4,
    updated: '2026-12-12',
    order: 3,
    body: `Ces réglages se font une fois. Ils alimentent vos factures, vos prix et vos registres. Tout est dans **Réglages**, rangé en onglets (une liste déroulante sur téléphone).

## Atelier

Dans **Réglages › Atelier**, carte **Votre atelier** : votre prénom, nom commercial, nom et prénom ou raison sociale, SIRET, **Statut** (micro-entreprise, entreprise individuelle au réel, société), **TVA** (franchise en base ou assujettie), adresse, e-mail, téléphone, **IBAN (factures)**, **Délai de paiement (jours)** et **Pied de facture**. Touchez **Enregistrer**. Ces informations apparaissent sur vos factures, reçus, bons de dépôt et certificats.

Juste en dessous, **Identité des documents** : logo et couleur. Voir [Personnaliser ses documents](aide:personnaliser-documents).

> **Important** — Le choix du statut et du régime de TVA vous appartient. En cas de doute, demandez à votre experte-comptable : OrfèSync applique votre choix, il ne le fait pas à votre place.

## Métaux précieux

Dans le même onglet, activez **Je travaille des métaux précieux (or, argent, platine, palladium)**. Vous pouvez alors renseigner votre **Poinçon de maître**, votre **Bureau de garantie**, votre **N° de déclaration d’existence** et sa date. Les modules **Fontes** et **Registres** s’affichent.

## Mes prix

Dans **Réglages › Mes prix** :

1. Indiquez votre **Taux horaire (€)**.
2. Choisissez votre **Coefficient pro** et votre **Coefficient public** (par exemple 1,8 et 2,6) : ils s’appliquent au prix de revient.
3. Choisissez l’**Arrondi du prix public** : aucun, à l’euro, à 5 € près, terminaison en 9 €.
4. Avec les métaux précieux : le **Taux de rachat aux particuliers (% du cours)** et l’**Alerte de perte au feu (%)**.
5. En micro-entreprise : la périodicité de la **Déclaration URSSAF** et le **Versement libératoire**.
6. Touchez **Enregistrer**.

Ces valeurs sont les vôtres : aucune n’est une norme.

## Cours des métaux

Avec les métaux précieux, la carte **Cours des métaux** de **Réglages › Mes prix** montre, pour l’or, l’argent, le platine et le palladium, le cours automatique s’il y en a un (avec sa date et sa source) et votre saisie éventuelle. Un badge indique celui qui est utilisé.

1. Tapez le cours en euros par gramme de métal pur (par exemple 72,50) et touchez **Enregistrer** : il est daté du jour. Cela marche hors connexion.
2. **Revenir au cours automatique** efface votre saisie (**Effacer ma saisie** s’il n’y a pas de cours automatique).

La règle : **le cours le plus récent l’emporte**. Votre saisie sert jusqu’à l’arrivée d’un cours automatique plus récent ; le même jour, c’est la vôtre. Ces cours servent au prix de rachat suggéré et à la valeur du stock au cours : vérifiez-les auprès de votre fondeur ou de votre affineur avant un rachat.

## Mes modules

Dans **Réglages › Mes modules**, masquez ce qui ne vous sert pas : Fontes, Commandes, Confiés, Salons & caisse, Registres légaux, Ma compta, Ma vitrine. **Boutique en ligne** s’active au même endroit. Masquer n’efface rien. Ma journée, Matières, Achats, Fabrication, Modèles, Pièces, Clients et Factures restent toujours affichés.

## Numérotation

**Réglages › Numérotation** indique la série de cet appareil (A, B, C…). Chaque appareil numérote ses factures dans sa propre série : deux appareils hors connexion ne peuvent jamais émettre le même numéro.`,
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
    updated: '2026-12-12',
    order: 1,
    body: `OrfèSync travaille d’abord sur votre appareil : tout fonctionne sans réseau. La question est : où part la sauvegarde ?

::schema[ou-sont-les-donnees]

## Les choix

Dans **Réglages › Données & synchro**, carte **Où vivent vos données** :

- **Cloud OrfèSync (recommandé)** : sauvegarde et synchronisation chez nous, en France ou dans l’Union européenne. Rien à configurer, idéal si vous utilisez un ordinateur et un téléphone.
- **Google Drive** ou **OneDrive** : un dossier « OrfèSync » dans votre compte. Vos appareils se synchronisent par ce dossier.
- **Nextcloud** : un dossier dans votre Nextcloud, chez l’hébergeur de votre choix. Saisissez l’adresse de votre Nextcloud, touchez **Continuer**, puis autorisez l’accès sur la page de votre hébergeur.
- **Sur cet appareil seulement** : rien ne sort de l’appareil. Pensez à [exporter vos données](aide:exporter-ses-donnees) régulièrement.

## Changer d’avis

Le premier choix se fait dans la [configuration guidée](aide:bienvenue-configuration), connexion comprise. Ensuite, touchez **Choisir** en face de l’option voulue. Pour Google Drive ou OneDrive, OrfèSync vous envoie d’abord sur la page de connexion du service. La synchronisation démarre aussitôt vers le nouvel endroit ; l’ancien garde sa copie.

Le choix se fait appareil par appareil : sur un nouvel appareil, refaites-le si vous n’utilisez pas le Cloud OrfèSync.

**Déconnecter** retire l’accès à un Drive ; les fichiers déjà enregistrés y restent.

## Ce qui passe toujours par nos serveurs

Votre compte et votre abonnement, vos demandes à l’équipe, et ce que vous **publiez** volontairement : votre vitrine, le portail d’un dépôt, une facture envoyée par e-mail. La vitrine et le portail se retirent d’un clic.`,
  },
  {
    slug: 'plusieurs-appareils',
    title: 'Plusieurs appareils',
    summary: 'Ordinateur à l’atelier, téléphone au salon : retrouver le même atelier partout.',
    category: 'donnees',
    screens: ['/reglages'],
    keywords: ['appareils', 'synchronisation', 'téléphone', 'tablette', 'ordinateur', 'synchro', 'connexion'],
    minutes: 2,
    updated: '2026-12-12',
    order: 2,
    body: `Avec le **Cloud OrfèSync** ou un Drive (Google Drive, OneDrive, Nextcloud), vos appareils partagent le même atelier.

## Ajouter un appareil

1. Sur le nouvel appareil, ouvrez app.orfesync.fr et connectez-vous avec le même compte.
2. Avec le Cloud OrfèSync, l’atelier est récupéré tout seul. Avec un Drive, ouvrez **Réglages › Données & synchro** et choisissez le même service que sur vos autres appareils.
3. Installez l’app (sur iPhone et iPad : **Partager** › **Sur l’écran d’accueil** ; ailleurs : menu du navigateur › **Ajouter à l’écran d’accueil**) pour l’ouvrir comme une application.

Chaque appareil reçoit sa propre série de numérotation des factures (voir **Réglages › Numérotation**).

## Hors ligne

Chaque appareil fonctionne sans réseau : une vente au salon, un achat à l’atelier. Les changements partent dès que le réseau revient. Il n’y a pas de voyant permanent : un bandeau s’affiche en haut de l’écran seulement si la synchro n’aboutit pas. L’état détaillé et le bouton **Synchroniser maintenant** sont dans **Réglages › Données & synchro**, rubrique **État de la synchro**.

> **Bon à savoir** — Si deux appareils modifient la même fiche, c’est la modification la plus récente qui l’emporte. Les mouvements de stock et le livre de police, eux, s’additionnent : aucune ligne n’est perdue. Une facture émise n’est jamais écrasée : si deux versions différentes existent, celle de l’appareil est gardée et un bandeau vous le signale.

## Avec « Sur cet appareil seulement »

Les données restent sur un seul appareil. Pour en changer : sur l’ancien, **Réglages › Données & synchro › Télécharger une sauvegarde** ; sur le nouveau, au même endroit, **Restaurer un fichier .orfe**.`,
  },
  {
    slug: 'exporter-ses-donnees',
    title: 'Exporter ses données',
    summary: 'Un fichier de sauvegarde complet, ou des exports lisibles pour votre comptable.',
    category: 'donnees',
    screens: ['/reglages', '/compta', '/registres'],
    keywords: ['export', 'sauvegarde', 'csv', 'pdf', 'fichier', 'récupérer', 'quitter', 'comptable'],
    minutes: 2,
    updated: '2026-12-12',
    order: 3,
    body: `Vos données sont à vous : vous pouvez tout récupérer, à tout moment, même en fin d’essai ou d’abonnement.

## Le fichier de sauvegarde

**Réglages › Données & synchro › Télécharger une sauvegarde** (ou **Réglages › Import & export › Tout exporter (.orfe)**) crée un fichier \`.orfe\` qui contient tout votre atelier. Il ne s’ouvre qu’avec votre compte.

Pour le relire : **Réglages › Données & synchro › Restaurer un fichier .orfe**. La sauvegarde est fusionnée avec les données de l’appareil : les éléments les plus récents l’emportent, rien n’est supprimé.

## Les exports lisibles

- **Ma compta › Exports** : **Livre des recettes**, **Registre des achats**, **Factures et avoirs** de l’année, en CSV pour votre experte-comptable.
- **Registres › Livre de police** : **Exporter PDF** ou **CSV**, sur la période choisie.
- Chaque liste (**Clients**, **Modèles**, **Pièces & stock**, **Matières**, **Commandes**, **Factures**…) : **Importer / Exporter** › **Excel (.xlsx)** ou **CSV (point-virgule)**. Toutes les listes sont aussi dans **Réglages › Import & export**. Voir [Importer ses listes depuis Excel](aide:importer-ses-donnees).

> **Astuce** — Avec **Sur cet appareil seulement**, faites une sauvegarde au moins une fois par semaine et rangez-la ailleurs (clé USB, disque). Un bandeau vous le rappelle après sept jours.`,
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
    updated: '2026-12-12',
    order: 3,
    body: `L’écran est pensé pour le téléphone, posé à côté de la balance.

## Pas à pas

1. **Achats & récupérations › Achat à un particulier**.
2. **Vendeur** : prénom, nom, adresse, puis **Pièce d’identité** (type), **Numéro**, **Délivrée par** et **Le**. Ajoutez la **Photo de la pièce d’identité**.
3. **Objets achetés** : une ligne par métal et par titre. **Désignation**, **Métal**, **Titre**, **Pesée** en grammes ; **Poinçons constatés** si vous en voyez. **Ajouter une ligne** pour la suivante, et photographiez les objets.
4. **Prix** : un **Prix suggéré** s’affiche (poids fin × cours du jour × votre **Taux de rachat**). Gardez-le ou saisissez le vôtre.
5. **Mode de paiement** et **Référence** (n° de chèque, virement).
6. **Signature du vendeur** sur l’écran.
7. **Vérifier et valider**, relisez l’aperçu, puis **Valider**. Le reçu est prêt à imprimer ou à télécharger en PDF.

L’achat entre dans **Matières** (en « Vieux bijoux et chutes », prêts à refondre) et, pour les métaux précieux, une ligne s’ajoute au [livre de police](aide:livre-de-police).

## Une erreur après validation

Un achat validé ne se modifie pas. Ouvrez-le et touchez **Annuler l’achat** : contre-mouvements et contre-écritures sont écrits, l’achat reste visible marqué « annulé ». Ressaisissez ensuite l’achat juste.

## Une cliente qui apporte sa matière

Choisissez **Matière cliente** : la matière est pesée et photographiée, un bon de réception est prêt, avec la signature de la cliente si vous le souhaitez. Elle reste sa propriété et n’est jamais comptée dans votre stock.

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
    updated: '2026-12-12',
    order: 4,
    body: `Une fonte a un métal. Fondez l’or et l’argent séparément : OrfèSync vous alerte si les entrées mélangent les métaux.

## Pas à pas

1. **Fontes › Nouveau lot**.
2. **Entrées** : **Ajouter une entrée** pour chaque chose qui part au creuset (vieux bijoux et chutes, grenaille pour corriger un titre, pièce ratée), et saisissez sa **Pesée**. Le titre de chaque entrée s’affiche.
3. Fondez. Le lot reste en **Brouillon** tant que vous ne l’avez pas validé : **Enregistrer le brouillon** pour y revenir plus tard.
4. **Sortie** : **Métal**, **Titre obtenu** (le titre moyen des entrées est proposé), **Pesée**, et **Entre en stock comme** (un lingot, créé au besoin, ou une matière existante du même titre).
5. **Valider la fonte**, relisez les mouvements, puis **Valider**.

La **Perte au feu** s’affiche en grammes, en pourcentage et en poids fin, avec une alerte au-delà de votre seuil (**Réglages › Mes prix**). Les entrées sortent du stock, la sortie y entre, prête pour un [lot de fabrication](aide:lancer-un-lot).

> **Bon à savoir** — Le stock ne se saisit jamais à la main : il découle de ces mouvements. Une erreur sur une fonte validée se corrige par **Annuler la validation** : chaque mouvement reçoit un contre-mouvement, le lot redevient un brouillon à corriger et à valider de nouveau.`,
  },
  {
    slug: 'lancer-un-lot',
    title: 'Lancer un lot de fabrication',
    summary: 'Un modèle, des tailles, une pesée et du temps : le coût de revient et les prix se calculent.',
    category: 'atelier',
    screens: ['/fabrication', '/modeles'],
    keywords: ['lot', 'fabrication', 'coût de revient', 'prix', 'coefficient', 'cours', 'déclinaisons', 'tailles', 'temps'],
    minutes: 3,
    updated: '2026-12-12',
    order: 5,
    body: `Le poids de référence d’un modèle sert d’estimation ; la consommation réelle se saisit par lot, d’après la pesée.

## Pas à pas

1. **Fabrication › Nouveau lot** (ou **Nouveau lot** sur la fiche du modèle), choisissez le **Modèle**.
2. **1. Modèle et quantités** : réglez la quantité de chaque déclinaison (par exemple T50, T52, deux T54, T56, T58).
3. **2. Matière pesée et fournitures** : la nomenclature du modèle propose les quantités. Remplacez-les par le poids réellement utilisé pour tout le lot (le lingot d’une fonte, du fil…). **D’après la nomenclature** reprend la proposition. Laissez vide pour enregistrer des pièces déjà faites.
4. **3. Temps et frais** : **Temps passé (minutes, tout le lot)** et **Frais divers du lot**.
5. **Enregistrer le brouillon** si vous n’avez pas fini, sinon **Valider le lot…** puis **Valider et créer les pièces** : les pièces sont créées à l’atelier, prêtes à [étiqueter](aide:etiquettes-et-scan) avec **Imprimer les étiquettes de ces … pièces**.

## Le coût de revient et les prix

La carte **4. Coût de revient et prix** détaille matière, fournitures, temps × taux horaire et frais, puis le coût par pièce. Pour chaque déclinaison, choisissez **Prix calculé** (vos coefficients pro et public) ou **Prix actuel**.

> **Astuce** — Quand le prix actuel est nettement sous le prix calculé (après une hausse du cours, par exemple), l’écart s’affiche en rouge ici et sur la fiche du modèle, et le modèle porte **Prix à revoir** dans **Modèles**. Vous décidez ensuite, modèle par modèle.

> **Bon à savoir** — Une erreur sur un lot validé se corrige par **Annuler ce lot**, tant qu’aucune pièce n’a quitté l’atelier : la matière revient en stock par contre-mouvement.`,
  },

  // ——————————————————————————————————————— Catalogue
  {
    slug: 'etiquettes-et-scan',
    title: 'Étiquettes et scan',
    summary: 'Imprimer les étiquettes QR des pièces, et scanner avec le téléphone pour l’inventaire.',
    category: 'catalogue',
    screens: ['/pieces', '/scanner', '/modeles'],
    keywords: ['étiquette', 'qr', 'scan', 'scanner', 'inventaire', 'imprimer', 'stock', 'pièce', 'référence', 'étiquettes à imprimer', 'planche', 'prix changé', 'import'],
    minutes: 3,
    updated: '2026-12-12',
    order: 3,
    body: `Chaque pièce (ou série) a une référence, un emplacement et un statut. L’étiquette porte la référence, le prix public et un QR code.

## Imprimer

1. Choisissez les pièces :
   - **Pièces & stock › Étiquettes à imprimer (N)** puis **Tout imprimer** : toutes les pièces en stock jamais étiquetées ou dont le prix a changé depuis l’étiquette ;
   - après un lot validé ou un import : **Imprimer les étiquettes de ces N pièces** ;
   - ou cochez des pièces dans la liste, puis **Étiquettes** ; depuis une fiche pièce : **Étiquette**.
2. Dans **Pièces**, affinez par **Emplacement**, **Modèle** ou **Lot**, décochez ce qui ne doit pas sortir et réglez le nombre d’étiquettes de chaque pièce (une série en propose une par exemplaire en stock).
3. **Étiquettes** : **Queue de rat 22 × 10 mm** (imprimante thermique) ou **Planche A4 · 65 étiquettes 38,1 × 21,2 mm**. Réglez au besoin **Exemplaires par pièce**, **Commencer à l’étiquette n°** pour une planche entamée, et **Afficher le prix public**. L’aperçu montre chaque planche (« Planche 1 / 3 »).
4. **Imprimer** (ou **Tout imprimer**), à l’échelle 100 %, sans marges. Faites un essai sur papier ordinaire et vérifiez que le QR se lit.
5. **Les étiquettes sont-elles bien sorties ?** **Oui, elles sont sorties** marque les pièces comme étiquetées (et retient la case où reprendre la planche A4) ; **Non, rien à marquer** si l’impression a été annulée ou ratée.

Des pièces déjà étiquetées avant OrfèSync ? **Déjà étiquetées** les retire de la liste sans rien imprimer.

## Scanner

Ouvrez **Scanner** sur le téléphone et passez-le au-dessus des étiquettes. Choisissez le mode en haut de l’écran :

- **Chercher** : un scan ouvre la fiche de la pièce (historique, emplacement).
- **Inventaire** : chaque pièce scannée est cochée ; celles qui manquent sont listées. Une pièce **Manquante** scannée propose **Retrouvée**. Voir [Faire un inventaire](aide:inventaire).
- **Caisse** : les pièces scannées partent à l’encaissement, voir [Caisse de salon](aide:caisse-de-salon).
- **Dépôt** : les pièces scannées préparent un dépôt, voir [Déposer des bijoux en boutique](aide:deposer-en-boutique).

Une étiquette illisible ? Tapez la référence à la main sous l’image.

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
    updated: '2026-12-12',
    order: 5,
    body: `::schema[cycle-depot]

## Créer le dépôt

1. **Confiés › Nouveau dépôt** : choisissez la **Boutique dépositaire** (ou **+ Nouvelle boutique**).
2. Vérifiez la **Rémunération de la boutique** (commission sur le prix public ou prix pro fixe), la **Durée (jours)** et l’**Échéance**.
3. **Pièces confiées** : scannez les étiquettes (bouton caméra), tapez les références ou touchez **Choisir**.
4. **Enregistrer le brouillon** : rien ne bouge dans le stock pour l’instant.
5. Sur la fiche du dépôt, **Bon de dépôt** télécharge le PDF ; **Faire signer et remettre** fait signer la boutique à l’écran (ou cochez la signature papier), puis **Valider la remise** : les pièces passent en boutique.

## Le portail boutique

Carte **Portail boutique** : touchez **Publier le portail**, puis copiez le lien ou **Envoyer à la boutique** (e-mail avec le bon de dépôt joint). La boutique y voit les pièces du dépôt et touche **Vendue** pour déclarer une vente, sans créer de compte. Les ventes déclarées apparaissent sur la fiche du dépôt et dans **Ma journée** (**Vendu en boutique**). **Retirer** coupe le lien immédiatement.

Sans portail, touchez **Vendue** sur la ligne de la pièce pour enregistrer la vente vous-même.

## Le relevé

**Relevé** télécharge le relevé du dépôt en PDF (pièces vendues, montant dû au prix net) ; **Envoyer le relevé** l’envoie par e-mail. **Rappel d’échéance** prévient la boutique que le dépôt arrive à son terme.

## Le retour et le règlement

1. **Préparer le retour** : scannez chaque pièce qui revient.
2. Le **Rapprochement** classe les pièces : revenues, vendues déclarées, non revenues. Une pièce non revenue est notée **Manquante**, sauf si vous la basculez en **Vendue**.
3. **Valider le retour** : le stock est à jour, le dépôt se clôt et le lien du portail est retiré.
4. **Préparer la facture de règlement** : un brouillon de [facture](aide:faire-une-facture) à la boutique, au prix net, à émettre depuis **Factures**.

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
    updated: '2026-12-12',
    order: 6,
    body: `## Avant le salon

1. **Salons › Nouveau salon** : nom, lieu, dates, puis **Créer**.
2. Sur la fiche du salon, carte **Lot emporté** : **Ajouter** les pièces qui partent dans la valise.
3. Carte **Frais** : emplacement, transport, repas… (repris dans le bilan).
4. Ouvrez la caisse une fois avant de partir, avec du réseau : elle fonctionne ensuite hors ligne.

## Pendant

1. **Ouvrir la caisse** depuis la fiche du salon, onglet **Encaisser**.
2. Scannez l’étiquette ou tapez la référence ; les pièces du lot s’affichent aussi en vignettes à toucher.
3. Ajustez le prix ou ajoutez une **Remise** (en € ou en %) si besoin.
4. Choisissez le paiement : **Espèces**, **Carte** (encaissez sur votre terminal, puis validez ici), **Virement** ou **Autre**.
5. **Encaisser**. Le ticket s’affiche (**Imprimer**) ; avec une adresse dans **Ticket par e-mail (facultatif)**, il part dès que le téléphone retrouve le réseau.

En fin de journée, l’onglet **Clôture de journée** donne le total par mode de paiement, à rapprocher de votre caisse et de votre terminal.

Une erreur de saisie, une pièce rendue sur le stand ? Dans **Clôture de journée › Tickets du jour** (ou la liste des tickets de la fiche salon), menu **⋯** › **Annuler le ticket** : la pièce revient dans le lot du salon (à l’atelier si le salon est clos), une contre-écriture est ajoutée au livre de police s’il y avait lieu, et le montant sort des recettes à la date de l’annulation. Rien n’est effacé : le ticket reste, barré « Annulé ».

> **Astuce** — Pour une vente à l’atelier, hors salon : **Salons › Caisse sans salon**.

## Après

1. **Faire l’inventaire de retour** : scannez les pièces qui rentrent. Les ventes sont déjà sorties du stock par la caisse.
2. **Valider le retour et clore le salon**. Une pièce ni vendue ni revenue est notée manquante : encaissez d’abord une vente oubliée.

Le bilan (chiffre d’affaires, frais, marge, ventes par mode de paiement et par modèle) se télécharge avec **Bilan PDF**.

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
    updated: '2026-12-12',
    order: 3,
    body: `## Créer une facture

1. **Factures › Nouvelle facture** (ou **Nouveau devis**). Depuis une commande : **Faire le devis** ou **Facture sans devis** ; depuis un dépôt clos : **Préparer la facture de règlement**.
2. Choisissez le type (**Facture**, **Devis**, **Facture d’acompte**) et le **Client**.
3. Ajoutez les lignes (**Ligne**, ou **Ajouter une pièce du stock…**). Pour chacune, la **Nature** : **Vente de bijou** ou **Prestation** (réparation, transformation, mise à taille…).
4. **Aperçu PDF** pour relire, **Enregistrer le brouillon** pour y revenir plus tard.
5. **Émettre…** puis **Émettre** : le numéro est attribué, sans trou, les pièces vendues sortent du stock et la facture ne se modifie plus.

La matière apportée par une cliente se suit sur la commande (carte **Matière de la cliente**), pas sur la facture : voir [Suivre une commande sur-mesure](aide:commande-sur-mesure).

## Devis et acompte

Sur un devis émis : **Facture d’acompte…** (pourcentage à indiquer), puis **Transformer en facture** à la livraison. Les acomptes déjà émis sont déduits.

## Envoyer et suivre

**Envoyer par e-mail** envoie le document avec le PDF joint ; **Télécharger le PDF** le garde sur l’appareil. **Enregistrer un paiement** à chaque encaissement. Une facture passe **En retard** le lendemain de son échéance ; quand une relance est due (7, 15 puis 30 jours après l’échéance), elle remonte dans **Ma journée** et, sur la facture, **Envoyer la relance** prépare l’e-mail : voir [Relancer une facture impayée](aide:relances-impayes).

## Corriger

Une facture émise ne se modifie pas : **Faire un avoir**, lié à la facture d’origine, ajustez-le puis émettez-le, et faites une nouvelle facture si besoin.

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
    updated: '2026-12-12',
    order: 9,
    body: `Votre vitrine est une page sobre, à vos couleurs, à l’adresse orfesync.fr/a/votre-atelier.

## Publier

1. **Ma vitrine** : choisissez l’**Adresse de la vitrine** (3 à 40 caractères : minuscules, chiffres, tirets).
2. Écrivez une **Phrase d’accroche** et une courte **Présentation**.
3. Ajoutez vos liens : **Instagram (lien)**, **Site ou e-shop (lien)**.
4. Cochez **Afficher les prix publics** si vous le souhaitez, et **Accepter les demandes de sur-mesure**.
5. **Modèles montrés** : cochez au moins un modèle.
6. **Publier ma vitrine**.

Les points de vente s’ajoutent tout seuls : boutiques où un dépôt est en cours, salons à venir. Rien d’autre ne quitte votre atelier : ni prix pro, ni stock, ni clients.

La vitrine ne se met pas à jour toute seule : après un changement de modèles, de prix ou de dépôts, touchez **Mettre à jour la vitrine**.

## La demande de sur-mesure

Les visiteurs peuvent vous écrire depuis la vitrine. Vous recevez la demande par e-mail ; rien n’est conservé sur nos serveurs en dehors de l’envoi.

> **Astuce** — **Retirer** dépublie la vitrine immédiatement : le lien ne fonctionne plus. Vos modèles restent dans l’app.`,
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
    updated: '2026-12-12',
    order: 1,
    body: `Avec **Métaux précieux** activé, chaque achat, vente, réception ou restitution de matière cliente, envoi ou retour de la garantie en métal précieux ajoute sa ligne au livre de police. Les fontes n’y entrent pas : la matière ne change pas de propriétaire.

::schema[vie-d-une-piece]

## Ce que vous faites

Rien dans le registre lui-même : vous travaillez dans **Achats & récupérations**, **Factures**, **Registres › Garantie**… et les lignes s’écrivent. Ouvrez **Registres › Livre de police** pour les consulter, avec les totaux d’entrées et de sorties par métal.

## Corriger une ligne

Les lignes ne se modifient pas. Corrigez l’opération d’origine (**Annuler l’achat** sur l’achat, **Faire un avoir** sur une facture) ou touchez **Annuler** sur la ligne du livre : une **contre-écriture** datée s’ajoute, la ligne d’origine reste visible.

## Vérifier et exporter

- Le badge **Chaîne vérifiée** confirme à chaque ouverture que chaque ligne suit bien la précédente ; **Chaîne rompue** signale un problème : écrivez-nous.
- Filtrez par période, sens ou métal, puis **Exporter PDF**, **CSV** ou **Imprimer**.
- **Mode contrôle** affiche le livre en plein écran, sans boutons, pour le montrer lors d’un contrôle.

## Reprendre un ancien registre

Le livre d’OrfèSync commence à votre première opération : gardez votre ancien registre papier, clos, à côté.

> **Important** — Le format du livre de police est fixé par la réglementation. Celui d’OrfèSync est à faire valider par votre bureau de garantie : rien dans l’app ne vaut validation officielle.`,
  },
  {
    slug: 'declarer-urssaf',
    title: 'Déclarer son chiffre d’affaires à l’URSSAF',
    summary: 'Retrouver les montants de ventes et de prestations du mois ou du trimestre à reporter.',
    category: 'compta',
    screens: ['/compta', '/aujourdhui'],
    keywords: ['urssaf', 'déclaration', 'chiffre d’affaires', 'micro-entreprise', 'ventes', 'prestations', 'cotisations', 'acre', 'recettes'],
    minutes: 2,
    updated: '2026-12-12',
    order: 3,
    body: `En micro-entreprise, le chiffre d’affaires se déclare en séparant ventes de marchandises et prestations de services. OrfèSync prépare les deux montants.

## Pas à pas

1. **Ma compta › URSSAF** (ou la ligne **Déclarer … à l’URSSAF** qui apparaît dans **Ma journée** à l’approche de l’échéance).
2. Choisissez le **Mois** ou le **Trimestre** : la date limite indiquée est à vérifier sur votre espace URSSAF.
3. Relevez les deux montants de **Chiffre d’affaires à déclarer** : **Ventes de marchandises (BIC)** et **Prestations de services artisanales (BIC)**, arrondis à l’euro.
4. Reportez-les sur votre espace URSSAF.

Les montants viennent des encaissements de la période (paiements de factures, tickets de caisse, ventes en ligne importées), classés selon la nature de chaque ligne. La carte **Cotisations estimées** donne un ordre de grandeur, avec les taux datés.

La **Déclaration URSSAF** (mensuelle ou trimestrielle) et le **Versement libératoire** se règlent dans **Réglages › Mes prix** (statut micro-entreprise) ; l’ACRE se coche en bas de l’onglet **URSSAF**.

## Avant de déclarer

Importez votre relevé (**Ma compta › Relevé**, voir [le guide](aide:releve-bancaire)) : un virement de cliente oublié y apparaît tout de suite. Vérifiez aussi que chaque paiement reçu est bien enregistré sur sa facture (**Factures › À encaisser**) et que vos appareils sont synchronisés : un encaissement oublié manquerait dans le montant. Voir [Ma compta en un coup d’œil](aide:ma-compta).

> **Important** — Taux, seuils et échéances changent. OrfèSync les affiche datés, à titre indicatif : vérifiez-les sur votre espace URSSAF ou avec votre experte-comptable.`,
  },

  // ——————————————————————————————————————— Compte
  {
    slug: 'abonnement-et-essai',
    title: 'Abonnement et essai',
    summary: 'L’essai gratuit, les formules, et ce qui se passe à la fin de l’essai.',
    category: 'compte',
    screens: ['/reglages'],
    keywords: ['abonnement', 'essai', 'prix', 'tarif', 'facture', 'résilier', 'carte', 'lecture seule', 'formule', 'mensuel', 'annuel', 'paiement'],
    minutes: 2,
    updated: '2026-12-12',
    order: 1,
    body: `## L’essai

L’essai gratuit démarre à votre première connexion, sans carte bancaire. Toutes les fonctionnalités sont ouvertes. Les jours restants s’affichent en bas du menu, sous le nom de votre atelier, et la date de fin dans **Réglages › Abonnement**. Un bandeau vous prévient sept jours avant la fin.

## Les formules

- **Mensuel** : 9 € par mois, TVA incluse, sans engagement.
- **Annuel** : 90 € par an, TVA incluse (deux mois offerts).

1. Ouvrez **Réglages › Abonnement**.
2. Touchez **Choisir cette formule** sous la formule voulue : le paiement sécurisé s’ouvre.
3. Une fois revenue dans OrfèSync, l’abonnement s’active en quelques secondes.

Abonnez-vous pendant l’essai si vous le souhaitez : vous gardez vos jours d’essai, le premier prélèvement n’a lieu qu’à la fin de l’essai.

## Gérer son abonnement

Une fois abonnée, **Gérer mon abonnement, ma carte et mes factures** permet de changer de formule, de carte, de télécharger vos factures ou de résilier. Après résiliation, l’accès reste complet jusqu’à la fin de la période payée.

## À la fin de l’essai, ou si vous arrêtez

L’app passe en **lecture seule** : vous consultez tout et vous pouvez [exporter vos données](aide:exporter-ses-donnees). Rien n’est effacé. Vous reprenez où vous en étiez en vous abonnant.

> **Bon à savoir** — En cas d’échec de paiement, vous gardez l’accès complet le temps de mettre à jour votre carte : sans régularisation sous 14 jours, l’app passe en lecture seule. Un mois peut aussi être offert grâce au [parrainage](aide:parrainage).`,
  },
  {
    slug: 'ecrire-a-l-equipe',
    title: 'Écrire à l’équipe',
    summary: 'Signaler un problème, poser une question, proposer une idée depuis l’app.',
    category: 'compte',
    screens: ['/aide'],
    keywords: ['aide', 'contact', 'support', 'problème', 'bug', 'question', 'idée', 'équipe', 'mes demandes', 'réponse'],
    minutes: 2,
    updated: '2026-12-12',
    order: 2,
    body: `Une vraie personne vous répond, en général sous un jour ouvré.

## Depuis l’app

1. Ouvrez **Aide** dans le menu (sur téléphone : **Plus › Aide**), ou le bouton **?** en haut de l’écran puis **Écrire à l’équipe**. Dans **Aide & contact**, vous pouvez aussi toucher directement **Signaler un problème**, **Poser une question** ou **Proposer une idée**.
2. Choisissez le type : **Un problème**, **Une question** ou **Une idée**.
3. Résumez **En une phrase**, puis décrivez **Les détails** : ce que vous faisiez, ce qui s’est passé, ce que vous attendiez.
4. Laissez cochée **Joindre des informations techniques** si vous le souhaitez : **Voir exactement ce qui est envoyé** montre la liste. Aucune donnée de votre atelier (stock, clients, factures) n’est jointe.
5. Touchez **Envoyer**.

La réponse arrive dans **Aide & contact › Mes demandes** et par e-mail. Une pastille sur **Aide** et sur le bouton **?** signale une réponse non lue.

> **Important** — N’écrivez pas les noms ou coordonnées de vos clientes : parlez d’« une cliente », d’« une facture de mardi ». Si OrfèSync repère le nom d’une de vos clientes dans le message, il vous le signale avant l’envoi.

## Sans l’app

Écrivez à contact@orfesync.fr, ou utilisez le formulaire de la page Contact du site.

> **Astuce** — Avant d’écrire, tapez votre question dans la recherche de l’aide : un guide y répond peut-être déjà. Pendant que vous rédigez une question, OrfèSync vous propose aussi les guides qui semblent y répondre. Pour bien commencer, voir [votre première heure](aide:premiere-heure).`,
  },
];

export const ARTICLES: HelpArticle[] = [...BASE, ...DEMARRER, ...ROUTINES, ...ATELIER, ...VENTES, ...COMPTA];
