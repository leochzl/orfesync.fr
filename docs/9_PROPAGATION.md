# OrfèSync — Ma journée, documents et propagation

> Version 0.1 — 2026-12-10 · Demande de Léo : revoir l'accueil du point de vue de l'artisane, faire de beaux PDF à la marque de l'atelier, envoyer de vrais e-mails aux boutiques (confiés…) et faire en sorte que **l'usage normal d'une créatrice fasse connaître OrfèSync** (ambassadrice comprise).
> Statut : **à valider par Léo** ; codé dans la foulée sur sa demande (« go »), tout est réglable ou retirable.

## 1. Principe : la propagation par l'usage, jamais par la pub

OrfèSync ne démarche personne à la place de l'atelier. Il se fait connaître **quand l'atelier envoie quelque chose d'utile** à quelqu'un : un bon de dépôt à une boutique, un lien de portail, une facture, un certificat, une vitrine.
Chaque envoi porte, discrètement, la mention « Propulsé par OrfèSync » et un lien **parrainé** (code de l'atelier). Règles :

- La mention ne prend jamais le pas sur l'atelier : son nom, son logo et sa couleur d'abord ; OrfèSync en pied de page, petit, gris.
- Ton différent selon le destinataire : une **cliente** voit une simple signature (« Propulsé par OrfèSync ») ; une **boutique** ou un **pro** voit en plus une invitation (« Vous travaillez avec des créateurs ? »), parce que c'est là que se trouvent les futurs utilisateurs.
- Non désactivable (décision du 2026-12-22) : la mention figure sur tous les documents et e-mails ; un ancien réglage `branding.poweredBy: false` est ignoré. Chaque atelier inscrit par ce lien rapporte un mois.
- Aucune adresse de destinataire n'est gardée par OrfèSync pour le marketing (le journal `email_log` ne garde qu'une empreinte, comme aujourd'hui).

## 2. Ma journée (`/aujourdhui`) — revue « dans la peau de l'artisane »

Constats sur l'atelier d'exemple (bureau et téléphone) :

| Constat | Correction |
|---|---|
| Sur téléphone les cartes débordent à droite (« Tout voir », dates coupées) | Grille `min-w-0`, en-têtes de carte qui passent à la ligne |
| « Bonjour, Atelier des Lices » : on salue une raison sociale | « Bonjour Jeanne » (prénom saisi à la configuration, sinon nom de l'atelier) |
| Aucune action directe : il faut passer par « Nouveau » ou le menu pour vendre, racheter, lancer un lot | Rangée d'**actions rapides** : Vendre, Racheter de l'or, Lancer un lot, Nouvelle commande, Dépense, Scanner |
| Pas de repère chiffré : « est-ce que mon mois va bien ? » | Bandeau **Ce mois-ci** : chiffre d'affaires encaissé (vs mois dernier), pièces vendues, pièces en stock / en dépôt, valeur en dépôt |
| Les ventes déclarées par les boutiques (portail) n'apparaissent nulle part à l'accueil | Carte **Ventes en boutique** : dernières ventes déclarées sur les portails (7 jours) |
| Dépôts : seulement ceux à < 14 j d'échéance ; un dépôt sans portail publié passe inaperçu | Carte dépôts : échéances + « portail jamais consulté » + « relevé à faire » |
| Devis envoyés sans réponse, commandes prêtes non livrées : invisibles | Ajoutés à la carte « À faire » (devis > 7 j, commandes prêtes) |
| Cartes de hauteurs différentes étirées (carte « Prochain salon » vide aux deux tiers) | Colonnes indépendantes (pas d'étirement) |
| Quand tout est fait, la page est vide | Message « Tout est à jour » + suggestion utile (publier la vitrine, parrainer un atelier) |
| Cours du jour : grande carte même saisie à la main il y a des jours | Carte compacte, date en évidence ; « à mettre à jour » si > 3 j ; « Modifier » et « Mettre à jour les cours » ouvrent la carte **Cours des métaux** (Réglages › Mes prix, ancre `#cours`) |
| « Relancer … » dès J+1 alors que la fiche facture ne propose la relance qu'à J+7 | Une seule règle (`reminderDue`) : la ligne apparaît quand une relance est due (J+7, J+15, J+30) et disparaît une fois envoyée ; « En retard » reste affiché dans Factures dès J+1 |
| Salon : pas de compte à rebours ni d'état du lot | « Dans 18 jours · lot de 12 pièces prêt / à préparer » |

## 3. Documents PDF à la marque de l'atelier

Un **gabarit commun** (`apps/app/src/features/pdf/`) pour tous les PDF :
- Polices Geist / Geist Mono (déjà servies dans `/fonts/pdf`), filet d'accent en tête, angles droits (charte OrfèSync).
- **Logo de l'atelier** (Réglages → Atelier : import PNG/JPEG, stocké en blob local) et **couleur d'accent** (défaut grenat OrfèSync). Sans logo : monogramme (initiales) + nom.
- Pied de page : coordonnées / mentions de l'atelier, pagination, et « Propulsé par OrfèSync · orfesync.fr » (toujours).
- Mentions juridiques inchangées (toujours « à faire valider »).

| Document | État avant | Après |
|---|---|---|
| Facture, devis, avoir, acompte | PDF Helvetica, sans logo | Gabarit commun |
| Bon de dépôt, avenant, relevé | PDF Geist, sans logo, sans totaux mis en valeur | Gabarit commun ; bloc « Portail boutique » avec QR vers le lien du dépôt |
| Certificat d'authenticité (A6) | Helvetica/Times | Gabarit commun (format carte), QR vitrine |
| **Livre de police** | Impression navigateur | **PDF registre** paginé : en-tête atelier, n° de déclaration d'existence, poinçon, totaux par métal, empreinte de chaîne |
| **Reçu de rachat / bon de récupération** | Impression navigateur | **PDF** remis au vendeur (identité, pesée, titre, prix, mode de paiement, signature) |
| Bordereau bureau de garantie, bilan de salon, récap URSSAF | Absents | Bilan de salon en PDF ; les deux autres restent à faire (§6) |

## 4. E-mails envoyés par l'atelier (designés, au nom de l'atelier)

Expéditeur : « {Atelier} via OrfèSync <atelier@orfesync.fr> », réponse vers l'e-mail de l'atelier. Charte e-mail existante (`packages/auth/src/email.ts`), en-tête au nom de l'atelier (initiales ou nom en couleur d'accent), pied « Propulsé par OrfèSync ».

| E-mail | Destinataire | Contenu | Pied |
|---|---|---|---|
| **Bon de dépôt** (nouveau) | Boutique | Récap (n°, nb de pièces, valeur publique, échéance), bouton « Ouvrir le portail du dépôt », PDF joint | Invitation pro |
| **Rappel d'échéance de dépôt** (nouveau) | Boutique | Échéance, pièces encore en boutique, lien portail | Invitation pro |
| **Relevé de dépôt** (nouveau) | Boutique | Vendues / revenues / montant dû, PDF joint | Invitation pro |
| Facture, devis, avoir, relance | Client·e | Inchangé, mis en forme | Signature |
| Suivi de commande | Client·e | Étapes de fabrication (frise), date prévue | Signature |
| **Certificat d'authenticité** (nouveau) | Client·e | Photo, caractéristiques, PDF joint, lien vitrine | Signature |

« Invitation pro » = encadré : « {Atelier} gère ses dépôts avec OrfèSync. Vous êtes créatrice ou créateur ? Essayez-le 30 jours, + 1 mois offert avec ce lien. Vous êtes boutique ? Demandez à vos créateurs leur portail : toutes leurs ventes déclarées d'un geste. » → lien parrainé.

## 5. Parrainage et ambassadrice

- Chaque compte a un **code** court (ex. `lices-7k2`) ; lien `orfesync.fr/?ref=CODE` (le site garde le code 60 jours, l'inscription le transmet).
- Tous les liens OrfèSync des e-mails, PDF (QR), portail et vitrine portent le code de l'atelier + `utm_source` (bon de dépôt, portail, vitrine, certificat…).
- **Récompense** (paramètres à valider) : l'atelier parrainé a **1 mois d'essai en plus** (60 j au lieu de 30) ; le parrain gagne **1 mois offert** quand le filleul s'abonne (crédit Stripe de 9 €, ou essai prolongé de 30 j s'il est encore en essai). Plafond : 12 mois offerts par an.
- Réglages → **Parrainage** : lien à copier / partager, QR à imprimer (stand de salon), compteur (inscrits, abonnés, mois gagnés).
- **Ambassadrice** : dans l'admin, un compte peut être marqué « ambassadrice » (code personnalisé, ex. `juliette`) ; l'admin voit pour chaque code les inscriptions et abonnements. Même mécanique, sans démarche commerciale de sa part : ses dépôts, son portail, sa vitrine et ses certificats font le travail.

## 6. Surfaces publiques

- **Portail boutique** (`/depot/[jeton]`) : pied « Portail fourni par OrfèSync » + encadré boutique (« Vous travaillez avec plusieurs créateurs ? ») → page site **/boutiques**.
- **Page site `/boutiques`** (nouvelle) : ce que le portail apporte à une boutique (ventes déclarées d'un geste, plus de tableaux, relevés propres), « demandez-le à vos créateurs ».
- **Vitrine** (`/a/{slug}`) : pied « Vitrine créée avec OrfèSync » (lien parrainé).
- **Certificat** : le QR mène à la vitrine, qui porte la mention.

## 7. Idées pour plus tard (non codées)

1. **Espace boutique multi-créateurs** : une boutique qui reçoit des dépôts de plusieurs ateliers OrfèSync voit tous ses portails sur une seule page (connexion par lien magique). Effet de réseau fort : la boutique demande aux autres créateurs de passer à OrfèSync.
2. **Sous-traitance** (sertisseur, graveur, polisseur) : bon de travail envoyé par e-mail avec lien de suivi ; le sous-traitant marque « terminé ».
3. **Salons** : liste des exposants, caisse partagée sur un stand commun, invitation des co-exposants.
4. **Suivi de commande public** : page « où en est mon bijou ? » (photos d'étapes) partageable par la cliente.
5. **Annuaire** des créateurs (vitrines publiées) et des boutiques dépositaires, par ville.
6. Bordereau d'envoi au bureau de garantie et récapitulatif URSSAF en PDF.

## 8. Décision Léo (2026-12-10) : OrfèSync plus visible vers les pros

- Libellé « Propulsé par OrfèSync » (logo OrfèSync, couleurs OrfèSync quelle que soit la couleur de l'atelier), au lieu d'une ligne grise.
- Documents envoyés à un **pro** (bon de dépôt, avenant, relevé ; facture, devis, avoir dont le client est une entreprise ou qui règle un dépôt) : **bandeau** en bas de chaque page : logo OrfèSync, phrase « {Atelier} gère ses pièces, ses dépôts et ses factures avec OrfèSync », QR parrainé « Créatrice, créateur ? 1 mois offert ».
- E-mails aux pros : même bandeau sous la carte de l'atelier, bouton « Découvrir OrfèSync ». Documents pour une cliente : simple « Propulsé par OrfèSync » en pied.
- Le logo de l'atelier reste en tête du document ; la case « Mentionner OrfèSync » reste proposée.
