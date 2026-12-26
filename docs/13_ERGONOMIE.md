# 13 — Ergonomie : passe section par section

> Statut : **demandé par Léo le 2026-12-12** (« même travail d'ergonomie que sur OrthoSync, section par section, filtres, interface plus optimisée »), livré dans la foulée. À valider en test avec Juliette.
> Règles à suivre pour tout nouvel écran. Reprend `orthosync.fr/docs/30_COHERENCE.md`, `25_LISTE_PATIENTS.md`, `24_FICHE_PATIENT.md`, `26_PARAMETRES.md`, adaptés à l'atelier.

## 0. Principes

1. **Ce qui demande une action se voit sans ouvrir la fiche** : pastilles, montants dus, retards, « à faire » calculés sur la ligne de la liste.
2. **Une liste = recherche + filtres en pastilles avec compteurs + tri**, le tout gardé dans l'URL.
3. **Rien de bloquant du navigateur** : jamais `window.confirm` / `alert` / `prompt`.
4. **Calme** : couleur réservée au sens (retard, impayé, manquant), angles droits, pas de tableau de bord « sapin ».
5. **Le pouce sur téléphone/iPad** (cibles ≥ 44 px, filtres qui défilent), **le clavier sur ordinateur** (⌘K, « / » pour chercher, Échap pour vider).

## 1. Confirmer ou annuler après coup

Composants : `src/components/ui/confirm.tsx` (`confirmDialog`, `<ConfirmHost />` monté dans `app/layout.tsx`), `src/lib/undo.ts` (`removeWithUndo`).

| Situation | Geste | Exemple |
|---|---|---|
| Suppression **récupérable** (tombstone `deletedAt`) | **pas de question** : on supprime, un toast propose « Annuler » 8 s (`removeWithUndo`) | dépense, brouillon de facture, commande, client |
| Action qui **remplace** des données, a un effet **hors de l'app** ou écrit un **contre-mouvement** | `confirmDialog({ title, description, confirmLabel, danger })` | annuler une vente de dépôt, retirer un lien de portail, se déconnecter, fusionner une sauvegarde |
| **Irréversible** sur l'appareil | `confirmDialog({ …, danger: true, typed: 'EFFACER' })` | effacer cet appareil |

- Titre = la question (« Supprimer ce client ? »), description = la conséquence, bouton = le verbe (« Supprimer », « Valider le retour »), jamais « OK ».
- `danger` seulement quand des données sont perdues ou remplacées.
- Journal des mouvements et livre de police : **jamais de suppression**, seulement contre-mouvement / contre-écriture (règle de `CLAUDE.md`).
- Une saisie (ex. pourcentage d'acompte) se fait dans une petite fenêtre `Dialog`, jamais `prompt`.

## 1 bis. Supprimer modèles, déclinaisons, pièces, matières, salons

Demandé par Léo le 2026-12-13. Règles dans `src/lib/domain/deletion.ts` (et `fairDeleteBlock` pour les salons), interface dans `src/features/catalog/delete-actions.ts`. **On ne supprime que ce qui n'a pas d'histoire** ; le journal et le livre de police ne s'effacent jamais.

| Fiche | Supprimable quand | Ce qui est écrit | Sinon |
|---|---|---|---|
| **Pièce** | entrée seulement par un inventaire (stock de départ, import), rien depuis : ni vente, dépôt, salon, déplacement, facture ou devis (même brouillon), certificat, réservation, envoi au bureau de garantie | contre-mouvement de l'entrée (+ contre-écriture au livre si elle y figure), puis tombstone | « issue du lot L-… : annulez le lot » (la matière revient avec), ou « a un historique » |
| **Déclinaison** | toutes ses pièces sont supprimables, aucun brouillon de lot ne la fabrique | ses pièces comme ci-dessus, puis tombstone | archiver |
| **Modèle** | toutes ses déclinaisons et pièces le sont | modèle + déclinaisons + pièces | archiver (proposé dans la même fenêtre) |
| **Matière** | aucun mouvement, dans aucune nomenclature ni lot | tombstone, toast « Annuler » | archiver |
| **Salon** | pas clos, aucune pièce sur place, aucune vente, aucun relevé | tombstone, emplacement désactivé (gardé pour l'historique), toast « Annuler » | message |

- Une seule fiche sans pièce en stock : pas de question, toast « Annuler » 8 s. Pièces en stock ou plusieurs fiches : confirmation (`danger`), sans annulation (contre-mouvement écrit).
- Plusieurs modèles cochés : ceux qui ont un historique sont listés (« TRL-26A-0001 : vendue en caisse ») et restent ; si rien n'est supprimable, la fenêtre propose « Archiver ».
- Modèle vendu en ligne : la fenêtre rappelle de le retirer aussi de la boutique.
- Une référence de pièce supprimée n'est **jamais réattribuée** (`LocalStore.allWithDeleted`).
- Où : liste Modèles (cases cochées → Supprimer), fiche modèle (« … » → Supprimer le modèle ; corbeille par déclinaison), fiche pièce (« … »), liste Pièces (sélection → Supprimer), fiche matière (« … »), fiche salon (« … »).
- Restent sans suppression, volontairement : achats, fontes et lots validés, tickets, dépôts remis (annulation par contre-mouvement), factures émises (avoir), livre de police, certificats.

## 2. Listes : recherche, filtres, tri

Composants : `src/components/ui/search-input.tsx` (`SearchInput`, `matches`), `src/components/ui/filter-chips.tsx` (`FilterChips`), `src/components/ui/list-tools.tsx` (`SortSelect`, `ListFooter`, `BackToList`), `src/lib/url-state.ts` (`useUrlParam`, `useSetUrlParams` pour changer plusieurs paramètres d'un coup, `useRememberList` / `useListHref` pour le retour à la liste avec ses filtres).

- **Recherche** : `SearchInput` (loupe, croix, Échap vide, « / » donne le focus) ; insensible aux accents et à la casse, mots dans n'importe quel ordre (`matches`).
- **Filtres** : `FilterChips` quand on choisit **une** vue d'une liste (statut, étape) : pastilles, compteur à droite, défilement horizontal sur téléphone, `aria-pressed`. `tone: 'danger'` (en retard, impayé), `'warning'` (à surveiller), `'primary'` (à traiter en premier).
- Les filtres secondaires à nombreuses valeurs (emplacement, modèle, boutique, mois) restent des sélecteurs.
- **Tri** quand la liste dépasse une page : sélecteur « Trier par », valeur dans l'URL (`?tri=`).
- **Filtre, tri et onglet dans l'URL** (`useUrlParam`) : retour arrière et liens depuis Ma journée retrouvent la même vue. La recherche reste locale.
- **Barre de recherche et de filtres collée en haut** (`sticky` avec un décalage négatif égal à la marge haute de `<main>` : `-top-5 sm:-top-6 lg:-top-8`, fond opaque) sur les longues listes : on filtre sans remonter. Première liste : Modèles.
- **Tableau** sur iPad et ordinateur dès qu'on compare des chiffres d'une ligne à l'autre (stock, prix, ventes) ; lignes compactes sur téléphone.
- **Pied de liste / en-tête** : nombre de résultats et total utile (valeur, poids, montant dû) **de la vue filtrée**.
- Un filtre actif qui vide la liste propose « Effacer les filtres ».

## 3. États vides

Une section ouverte **pour la première fois** dit en une phrase à quoi elle sert et propose **la première action** ; une liste vide **à cause d'un filtre ou d'une recherche** le dit simplement (« Aucun résultat », « Rien dans ce filtre ») avec « Effacer les filtres ». Toujours via `EmptyState`.

## 4. Rapidité

- Une liste ne reparcourt jamais toutes les factures / mouvements / pièces **par ligne** : regrouper une fois (`Map` par client, par pièce, par dépôt) dans un `useMemo` qui ne dépend ni de la recherche ni des filtres.
- Repère : 3 000 pièces, 10 000 mouvements, 2 000 factures doivent rester fluides à la frappe.

## 5. Fiches

- En tête : **ce qui est à faire** pour cet élément (impayé, à relancer, étiquette à imprimer, retour de dépôt dû…) avec le bouton qui le règle.
- Actions principales visibles, actions rares ou destructrices dans un menu « … ».
- Retour à la liste qui garde ses filtres : la liste appelle `useRememberList('/achats')` (mémoire de l'onglet du navigateur, rien ne sort de l'appareil), la fiche affiche `<BackToList path="/achats" label="Achats" />`.

## 7. Fournisseurs (2026-12-13)

Demandé par Léo le 2026-12-13 : il n'y avait aucun écran pour les contreparties des achats (créées au passage d'un achat ou par l'import).

- **Où** : menu Atelier › Fournisseurs (`/fournisseurs`, fiche `/fournisseurs/fiche?id=`), ⌘K, lien depuis le nom sur la fiche d'un achat. L'import « Fournisseurs » y mène.
- **Liste** : pastilles Fournisseurs / Vendeurs particuliers (`?type=`), recherche (nom, e-mail, téléphone, ville, n° de pièce d'identité), tri (nom, dernier achat, total), barre collée en haut ; tableau : contact, ville, achats, dépenses à son nom (fournisseurs), total, dernier achat ; pied : nombre et total acheté.
- **Fiche** : chiffres (achats → liste Achats filtrée, total acheté hors achats annulés, dépenses à son nom, dernier achat), coordonnées, 20 derniers achats, dépenses saisies dans Ma compta au même nom (hors dépenses nées d'un achat, déjà comptées) ; « Nouvel achat » / « Nouveau rachat » arrive avec la contrepartie choisie (`/achats/nouveau?type=…&contrepartie=`).
- **Modifier** : nom, prénom (particulier), e-mail, téléphone, adresse, pièce d'identité (particulier). Le livre de police n'est pas touché : chaque écriture garde une copie figée de la contrepartie au jour de l'achat.
- **Supprimer** (« … ») : seulement une fiche sans achat ni mouvement, avec « Annuler » ; sinon message (« 3 achats y sont rattachés : la fiche reste »).
- Pas de fusion de doublons : les mouvements du journal, immuables, gardent leur contrepartie. À reconsidérer si le besoin se présente.

## 6. Ce qui a changé, section par section

Passe du 2026-12-12. Rien encore essayé en navigateur réel (iPad, téléphone, caméra) ni avec Juliette.

### Partout
- 22 fenêtres du navigateur (`confirm` / `prompt`) → `confirmDialog`, `removeWithUndo` ou petite fenêtre (acompte). Il n'en reste aucune.
- Listes : `FilterChips` avec compteurs, `SearchInput`, tri, filtres dans l'URL, totaux de la vue en pied de liste, « Effacer les filtres », états vides distincts (premier usage / filtre).
- Fiches : bloc « À faire » en tête, actions rares dans « … », retour à la liste avec ses filtres.

### Stock & catalogue
| Écran | Après |
|---|---|
| **Pièces** | statuts en pastilles avec compteurs (En stock, À l'atelier, Réservées, En dépôt, Étiquettes à imprimer, Vendues, Toutes ; Salon, Cliente, Garantie, Manquantes, Sorties si non vides) ; filtres emplacement, modèle, métal ; tri (récentes, plus anciennes en place, référence, prix, poids) ; recherche sur modèle, collection, emplacement, cliente ; ligne : « étiquette à imprimer », « prix à fixer », « poids à peser », « en dépôt depuis N j », « pour [cliente] » ; poids total de la vue |
| **Fiche pièce** | emplacement + « depuis le … » + document d'origine ; bloc « À faire » (Retrouvée, Imprimer l'étiquette, Fixer le prix, Saisir le poids, réservation) ; « Vendre » reprend la cliente de la réservation ; lever la réservation → Annuler |
| **Étiquettes** | pastilles « À imprimer » / « Toutes en stock » (rien coché d'office) ; recherche ; « Imprimer (n) » |
| **Modèles** | pastilles Actifs, Avec stock, Sans stock, Prix à revoir… ; tri (nom, stock, plus vendus, prix, récents) ; **tableau** (2026-12-13) sur iPad et ordinateur : vignette, modèle + pastilles à traiter, catégorie · collection, déclinaisons, prix public, en stock (dont hors atelier), vendues ; en-têtes Modèle, Prix, En stock, Vendues cliquables pour trier ; cases à cocher (et « tout cocher » sur la vue filtrée) → barre « N modèles sélectionnés » : Étiquettes à imprimer (pièces en stock jamais étiquetées ou prix changé), Toutes les pièces en stock, Désélectionner ; vue « Étiquettes à imprimer » : bandeau « Tout imprimer (N) » ; téléphone : lignes compactes ; **barre de recherche et de filtres collée en haut** au défilement ; pied : nombre, pièces en stock, valeur au prix public |
| **Fiche modèle** | chiffres cliquables vers les pièces filtrées ; « À faire » (déclinaison, prix sous le calcul, étiquettes, nomenclature vide) ; archiver / appliquer un prix → Annuler |
| **Scanner** | bandeau qui s'efface seul (prix affiché, « déjà dans la liste », « inattendue ici ») ; changer de mode avec une caisse ou un dépôt en cours demande confirmation |

### Matière & atelier
| Écran | Après |
|---|---|
| **Matières** | onglet type dans l'URL avec « N à traiter » ; pastilles À racheter, Stock négatif, Sans mouvement depuis 6 mois, Archivées ; filtre métal ; tri ; colonne « Dernier mouvement » ; pied : poids, poids fin, valeur ; cartes sur téléphone |
| **Fiche matière** | « À faire » (inventaire, acheter, réactiver) ; bouton Acheter (`/achats/nouveau?matiere=`) ; journal filtrable par sens et période, solde de la vue |
| **Achats** | pastilles par type ; Sans photo, Annulés ; période, contrepartie, tri ; pied : payé, poids fin par métal |
| **Fiche achat** | bandeau photo manquante (ajout seulement) ; contrepartie → tous ses achats ; Annuler l'achat dans « … » |
| **Fontes / Fabrication** | pastilles Brouillons, Validés, Perte élevée / Annulés ; métal ou modèle, période ; barre d'étapes des brouillons ; pied : perte au feu cumulée / pièces, métal, temps ; brouillon supprimable avec Annuler |

### Ventes
| Écran | Après |
|---|---|
| **Clients** | pastilles Solde dû, Commande en cours, Devis en attente, Sans achat depuis 1 an ; tri (nom, dernier achat, total, reste dû) ; ligne : dernier achat, total, reste dû, commande prête |
| **Fiche client** | « À faire » (impayés + Relancer / Encaisser, commandes prêtes ou en retard, devis, brouillons) ; documents filtrables ; suppression dans « … » avec Annuler |
| **Commandes** | pastilles À l'atelier (défaut), En cours, Prêtes, En retard, Livrées, Annulées ; type, tri par date promise ; barre d'étapes, « dans 3 j / 2 j de retard », reste à encaisser |
| **Fiche commande** | bandeau prochaine étape (« Fait : … », Marquer prête / livrée), retard, reste à encaisser, matière cliente à l'atelier |
| **Factures** | pastilles À encaisser, En retard, Brouillons… ; mois, tri ; pied : facturé, encaissé, reste dû ; calcul en un seul passage (`invoiceSummaries`) |
| **Fiche facture** | actions en tête (Reste dû + paiement, relance, avoir à rembourser, devis → facture / acompte) ; acompte : fenêtre 30 / 40 / 50 % ou libre |

### Dépôts, salons, boutique, vitrine
| Écran | Après |
|---|---|
| **Confiés** | pastilles En cours, À traiter, Échéance proche, À facturer, Brouillons, Clos ; boutique, tri ; recherche aussi par pièce ; ligne : à faire calculé (`consignmentTodo`) |
| **Fiche dépôt / retour** | bandeau « à faire » en tête ; pièces en pastilles par état ; « Tout est revenu » ; bilan et Valider collés en bas sur téléphone |
| **Salons / caisse** | pastilles À venir, En cours, À clore, Passés ; bandeau de fiche ; « Clore le salon » même lot vide ; caisse : total et Encaisser collés en bas (56 px), rendu monnaie, grille avec recherche |
| **Boutique en ligne** | pastilles avec À ajouter / À mettre à jour ; tri ; tout mettre en ligne / retirer → Annuler ; import de commandes à refaire après 7 j |
| **Vitrine** | état en tête (non publiée / à jour / modifications non publiées + Republier), Copier le lien |

### Pilotage
| Écran | Après |
|---|---|
| **Ma journée** | pastilles par thème (Atelier, Ventes, Dépôts, Compta) ; 6 lignes puis « Voir les N autres » ; regroupement en une ligne vers la liste filtrée au-delà de 2 éléments ; nouveaux : pièces manquantes, étiquettes, lots et fontes à valider, dépôts à facturer, salons à clore |
| **Ma compta** | onglets avec compteurs ; recettes et dépenses : pastilles, mois, mode / catégorie, tri, recherche, totaux ; `?nouveau=1` ouvre une dépense ; relevé : pastilles dans l'URL |
| **Registres** | livre de police : pastilles Entrées / Sorties, raccourcis de période, filtres dans l'URL (les exports reprennent la vue) ; garantie et certificats : filtres, recherche, totaux |
| **Réglages** | menu vertical en 4 groupes (≥ 768 px), liste puis section sur téléphone ; « Rechercher un réglage » ; anciens `?onglet=` valides ; Effacer l'appareil / Tout supprimer → taper EFFACER |
| **⌘K / menu** | groupe Actions (vendre, facture, lot, dépôt, achat, dépense, scanner…), vues filtrées (factures en retard, commandes prêtes…), sections des réglages ; modules masqués exclus |

### Points ouverts (à décider par Léo)
- Annulation d'un ticket de caisse (`cancelPosSale`) : ligne négative au livre des recettes à la date de l'annulation, ticket conservé barré « Annulé » — à faire valider par l'experte-comptable.
- Seuil « matière dormante » (6 mois), « échéance de dépôt proche » (14 j) et « boutique en ligne à réimporter » (7 j) fixés dans le code : à valider avec Juliette.

### Réglés (2026-12-12)
- Brouillon de dépôt annulé : toast « Annuler » (8 s) après l'annulation, et bouton « Rétablir le brouillon » sur la fiche d'un dépôt annulé jamais remis à la boutique (pas de signature, aucun mouvement rattaché ; un brouillon n'en écrit aucun). Le brouillon revient tel quel (pièces, dates, conditions, numéro). `canRestoreDraft` / `restoreDraft` dans `@orfesync/consignment`.
- Dépense supprimée alors qu'elle était rapprochée : l'opération du relevé se lit « à traiter » (calcul à la lecture, `resolveBankLink` dans `@orfesync/finance`, rien n'est écrit) ; l'« Annuler » de la suppression retrouve le rapprochement, sans conflit possible entre appareils. Vaut aussi pour un achat ou une facture supprimés. Une cible pas encore reçue par la synchro n'est pas traitée comme supprimée.
- Vitrine : « modèles modifiés depuis la publication » compare une empreinte du contenu publié de chaque modèle (nom, catégorie, collection, description, photo, prix public « à partir de » si affiché, matières, archivage), enregistrée à la publication (`showcase.modelPrints`). Une vitrine publiée avant ce changement garde l'ancien repère (date de mise à jour) jusqu'à la prochaine publication.

## 8. iPhone : app installée sur l'écran d'accueil (2026-12-14)

Demandé par Léo le 2026-12-14 : Juliette ajoute OrfèSync à l'écran d'accueil depuis Safari et s'en sert surtout au téléphone, photos des bijoux comprises. **Pas encore testé sur un vrai iPhone.**

- **Icône** : `public/icons/app-icon.svg` (dégradé grenat, anneau blanc, pierre or), rendue en PNG opaques : 180 px (`app/apple-icon.png`, lue par iOS), 192 et 512 px (manifeste, aussi « maskable »). Nom sous l'icône : « OrfèSync ».
- **Mode app** : `apple-mobile-web-app-capable`, barre d'état claire. Pas de détection automatique des numéros (références, prix). Pas de rebond de toute la page : seul le contenu défile. Les zones sûres (encoche, barre d'accueil) sont respectées par le rail, le tiroir, le contenu, les barres collées en bas et les toasts.
- **Menu** : rail à gauche et poignée à tirer (docs/4_UI_UX.md §3).
- **Tableaux** : chaque tableau a une version téléphone en lignes compactes (`md:hidden` / `hidden md:table`). C'est le cas du livre de police, des envois au bureau de garantie, des certificats, du journal des mouvements, du livre des recettes et du registre des achats, des lignes de facture et des prix d'un lot de fabrication. Le reçu d'achat, document imprimé, défile dans son cadre. Largeur de contenu visée : 320 à 340 px, rail compris. Les en-têtes de carte passent à la ligne et les KPI sont resserrés.
- **Photos** (`PhotoPicker`, revu le 2026-12-15) : fiche sans photo = grande zone « Photographier le bijou » (appareil photo direct sur écran tactile, sélection de fichiers sinon). Ensuite, grille de 3 colonnes (4–5 sur iPad et ordinateur) : la principale occupe 2 × 2 avec son badge « Principale », les autres sont numérotées ; une tuile qui pulse par photo en cours d'optimisation (« Optimisation des photos… 2 / 4 »). Sous la grille : « Encore une » (appareil), « Photothèque » (plusieurs à la fois), partage de toutes les photos. Un toucher sur une photo l'ouvre en grand : glisser pour passer à la suivante, « Ranger avant / après », « Principale », partager, retirer. Modèles et pièces : 10 photos au plus. Ailleurs (achats, pièces d'identité) : petites tuiles, inchangées.
- **Fiche modèle au téléphone** (2026-12-15) : les photos viennent en premier, juste sous le titre (sur iPad et ordinateur, elles restent dans « Le modèle ») ; en-tête réduit à « Nouveau lot » et « … » (Archiver passe dans le menu, le stock est dans la case « En stock » juste dessous). Une case « + » suit la dernière photo ; au téléphone, la photothèque tient dans une icône à côté de « Encore une ».

## 9. Menu rangé par fréquence des gestes (2026-12-19)

Demandé par Léo le 2026-12-19 (« sidebar trop chargée, Juliette va se perdre ; un groupe Mon site ; réfléchis à tout ça »). Pensé pour un atelier **ouvert au public**, qui fait du **réemploi** (rachat d'or, fontes), des dépôts, des salons, et vend sur son site.

| Groupe | Entrées | Pourquoi |
|---|---|---|
| — | Ma journée | ce qui attend, tous canaux confondus |
| **Ventes** | Caisse · Sur mesure · Clients · Confiés · Salons (+ Boutique en ligne et Ma vitrine **sans** l'offre Site) | la caisse est le geste du quotidien d'un atelier ouvert ; « Sur mesure » = commandes à fabriquer (création, transformation, réparation), jamais le stock |
| **Mon site** (offre Site) | Vue d'ensemble · Commandes (badge : à expédier + à régler) · Pages & photos (+ Ancienne boutique tant que la synchro Squarespace… est active) | le site a son groupe, court ; réglages et produits depuis la vue d'ensemble |
| **Atelier** | Modèles · Pièces & stock · Fabrication · Matières · Achats & récupérations | du plus fréquent au plus rare |
| **Gestion** | Factures · Ma compta · Registres | l'administratif, en bas |

- **Un bijou n'a qu'une place : Modèles.** Le « produit » du site est un réglage du modèle : interrupteur **En ligne** et carte « Sur mon site » sur la fiche (photo, prix public, description, pièces disponibles ; « Publier sur le site » si modifié), filtre « En ligne / Hors ligne », pastille « En ligne », actions groupées « Mettre en ligne / Retirer » avec « Annuler », bandeau « modifications à publier » en tête de liste. `/site/produits` reste la page de publication, ouverte depuis la vue d'ensemble.
- **Écrans rares sous leur parent** : Catégories & collections dans Modèles (bouton d'en-tête, 2026-12-26), Fontes dans Matières (bouton, action rapide « Fondre »), Fournisseurs dans Achats, Produits et Réglages du site dans la vue d'ensemble. Ils restent dans ⌘K et allument l'entrée de leur parent.
- **Un seul stock pour tous les canaux** : caisse, site, dépôts, factures. Une pièce vendue à l'atelier disparaît du site à la publication suivante (republication automatique après chaque commande du site) ; vendue entre-temps sur le site, la commande arrive dans « À régler ».
- Avec l'offre Site, la vitrine disparaît (menu, fiche modèle, Ma journée) : le site la remplace.
- La Caisse reste au menu même si le module Salons est masqué.
- **Photos et images** (même date) : sur ordinateur, on glisse des fichiers depuis le Finder sur les photos d'un modèle, sur un champ d'image du site ou dans la fenêtre « Choisir des photos » (cadre « Déposez les photos ici ») ; on glisse une photo sur une autre pour la ranger (au téléphone : flèches de l'agrandissement). Retirer une photo ou une image affiche « Photo retirée · Annuler » (7 s), remise à sa place. Photos du site : badge « Principale » sur la première.
- **Pages & photos** : sommaire collé en haut (Marque, Accueil, Engagements, Citation, À propos, Contact, Réseaux, Référencement). Accueil : « Titre manuscrit (image) ». Citation : « Citation manuscrite (image) » et « Photo de fond » ; vider le texte ne jette plus l'auteur ni les images (une citation sans texte n'apparaît pas sur le site, et l'écran le dit).
- **Produits en ligne** (`/site/produits`) : retour « Mon site », modèles à corriger (sans prix, sans photo) cliquables vers leur fiche, « sans prix public » au lieu de 0,00 €, même bouton de publication que la fiche et la liste des modèles.

## 10. Passe iPhone sur toute l'app (2026-12-22)

Demandé par Léo le 2026-12-22 : Juliette se sert surtout de son iPhone ; ajouter un bijou et ses photos doit se faire en quelques touchers. Passe faite en iPhone 15 émulé (WebKit et Chromium) sur les 29 écrans et 10 fiches, atelier d'exemple. **Toujours à confirmer sur un vrai iPhone.**

- **Nouveau modèle, photos d'abord** : menu « + » → « Modèle (photos d'abord) » (première entrée, ouvre `/modeles?nouveau=1`), ou « Nouveau modèle » dans Modèles. Une seule fenêtre : la grande zone « Photographier le bijou » (appareil photo au téléphone ; puis « Encore une » et l'icône Photothèque pour en choisir plusieurs d'un coup), le nom (pas de clavier ouvert d'office au doigt, pour laisser la zone photo visible), la catégorie en pastilles (un toucher), le **prix public** facultatif. Collection et préfixe des références sont sous « Plus d'options ». « Créer le modèle » ouvre la fiche, photos déjà rangées. Prix saisi = déclinaison « Unique » en prix fixé à la main (prix pro à 0, à compléter) ; vide = prix calculé, comme avant.
  Parcours : « + » → Modèle → photo(s) → nom → catégorie → Créer : 5 touchers et un mot.
- **Fiche pièce** : sans photo propre et quand le modèle en a une, deux boutons « Photographier » / « Photothèque » au lieu de la grande zone (la photo du modèle est déjà affichée au-dessus).
- **Menu du téléphone (poignée du rail)** : un toucher l'ouvrait puis le refermait aussitôt (le tiroir s'ouvrait au lever du doigt, le « click » qui suit tombait sur le voile). Il s'ouvre maintenant au « click ». Le glisser (poignée vers la droite, tiroir vers la gauche) était annulé par le navigateur : la règle globale `touch-action: manipulation` des boutons et liens écrasait `touch-none` / `touch-pan-y` ; elle est passée en `@layer base`, et tout le contenu du tiroir est en `pan-y`.
- **Débordements à droite** (Clients, Sur mesure, Factures, fiches commande, salon, fournisseur) : la ligne de pastilles de filtre imposait sa largeur à sa carte. Au téléphone, elle est en `contain: inline-size` et défile dans la place donnée. Étiquettes : grille du format bornée.
- **Textes écrasés en colonne d'un mot** (bandeau démo, « Découvrir avec un atelier d'exemple », lignes de Confiés et Salons, encarts de matière, commande, vitrine, import, sauvegardes) : dans une rangée qui passe à la ligne, le texte garde au moins 14rem et les boutons passent dessous.
- **Liste des modèles au téléphone** : prix et stock en bout de ligne du nom et de la catégorie ; les pastilles (prix à revoir, étiquettes, vitrine) gardent toute la largeur au lieu de s'empiler.
- **Rail du téléphone resserré** (Léo, même jour : « garder la sidebar, réduire les marges ») : 48 px au lieu de 56, logo de la poignée en 24 px ; marge du contenu 12 px au lieu de 16 au téléphone (barres collées et actions rapides alignées). Environ 16 px de largeur utile en plus.
- **Filtres au téléphone** (Modèles, Pièces) : la recherche et un bouton « Filtres » sur une ligne ; les sélecteurs (catégorie, collection, emplacement, modèle, métal, tri) s'ouvrent au toucher. Le bouton porte le nombre de filtres actifs, et les sélecteurs restent ouverts tant qu'un filtre est posé. iPad et ordinateur : inchangés (`usePhoneFilters` / `FiltersButton`, `list-tools.tsx`).
- **Déclinaisons de la fiche modèle au téléphone** : une ligne par déclinaison (libellé, stock, métal et poids, prix actuel, calculé et revient, alerte de prix), qu'on touche pour la modifier ; « Appliquer le prix calculé » et « … » (modifier, dupliquer, archiver, supprimer) à droite. Le tableau reste à partir de l'iPad.
- **Photos** : une photo par passage dans l'appareil photo (limite d'iOS), choix gardé : l'appareil photo natif de l'iPhone donne la meilleure qualité pour les bijoux. Plusieurs d'un coup : par la photothèque.

### Passe 2 : les gestes du téléphone (2026-12-22)
- **Ma journée** : actions rapides dans l'ordre du téléphone : Vendre, Photographier un bijou, Achat de matière, Ticket de dépense, puis Racheter de l'or, lot, sur mesure, dépôt, devis, scanner.
- **Achat fournisseur** : fournisseur connu = une ligne de résumé (« Modifier » rouvre les champs) ; nouveau fournisseur = raison sociale seule, adresse, e-mail et téléphone repliés (facultatifs). **Photo de la facture ou du ticket** (jusqu'à 4) dans le formulaire, et ajoutable ensuite depuis la fiche de l'achat.
- **Achat à un particulier** : la photo de la pièce d'identité vient en premier (on recopie ensuite nom, adresse, numéro en l'ayant sous les yeux). Vendeur connu à fiche complète = résumé ; fiche incomplète (photo, numéro, adresse) = formulaire ouvert, le livre de police l'exige.
- **Paiement en un toucher** (achats, dépenses) : pastilles Virement, Chèque, Espèces, Carte, Autre au lieu d'une liste déroulante.
- **Dépense** : justificatif en tête, montant et date côte à côte ; les fournisseurs déjà saisis sont proposés à la frappe et reprennent catégorie et paiement de leur dernière dépense.
- **Grilles** : une grille sans colonnes déclarées s'élargissait au contenu le plus large (fiche salon : cartes Stand partagé et Frais hors de l'écran). Règle de base `.grid { grid-template-columns: minmax(0, 1fr) }` : colonne unique bornée par défaut, les `grid-cols-*` l'emportent.
