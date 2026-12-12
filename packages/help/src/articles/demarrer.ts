import type { HelpArticle } from '../types';

/**
 * Bien démarrer, Vos données (complément) et Compte : guides vérifiés face au code de l'app le 2026-12-12.
 * Libellés en **gras** exactement comme dans l'app.
 */
const U = '2026-12-12';

export const DEMARRER: HelpArticle[] = [
  // ——————————————————————————————————————— Bien démarrer
  {
    slug: 'bienvenue-configuration',
    title: 'La configuration guidée',
    summary: 'Les six étapes qui préparent votre atelier à la création du compte, et comment les reprendre ensuite.',
    category: 'demarrer',
    screens: ['/bienvenue', '/reglages'],
    keywords: ['configuration', 'bienvenue', 'inscription', 'premiers pas', 'assistant', 'onboarding', 'démarrage', 'stock initial'],
    minutes: 3,
    updated: U,
    order: 2,
    body: `Juste après la création de votre compte, OrfèSync ouvre la **configuration guidée**. Six étapes, quelques minutes : tout reste modifiable ensuite dans **Réglages**.

## Les six étapes

1. **Votre atelier** : votre prénom (pour vous saluer sur **Ma journée**), le nom de l’atelier, nom et prénom ou raison sociale (sur vos factures), SIRET (facultatif pour commencer), **Statut**, **TVA** et adresse.
2. **Métaux précieux** : **Oui, des métaux précieux** affiche le livre de police, les fontes et les cours ; vous pouvez noter votre poinçon de maître, votre bureau de garantie et votre n° de déclaration d’existence. **Non, des bijoux fantaisie** masque fontes et registres.
3. **Vos données** : **Cloud OrfèSync (recommandé)**, **Google Drive**, **OneDrive**, **Nextcloud** ou **Sur cet appareil seulement**. Pour un Drive, la connexion se fait tout de suite : **Connecter maintenant** vous envoie sur la page de Google ou de Microsoft, puis vous ramène à cette étape avec vos réponses ; pour Nextcloud, saisissez l’adresse de votre Nextcloud sur place. Tant que le service choisi n’est pas connecté, **Continuer** reste grisé : connectez-le ou choisissez une autre option. Voir [Où vivent mes données](aide:ou-vivent-mes-donnees).
4. **Vos prix** : taux horaire, coefficients pro et public, arrondi du prix public. Ce sont des valeurs d’exemple, à adapter.
5. **Votre compta** : **Je la fais moi-même** ou **Une experte-comptable**. En micro-entreprise, choisissez aussi la périodicité de la **Déclaration URSSAF** et cochez, le cas échéant, le versement libératoire.
6. **Premières matières** : cochez les matières que vous avez déjà (argent 925 en fil, or 750 en chutes, laiton…) et indiquez leur poids si vous le connaissez. Il est enregistré comme « stock initial ».

Touchez **Terminer** : vous arrivez sur **Ma journée**.

> **Astuce** — Pas encore prête à saisir ? À la première étape, **Découvrir avec un atelier d’exemple** ouvre un atelier fictif déjà rempli, séparé de vos vraies données. Voir [Essayer avec des données de test](aide:essayer-avec-des-donnees-de-test).

## Modifier ensuite

Tout se reprend dans **Réglages** : onglets **Atelier**, **Mes prix**, **Mes modules**, **Données & synchro**. Le détail est dans [Configurer son atelier](aide:configurer-son-atelier).

> **Important** — Le statut, le régime de TVA et la périodicité URSSAF sont vos choix : OrfèSync les applique, il ne les décide pas. En cas de doute, demandez à votre experte-comptable ou à l’URSSAF.`,
  },
  {
    slug: 'se-reperer-dans-l-app',
    title: 'Se repérer dans l’app',
    summary: 'Le menu, la recherche, le bouton Nouveau, la barre du téléphone et l’aide « ? » : où trouver quoi.',
    category: 'demarrer',
    screens: ['/aujourdhui', '/aide'],
    keywords: ['menu', 'navigation', 'recherche', 'raccourci', 'cmd k', 'ctrl k', 'téléphone', 'barre', 'plus', 'aide', 'nouveau', 'synchro'],
    minutes: 3,
    updated: U,
    order: 4,
    body: `## Le menu

Sur ordinateur, le menu de gauche range les écrans par usage :

- **Ma journée**, votre page d’accueil ;
- **Atelier** : **Matières**, **Achats & récupérations**, **Fontes**, **Fabrication** ;
- **Catalogue** : **Modèles**, **Pièces & stock** ;
- **Ventes** : **Commandes**, **Clients**, **Confiés**, **Salons**, **Boutique en ligne**, **Factures** ;
- **Administratif** : **Registres**, **Ma compta**, **Ma vitrine**.

Touchez le titre d’un groupe pour le replier. Une pastille rouge signale ce qui attend : factures impayées, dépôts proches de l’échéance, commandes en retard. En bas : **Aide**, **Réglages**, le nom de votre atelier (avec les jours d’essai restants) et **Se déconnecter**.

Les modules que vous n’utilisez pas se masquent dans **Réglages › Mes modules**. Fontes et Registres n’apparaissent que si vous travaillez des métaux précieux.

## La recherche

La barre **Rechercher une pièce, un client, une facture…** en haut de l’écran, ou le raccourci **⌘ K** sur Mac (**Ctrl K** sur PC), ouvre la recherche. Tapez une référence de pièce, un nom de client, un modèle, un numéro de facture, ou le nom d’un écran (« compta », « étiquettes »). À partir de trois lettres, les guides d’aide qui correspondent s’affichent aussi.

## Le bouton Nouveau

**Nouveau** (le **+** en haut à droite) crée depuis n’importe quel écran : **Achat de matière**, **Lot de fabrication**, **Facture ou devis**, **Dépôt en boutique**, **Commande**.

## Sur le téléphone

Une barre en bas d’écran donne accès à **Ma journée**, **Pièces**, **Scanner**, **Ventes** (vos factures) et **Plus**, qui ouvre le menu complet, avec **Aide** et **Réglages**. En haut, l’icône de scan ouvre directement le **Scanner**.

## L’aide « ? »

Le bouton **?** en haut de l’écran propose les guides utiles à l’écran affiché, lisibles sans le quitter, une recherche dans l’aide, **Écrire à l’équipe**, **Mes demandes** et **Nouveautés**. Il fonctionne hors ligne. Sur téléphone, passez par **Plus › Aide**.

## La synchronisation

Il n’y a pas de voyant permanent : quand tout va bien, rien ne s’affiche. Un bandeau apparaît en haut de l’écran seulement en cas de souci (synchro qui n’aboutit pas, Drive à reconnecter, sauvegarde à faire). L’état détaillé est dans **Réglages › Données & synchro**, rubrique **État de la synchro**. Voir [Plusieurs appareils](aide:plusieurs-appareils).`,
  },
  {
    slug: 'ma-journee',
    title: 'Ma journée',
    summary: 'Ce que montre votre page d’accueil : actions rapides, repères du mois, liste « À faire » et activité.',
    category: 'demarrer',
    screens: ['/aujourdhui'],
    keywords: ['ma journée', 'accueil', 'tableau de bord', 'à faire', 'urgent', 'relance', 'impayé', 'échéance', 'cours du jour', 'encaissé'],
    minutes: 3,
    updated: U,
    order: 5,
    body: `**Ma journée** rassemble ce qui vous attend, du plus urgent au moins pressé. Elle se remplit toute seule à partir de ce que vous saisissez ailleurs.

## En haut

Un bonjour avec votre prénom (à renseigner dans **Réglages › Atelier**), la date et le nombre de choses à faire, dont les urgentes.

Puis les **actions rapides** : **Vendre** (la caisse), **Racheter de l’or** (si vous travaillez les métaux précieux), **Lancer un lot**, **Commande**, **Dépôt**, **Devis ou facture**, **Scanner**.

## Les repères du mois

- **Encaissé** ce mois-ci, comparé à la même période du mois précédent ;
- **Pièces vendues ce mois** ;
- **Pièces à l’atelier** : prêtes à vendre ou réservées ;
- **En dépôt en boutique** : nombre de pièces confiées et leur valeur au prix public.

Chaque repère ouvre l’écran correspondant.

## À faire

Une seule liste, le plus urgent en premier (rouge = en retard, orange = bientôt) :

- **Relancer** un client quand une relance est due : 7 jours après l’échéance de la facture, puis 15 et 30 jours (la ligne disparaît une fois la relance envoyée ; voir [Relancer une facture impayée](aide:relances-impayes)) ;
- **Récupérer le dépôt** échu, ou **Préparer le retour** d’un dépôt qui arrive à échéance dans les 14 jours ;
- **Envoyer le portail** à une boutique qui ne l’a pas encore ;
- **Livrer** une commande prête, ou une commande **en retard** ;
- **Devis sans réponse** depuis plus de 7 jours ;
- **Racheter** une matière passée sous son seuil d’alerte ;
- **Déclarer** à l’URSSAF (en micro-entreprise, dans le mois qui précède l’échéance) ;
- **Classer … opérations du relevé** importé, ou **Importer le relevé bancaire** si le dernier date de plus d’un mois ([le guide](aide:releve-bancaire)) ;
- **Mettre à jour les cours** si vous les avez saisis vous-même il y a plus de 3 jours : la ligne ouvre directement la carte **Cours des métaux** de **Réglages › Mes prix**.

Touchez une ligne pour ouvrir la fiche concernée. Quand tout est fait : « Tout est à jour. Belle journée à l’établi. »

## L’activité

À droite (ou plus bas sur téléphone) : **Vendu en boutique** (ventes déclarées par vos dépositaires ces 14 derniers jours), votre **prochain salon** et son lot, les **Commandes à l’établi** avec leurs étapes, et le **Cours du jour** des métaux (or, argent, platine, gramme de métal pur), à vérifier avant un rachat. Son bouton **Modifier** (ou **Saisir** s’il n’y a encore aucun cours) ouvre la carte **Cours des métaux** de **Réglages › Mes prix**.

> **Bon à savoir** — Les cartes suivent vos modules : un module masqué dans **Réglages › Mes modules** disparaît aussi de **Ma journée**. Tant qu’aucune matière n’est saisie, une carte **Pour commencer** propose **Ajouter mes matières**, **Créer mon premier modèle** et **Lire les guides**.`,
  },
  {
    slug: 'importer-ses-donnees',
    title: 'Importer ses listes depuis Excel',
    summary: 'Reprendre vos clients, modèles, pièces, matières, dépenses et fournisseurs depuis Excel, un CSV ou un copier-coller.',
    category: 'demarrer',
    screens: ['/reglages', '/clients', '/modeles', '/pieces', '/matieres', '/achats', '/compta'],
    keywords: ['import', 'importer', 'excel', 'csv', 'tableur', 'google sheets', 'numbers', 'coller', 'copier-coller', 'colonnes', 'doublons', 'reprise', 'migration', 'export', 'modèle excel'],
    minutes: 4,
    updated: U,
    order: 6,
    body: `Inutile de tout ressaisir : vos tableaux Excel, Numbers, Google Sheets ou CSV s’importent. Vous choisissez à quoi correspond chaque colonne et vous voyez le résultat avant de valider.

## Ce qui s’importe

- **Clients** : particuliers et boutiques, avec leurs coordonnées ;
- **Catalogue** : une ligne par déclinaison (taille, métal, finition) ; les lignes d’un même modèle forment le modèle ;
- **Pièces** : bijoux déjà fabriqués, entrés à l’atelier comme un inventaire ;
- **Matières** : métaux, fournitures et emballages, avec un stock de départ facultatif ;
- **Dépenses** : votre cahier de dépenses ou un export comptable ;
- **Fournisseurs**.

**Commandes** et **Factures et devis** s’exportent seulement.

## Pas à pas

1. Ouvrez la liste concernée (par exemple **Clients**) et touchez **Importer / Exporter**, puis **Depuis un fichier Excel ou CSV** ou **Coller un tableau**. Vous pouvez aussi passer par **Réglages › Import & export**.
2. **Fichier** : glissez votre fichier (.xlsx, .xls, .csv, .ods) ou touchez **Choisir un fichier**. Pour un collage, collez les cellules (en-têtes compris) puis **Lire le tableau**. Si le classeur a plusieurs feuilles, choisissez la bonne.
3. **Colonnes** : en face de chaque **Colonne de votre fichier**, choisissez le **Champ OrfèSync**, ou **Ne pas importer**. OrfèSync propose déjà les correspondances évidentes et retient votre réglage pour le prochain import du même fichier. Touchez **Vérifier**.
4. **Vérification** : OrfèSync compte les lignes prêtes, déjà présentes et en erreur. Filtrez avec **Toutes**, **Prêtes**, **Déjà présentes**, **Erreurs**.
5. Touchez **Importer** (le bouton indique le nombre de lignes).

> **Astuce** — Sur les écrans **Clients**, **Modèles**, **Pièces & stock**, **Matières** et l’onglet **Dépenses & achats** de **Ma compta**, collez directement un tableau copié depuis Excel (⌘ V ou Ctrl V) : l’assistant s’ouvre tout seul.

## Les doublons

Une ligne est « déjà présente » si elle existe dans OrfèSync ou plus haut dans le fichier : même e-mail ou même nom pour un client, même référence pour une pièce, même nom pour une matière ou un fournisseur, même date, montant et libellé pour une dépense. Vous choisissez :

- **Les ignorer** (recommandé : rien n’est modifié) ;
- **Compléter les fiches existantes** : seuls les champs vides sont remplis, rien n’est écrasé ;
- **Les importer quand même** : crée des doublons.

## Après l’import

**Lignes à corriger (Excel)** télécharge les lignes refusées avec la raison, à corriger puis réimporter. **Annuler cet import** retire ce qui a été créé ; vous pouvez aussi l’annuler plus tard dans **Réglages › Import & export**, rubrique **Imports récents**. Ce qui a été modifié ou utilisé depuis (pièce vendue, matière consommée) est gardé.

> **Bon à savoir** — Le stock ne se tape jamais : un stock de départ importé entre au journal comme un inventaire. Votre fichier reste sur votre appareil, rien n’est envoyé avant votre validation.

## Exporter et modèles à remplir

Le même menu **Importer / Exporter** propose **Excel (.xlsx)** et **CSV (point-virgule)** : sur une liste filtrée, seule la liste affichée part. **Modèle Excel à remplir** télécharge un fichier avec les bonnes colonnes et une ligne d’exemple. Pour vos produits en ligne, voir [Boutique en ligne](aide:boutique-en-ligne).`,
  },
  {
    slug: 'essayer-avec-des-donnees-de-test',
    title: 'Essayer avec des données de test',
    summary: 'Ouvrir un atelier fictif déjà rempli pour tout essayer sans toucher à vos vraies données.',
    category: 'demarrer',
    screens: ['/reglages', '/bienvenue'],
    keywords: ['démo', 'démonstration', 'exemple', 'données de test', 'essayer', 'atelier fictif', 'tester', 'remise à zéro', 'tout supprimer'],
    minutes: 2,
    updated: U,
    order: 7,
    body: `Envie de voir un livre de police rempli, un dépôt en cours ou une caisse de salon avant de saisir les vôtres ? OrfèSync propose un atelier fictif déjà rempli : matières, modèles, pièces, dépôt, salons, clientes, factures et livre de police.

## Ouvrir l’atelier d’exemple

1. Ouvrez **Réglages › Données de test**.
2. Touchez **Charger les données de test**.

Vous pouvez aussi le faire dès la configuration guidée : **Découvrir avec un atelier d’exemple**.

Un bandeau **Mode démonstration** reste affiché en haut de chaque écran tant que vous y êtes.

## Ce qu’il faut savoir

- L’atelier d’exemple vit dans un espace séparé : vos vraies données ne sont ni modifiées ni mélangées.
- Rien n’est synchronisé ni envoyé. **Données & synchro** et **Parrainage** sont indisponibles pendant la démonstration.
- Essayez librement : créez, vendez, faites une fonte.

## Recommencer ou quitter

- **Recommencer** (dans le bandeau) ou **Recharger les données de test** (dans **Réglages › Données de test**) repart d’un atelier d’exemple neuf.
- **Quitter la démonstration** vous ramène à votre atelier, tel que vous l’aviez laissé.

## Repartir de zéro

Après vos essais, si vous voulez effacer aussi votre propre atelier pour recommencer la configuration : **Réglages › Données de test › Tout supprimer**. Tapez **SUPPRIMER** pour confirmer. Voir [Effacer un appareil ou repartir de zéro](aide:effacer-un-appareil).

> **Important** — **Tout supprimer** est irréversible. Faites d’abord une sauvegarde si vous voulez garder une copie : [Exporter ses données](aide:exporter-ses-donnees).`,
  },
  {
    slug: 'personnaliser-documents',
    title: 'Personnaliser ses documents',
    summary: 'Votre logo et votre couleur sur les factures, devis, bons de dépôt, reçus et certificats.',
    category: 'demarrer',
    screens: ['/reglages', '/factures'],
    keywords: ['logo', 'couleur', 'identité', 'personnaliser', 'facture', 'pdf', 'en-tête', 'marque', 'pied de facture', 'propulsé par'],
    minutes: 2,
    updated: U,
    order: 8,
    body: `Vos documents portent votre identité : factures, devis, bons de dépôt, reçus, certificats et bilans.

## Votre logo

1. Ouvrez **Réglages › Atelier**, carte **Identité des documents**.
2. Touchez **Importer un logo** et choisissez une image PNG (fond transparent conseillé) ou JPEG.
3. Pour le remplacer : **Changer le logo** ; pour l’enlever : **Retirer**.

Sans logo, vos initiales s’affichent sur un carré de votre couleur. L’image est réduite sur l’appareil et gardée avec vos données.

## Votre couleur

Sous **Couleur d’accent**, choisissez une teinte proposée (Grenat, Encre, Sapin, Bleu nuit, Prune, Ocre, Olive) ou saisissez votre propre **Code couleur** au format #rrggbb.

## Vérifier le rendu

**Aperçu d’une facture** ouvre une facture d’exemple en PDF, avec vos réglages. Elle n’a aucune valeur et n’est pas numérotée.

## Les informations imprimées

Le nom, l’adresse, le SIRET, la TVA, l’IBAN, le **Délai de paiement (jours)** et le **Pied de facture** viennent de la carte **Votre atelier**, juste au-dessus, dans le même onglet. Pensez à **Enregistrer**.

## La mention OrfèSync

La case **Mentionner OrfèSync sur mes documents et e-mails** ajoute « Propulsé par OrfèSync » en bas de vos envois, et un QR sur ceux destinés aux boutiques. Décochez-la si vous préférez. Elle sert aussi au [parrainage](aide:parrainage).

> **Bon à savoir** — Les mentions de vos factures découlent de votre statut et de votre régime de TVA. Faites-les vérifier par votre experte-comptable lors de votre installation. Voir [Faire une facture](aide:faire-une-facture).`,
  },

  // ——————————————————————————————————————— Vos données
  {
    slug: 'effacer-un-appareil',
    title: 'Effacer un appareil ou repartir de zéro',
    summary: 'Se déconnecter, vider un appareil prêté ou revendu, ou tout effacer pour recommencer la configuration.',
    category: 'donnees',
    screens: ['/reglages'],
    keywords: ['effacer', 'supprimer', 'vider', 'déconnexion', 'appareil prêté', 'revendre', 'remise à zéro', 'réinitialiser', 'tout supprimer'],
    minutes: 2,
    updated: U,
    order: 4,
    body: `Trois gestes, du plus léger au plus radical.

## Se déconnecter

En bas du menu, **Se déconnecter**. Vos données restent sur l’appareil et dans votre sauvegarde ; vous les retrouvez en vous reconnectant.

## Effacer cet appareil

Pour un ordinateur prêté, une tablette revendue :

1. **Réglages › Import & export**, carte **Export et appareil**.
2. Touchez **Effacer cet appareil** et confirmez.

Seules les données de cet appareil sont effacées. Votre sauvegarde (Cloud OrfèSync, Drive…) n’est pas touchée.

> **Important** — Avec **Sur cet appareil seulement**, il n’existe aucune autre copie : touchez d’abord **Tout exporter (.orfe)**, sinon vos données seront perdues.

## Tout supprimer

Pour repartir d’un atelier vide (après des essais, par exemple) :

1. **Réglages › Données de test**, carte **Tout supprimer**.
2. Laissez cochée **Vider aussi la sauvegarde** si vous utilisez une synchro : sinon, elle ramènerait les données au prochain démarrage.
3. Tapez **SUPPRIMER**, puis touchez **Tout supprimer**.

La configuration guidée se relance. Votre compte et votre abonnement ne sont pas touchés.

> **Important** — C’est irréversible. Si vous tenez un livre de police, gardez-en un export : [Exporter ses données](aide:exporter-ses-donnees).`,
  },

  // ——————————————————————————————————————— Compte
  {
    slug: 'mot-de-passe-et-connexion',
    title: 'Connexion et mot de passe',
    summary: 'Se connecter, retrouver un mot de passe oublié, le changer, et activer un compte reçu par invitation.',
    category: 'compte',
    screens: ['/reglages', '/login'],
    keywords: ['connexion', 'mot de passe', 'oublié', 'login', 'se connecter', 'réinitialiser', 'changer', 'invitation', 'compte', 'sécurité', 'déconnexion'],
    minutes: 2,
    updated: U,
    order: 3,
    body: `Votre compte OrfèSync se connecte avec votre e-mail et un mot de passe d’au moins 8 caractères.

## Créer son compte

Sur l’écran de connexion, **Créer mon compte (essai gratuit)** : prénom et nom, e-mail, mot de passe, puis acceptez les conditions et touchez **Créer mon compte**. Aucune carte bancaire n’est demandée. La [configuration guidée](aide:bienvenue-configuration) s’ouvre ensuite.

## Se connecter

Saisissez votre **E-mail** et votre **Mot de passe**, puis **Se connecter**. Sur un nouvel appareil, OrfèSync retrouve ensuite votre atelier : voir [Plusieurs appareils](aide:plusieurs-appareils).

## Mot de passe oublié

1. Sur l’écran de connexion, touchez **Mot de passe oublié ?**.
2. Saisissez votre e-mail, puis **Recevoir le lien**.
3. Ouvrez le lien reçu par e-mail, choisissez un **Nouveau mot de passe**, confirmez-le et touchez **Enregistrer**.

Le lien a une durée limitée : s’il a expiré, recommencez. Réinitialiser le mot de passe ne touche pas aux données de votre atelier.

## Changer son mot de passe

1. **Réglages › Sécurité**.
2. Saisissez le **Mot de passe actuel**, puis le nouveau deux fois.
3. Laissez cochée **Déconnecter mes autres appareils** si vous pensez qu’on a pu voir votre ancien mot de passe.
4. Touchez **Changer le mot de passe**.

## Vous avez reçu une invitation

Le lien de l’e-mail ouvre une page de bienvenue à votre nom : choisissez un mot de passe, confirmez-le et touchez **Créer mon compte**. Votre essai démarre à cette première connexion.

> **Bon à savoir** — Un appareil partagé ? En bas du menu, **Se déconnecter** ferme votre session ; vos données restent sur l’appareil et dans votre sauvegarde. Pour les effacer de l’appareil, voir [Effacer un appareil ou repartir de zéro](aide:effacer-un-appareil).`,
  },
  {
    slug: 'parrainage',
    title: 'Parrainer un atelier',
    summary: 'Votre lien et votre QR de parrainage : un mois offert à l’atelier invité, un mois gagné pour vous.',
    category: 'compte',
    screens: ['/reglages'],
    keywords: ['parrainage', 'parrain', 'inviter', 'recommander', 'lien', 'qr', 'mois offert', 'gratuit', 'salon', 'code'],
    minutes: 2,
    updated: U,
    order: 4,
    body: `Une créatrice voisine de stand vous demande ce que vous utilisez ? Donnez-lui votre lien.

## Où trouver son lien

Ouvrez **Réglages › Parrainage** (ou, quand **Ma journée** est à jour, **Faire découvrir OrfèSync**). Votre lien s’affiche avec votre code. Il faut être en ligne pour le voir.

- L’icône de copie copie le lien.
- **Partager** ouvre le partage du téléphone (message, e-mail…), avec un petit texte de présentation.
- **QR à imprimer** télécharge le QR en grande taille, à poser sur votre stand de salon.

## Ce que chacun y gagne

- L’atelier qui s’inscrit avec votre lien a un mois d’essai en plus.
- Quand il s’abonne, vous gagnez un mois : déduit de votre prochaine facture si vous êtes abonnée, sinon ajouté à votre essai.

Les compteurs **Ateliers inscrits**, **Abonnés** et **Mois gagnés** suivent vos invitations. Les mois gagnés sont plafonnés par an ; le plafond est affiché sous le compteur.

## Vos documents font le reste

Avec la case **Mentionner OrfèSync sur mes documents et e-mails** (dans **Réglages › Atelier**), vos bons de dépôt, relevés, portail boutique, vitrine et certificats portent « Propulsé par OrfèSync » avec votre lien. Voir [Personnaliser ses documents](aide:personnaliser-documents).

> **Bon à savoir** — Le parrainage ne vaut que pour de nouveaux comptes, jamais pour votre propre compte, et ses conditions peuvent évoluer : celles affichées dans **Réglages › Parrainage** font foi. Il est indisponible en mode démonstration.`,
  },
];
