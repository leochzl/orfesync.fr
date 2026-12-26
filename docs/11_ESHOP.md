# 11 — Boutique en ligne (Squarespace, Shopify, WooCommerce, Etsy)

> Statut : niveaux 1 et 2 codés (2026-12-11), **à valider par Léo et à tester avec l'atelier pilote**. Niveau 3 (synchro par API) : spec seulement, **écarté pour l'atelier pilote** (pas de formule Commerce Advanced) ; le pilotage passe par les fichiers.

## 1. Constat

Les créatrices vendent aussi en ligne, le plus souvent sur un site **Squarespace** (formule Commerce) ou une boutique **Shopify**. L'atelier pilote vend sur Squarespace (modèle 7.1, euros). Ce qu'on y observe, et qui vaut pour la plupart des petits ateliers :

- quelques dizaines de produits, **presque tous des pièces uniques** (stock 0 à 3) ;
- une option « Taille » (tour de doigt, longueur), parfois mal nommée (« Couleur » pour une longueur) ;
- SKU générés automatiquement par la plateforme (`SQ…`), jamais réutilisés ailleurs ;
- **pas de catégories** : la collection et la saison sont dans le titre (« Bague X "Collection Y" Hiver 2026 ») ;
- le métal, le titre et le poids n'apparaissent pas (ou seulement dans la description libre).

Le stock est donc tenu deux fois : dans la boutique et dans la tête (ou le carnet) de la créatrice. OrfèSync devient la référence : la pièce existe une fois, elle est à l'atelier, en dépôt, au salon ou vendue — y compris en ligne.

## 2. Niveaux d'intégration

| Niveau | Quoi | Prérequis côté boutique | État |
|---|---|---|---|
| 1. Fichiers | Export produits → OrfèSync ; export commandes → OrfèSync ; fichier produits OrfèSync → boutique | aucun | codé |
| 2. Catalogue public | OrfèSync lit la page boutique par son adresse | aucun (boutique publique) | codé |
| 3. Synchro API | stock poussé à chaque mouvement, commandes reçues en direct | Squarespace : Commerce Advanced + clé API (webhooks : extension OAuth) ; Shopify : application personnalisée (jeton Admin API) | spec §6 |

## 2 bis. Expérience : un module, une page

- **Module facultatif** « Boutique en ligne » (Réglages → Mes modules, ou carte Import & export) : désactivé par défaut, l'app reste courte pour qui ne vend pas en ligne. Activé : entrée dans le menu Ventes.
- **Première fois** (2 écrans) : choisir la plateforme (Squarespace, Shopify, WooCommerce, Etsy) → récupérer le catalogue (adresse de la boutique — Squarespace, Shopify, Etsy —, export produits, ou « mon catalogue est déjà dans OrfèSync »).
- **Page Boutique en ligne** ensuite, tout au même endroit :
  1. *Ventes en ligne → OrfèSync* : bouton « Importer les commandes », date du dernier import, « Où cliquer ? » propre à la plateforme ;
  2. *OrfèSync → boutique* : nombre de modèles en ligne et **à envoyer**, bouton du fichier au format de la plateforme, « Où cliquer ? » ;
  - onglet **Produits** : interrupteur « En ligne » par modèle (seuls ceux-là partent dans le fichier), filtres En ligne / À ajouter / À mettre à jour / Hors ligne, « tout mettre en ligne / tout retirer » sur la sélection affichée ;
  - onglet **Ventes en ligne** : commandes importées, total du mois (compté dans les recettes).
- **États d'un modèle** : *Hors ligne* ; *À ajouter* (en ligne, jamais sur la boutique) ; *À mettre à jour* (prix ou pièces disponibles différents du dernier fichier envoyé, ou de ce qui a été lu sur la boutique) ; *À jour*. Le dernier envoi est mémorisé par déclinaison (`workshop.eshop.sent`).
- Rythme proposé : chaque semaine et après chaque salon, 1 puis 2.
- Compta : le ticket d'une vente en ligne porte « en ligne n° {commande} » dans le livre des recettes (rapprochement avec les virements de la plateforme).

## 3. Catalogue → OrfèSync (niveaux 1 et 2)

Entrée : assistant d'import, liste « Catalogue » (docs/10_IMPORT_EXPORT.md), onglet **Ma boutique en ligne** (adresse) ou fichier exporté (Squarespace : Commerce → Produits → Exporter ; Shopify : Produits → Exporter).

- **Reconnaissance** du format d'après les en-têtes (`Product ID [Non Editable]` → Squarespace, `URL handle` / `Handle` → Shopify).
- **Lignes de variantes** : sans nom de produit, elles reprennent le modèle de la ligne au-dessus (vaut aussi pour un tableau « à la main »).
- Colonnes **jamais devinées** : type de produit, poids/dimensions d'expédition (kg, pas le poids de métal), visibilité, promotions, images secondaires, SEO.
- **Photos du modèle** (décidé par Léo le 2026-12-13, **élargi le 2026-12-14** : plusieurs photos) : jusqu'à **10 photos par modèle**, la première = photo principale (caisse, salons, dépôts, listes). À l'import, **toutes les images** du produit sont reprises dans l'ordre : `Hosted Image URLs` Squarespace (séparées par des espaces ou des retours à la ligne), lignes d'images de l'export Shopify (rattachées à la première ligne du produit au lieu de devenir des déclinaisons vides), `Images` WooCommerce, `IMAGE1`…`IMAGE10` Etsy, image principale + galerie (`items[].assetUrl`) du catalogue public Squarespace, `images[]` de `/products.json` Shopify. Téléchargées **par le navigateur** (CDN Squarespace et Shopify ouverts en CORS, rien ne passe par le serveur), optimisées comme une photo prise dans l'app (1500 px, WebP : docs/2_ARCHITECTURE.md §5.3) et gardées dans la base locale (`blobs`, synchronisées vers la cible choisie : Cloud, Drive…). Posées sur les modèles créés et sur les modèles existants **sans photo** ; jamais remplacées. Font partie de l'import : « Annuler cet import » les retire avec le modèle créé. Une image illisible est sautée (« N images n'ont pas pu être récupérées : ajoutez-les depuis la fiche du modèle »).
- **Collection** : colonne dédiée, sinon le texte entre guillemets du titre (« "Collection Y" » → Y).
- **Catégorie** : colonne, sinon devinée sur le début du nom (« Bague… », « Mono-boucle… », « Porte clé… »).
- **Description** HTML → texte.
- **Stock** : chaque exemplaire devient une pièce à l'atelier (mouvement d'inventaire, docType `inventory`) ; au-delà de 10, une pièce série. « Unlimited » = aucune pièce (fabrication à la demande).
- **Identifiants** de la boutique (produit, variante, adresse) gardés sur la déclinaison (`variant.eshop`) pour le retour §5.
- **Doublons** : une déclinaison déjà présente est reconnue par modèle + déclinaison, **ou** par l'identifiant de variante de la boutique, **ou** par la référence (SKU) — une fiche renommée d'un côté est donc retrouvée. Catalogue lu sur une boutique : « compléter les fiches existantes » proposé par défaut ; aucune pièce n'est créée pour une déclinaison déjà présente.
- Lecture du catalogue public : route serveur `GET /api/eshop/catalog?url=` (session requise). Squarespace : `{page}?format=json` (pages suivies, 20 max) ; Shopify : `/products.json` (sans stock, non public). https seulement, nom de domaine obligatoire (pas d'IP, pas de réseau local), 15 s et 8 Mo par page. Rien n'est conservé côté serveur ; l'adresse est mémorisée dans les réglages de l'atelier (`workshop.eshop`).
- Après import : métal, titre, poids de référence à compléter sur les modèles (message dans l'assistant).

### WooCommerce (ajouté le 2026-12-12 à la demande de Léo ; formats à confirmer sur de vrais fichiers)

Extension boutique de WordPress, très répandue chez les créateurs indépendants. Pas de lecture par adresse (niveau 1 seulement).

- **Produits** : Produits → Tous les produits → Exporter (CSV, toutes les colonnes). En-têtes **dans la langue de l'administration** (anglais ou français : `SKU`/`UGS`, `Name`/`Nom`, `Regular price`/`Tarif régulier`, `Categories`/`Catégories`, `Attribute 1 value(s)`/`Valeur(s) de l'attribut 1`) : les deux sont reconnus. Reconnaissance : `Type` + `Parent` + prix régulier.
- Produit **variable** = le modèle ; ses lignes **variation** (rattachées par `Parent` = `id:123` ou référence du parent) = les déclinaisons, valeur d'attribut = libellé. Produit **simple** = une déclinaison. Groupés et externes ignorés. Variation dont le parent manque : modèle tiré du nom (« Bague Lune - 52 »).
- Catégorie : la première, dernier niveau (« Bijoux > Bagues » → Bagues). Description courte, sinon description. Identifiants gardés : `productId` = produit (parent), `variantId` = variation ou produit simple.
- **Commandes** : WooCommerce n'a pas d'export de commandes par article en standard. Pris en charge : **Statistiques → Commandes → Télécharger** (une ligne par commande, produits listés dans une cellule, `Articles vendus`, `Ventes nettes`) : dépliée en une ligne par produit ; un seul produit = toutes les pièces vendues au prix net unitaire ; plusieurs produits = une pièce de chaque, au prix du catalogue (quantités non détaillées par le fichier). Un export « une ligne par article » (extension d'export) est reconnu par ses colonnes (`Order Number`, `Item Name`, `Item SKU`, `Quantity`, `Item Cost`, `Order Status`, `Payment Method Title`).
- Statuts : Terminée / En cours = vendue ; Remboursée, Annulée, Échouée = ignorée ; En attente (on hold, pending) = ignorée.

### Etsy (formats à confirmer sur un vrai fichier : l'aide Etsy ne publie pas les en-têtes)

- Annonces : « Télécharger les données → Annonces » (`TITLE`, `DESCRIPTION`, `PRICE`, `QUANTITY`, `TAGS`, `MATERIALS`, `VARIATION n VALUES`, `SKU`…) : une ligne par annonce, dépliée en une ligne par valeur de déclinaison ; le métal est deviné dans `MATERIALS` ; le stock n'est repris que sans déclinaison (non détaillé sinon).
- Commandes : « Articles commandés » (`Sale Date` au format **mois/jour/année**, `Item Name`, `Buyer`, `Quantity`, `Price`, `Order ID`, `Variations` « Taille:52 », `SKU`).
- Retour : Etsy n'importe pas de fichier → **liste des quantités à reporter** (annonce, déclinaison, SKU, prix, quantité).

## 4. Ventes en ligne → OrfèSync

Liste importable **Ventes en ligne** (`eshopOrders`), depuis l'export des commandes (Squarespace : Commerce → Commandes → Télécharger CSV ; Shopify : Commandes → Exporter).

- Une ligne par article ; les champs de la commande (date, client, paiement, statut) sont repris des lignes au-dessus.
- Squarespace (aide officielle, déc. 2026) : `Order ID`, `Email`, `Financial Status`, `Paid at`, …, `Created at`, `Lineitem quantity`, `Lineitem name`, `Lineitem price`, `Lineitem sku`, `Lineitem variant`, `Billing Name`, …, `Cancelled at`, `Payment Method` ; champs de la commande sur la **première ligne seulement**. Shopify : `Name`, `Financial Status`, `Lineitem …`, `Billing Name`.
- Paiement : virement, chèque, espèces reconnus ; tout le reste (carte, PayPal, Apple Pay, paiement Etsy…) = carte.
- Ignorées : commandes remboursées, annulées, non payées ; quantité nulle.
- Article retrouvé par **SKU** (ou identifiant de variante), sinon par nom de modèle (+ déclinaison).
- Pièces prises parmi celles **disponibles à l'atelier** (ni en dépôt, ni au salon, ni réservées) et **entrées avant la commande** : une pièce entrée après (import du catalogue postérieur) n'est pas celle vendue — la boutique avait déjà décompté la vente ; la ligne est alors signalée « rien à faire ».
- Chaque commande devient un **ticket** (`posSales`, `channel: 'eshop'`, `externalRef`, acheteur) daté du jour de la commande (midi ; maintenant si la commande est du jour), avec mouvements `sale` et inscription au livre de police (contrepartie = nom de l'acheteur, référence = ticket + n° de commande). Recettes : comme une vente au comptoir.
- **Acheteur → fiche client** (demandé par Léo le 2026-12-14) : coordonnées lues dans l'export : e-mail, nom de facturation (découpé en prénom / nom), téléphone, adresse, code postal et ville de facturation (sinon de livraison), accord pour les nouvelles (`Accepts Marketing`). La fiche est **retrouvée par e-mail** (casse ignorée), sinon par prénom + nom quand la fiche n'a pas d'autre e-mail. Elle est **complétée** sur ses champs vides seulement, jamais écrasée. Sinon elle est **créée** (« Particulier », note « Client de la boutique en ligne »). Plusieurs commandes du même acheteur dans le fichier donnent une seule fiche. Le ticket porte `clientId`. La fiche client affiche **Achats en ligne et en caisse** (date, n° de commande, articles, montant). Bilan de l'import : « N fiches clients créées · N clients retrouvés ». « Annuler cet import » retire les fiches créées, sauf si une facture, une commande, un dépôt ou une autre vente les cite depuis, ou si elles ont été modifiées ; les fiches complétées ne sont pas remises à l'état d'avant.
- **Liste des clients de la boutique** (Squarespace : Contacts / Profils → Exporter ; Shopify : Clients → Exporter) : s'importe dans **Clients**. Sont reconnus `First Name`, `Last Name`, `Email`, `Phone Number`, `Address Line 1/2`, `Zip`, `City`, `Accepts Marketing`. Les doublons par e-mail se complètent. En-têtes Squarespace **à confirmer sur un vrai fichier**.
- **Doublons** : clé n° de commande + article + déclinaison (+ « #2 » si le même article figure deux fois dans la commande), gardée sur le ticket (`externalKeys`). Une ligne déjà importée n'est **jamais** revendue, même si « importer quand même » est choisi (l'option n'est pas proposée pour les ventes en ligne).
- Commande **remboursée ou annulée après son import** : signalée (« enregistrez le retour de la pièce, ticket … »), la vente n'est pas modifiée automatiquement.
- **Annulation** de l'import : contre-mouvements (pièces de retour à l'atelier) et contre-écritures au livre ; tickets retirés.

À faire valider (experte-comptable, bureau de garantie) : ventes à distance au livre de police (identité de l'acheteur, adresse), date retenue (commande ou paiement), frais de port et commissions de la plateforme (non importés).

## 5. OrfèSync → boutique (fichier)

Menu Données du catalogue et Réglages → Boutique en ligne : **Fichier produits Squarespace** / **Shopify** / **WooCommerce** (CSV virgule, UTF-8).

- Une ligne par déclinaison active ; prix public TTC ; **stock = pièces disponibles à l'atelier** (pas celles en dépôt, au salon, réservées ou vendues).
- Déclinaisons liées (identifiants repris §3) : mises à jour par la plateforme (Squarespace : ID produit/variante ; Shopify : handle + « Remplacer les produits ayant le même identifiant »).
- Nouveaux modèles : créés **masqués / brouillon**, à vérifier (texte) avant publication.
- **Photos vers Squarespace** (demandé par Léo le 2026-12-14 ; **à confirmer par un vrai import**) : Squarespace importe les images d'un produit depuis des adresses web publiques (`Hosted Image URLs` ; aide officielle : adresses séparées par des espaces, sur la **première ligne du produit**, fichier `.jpg`, **à la création du produit seulement**). À l'export, les photos des produits **créés par le fichier** (sans identifiant Squarespace) sont copiées sur le stockage d'OrfèSync (R2, `pub/eshop/{sha256}.jpg` ; nom = empreinte du contenu, vérifiée par le serveur ; session requise : `PUT /api/eshop/photos?h=`) et lues par Squarespace à `https://app.orfesync.fr/api/p/{sha256}.jpg` (public, immuable, `noindex`). Photos envoyées : celles du modèle (10 au plus, dans l'ordre), sinon celles de sa pièce la plus récente (pièce unique photographiée sur sa fiche). Hors connexion ou sans compte : le fichier part sans photos, avec un message.
- Produit **déjà sur la boutique** : Squarespace ne reprend pas les images par fichier → bouton **« Toutes » / « Partager »** sur la fiche du modèle ou de la pièce (iPhone : feuille de partage → Enregistrer dans Photos, puis ajout dans l'app Squarespace ; ordinateur : fichier ou .zip, `{modele}-1.jpg`, `{modele}-2.jpg`…). Shopify, WooCommerce : photos non écrites (fichier inchangé).
- Photos copiées pour la boutique : jamais retirées automatiquement (Squarespace les a recopiées chez lui à l'import). **Question ouverte pour Léo** : ménage de `pub/eshop/` (durée de conservation) avant la mise en ligne.
- Format vérifié sur l'aide officielle (2026-12-11), à confirmer par un vrai import :
  - **Squarespace** : `Product Type` = `Physical` ; prix avec point, 2 décimales ; `Product URL` 3-200 caractères (tirets) ; titre ≤ 200 ; SKU ≤ 60 ; `Product Page` = slug d'une page boutique **existante** (déduit de l'adresse mémorisée, sinon vide = page non liée) ; `Categories` laissé vide (slugs de catégories existantes seulement) : catégorie et collection partent en `Tags` ; `Visible` Yes/No ; `Stock` entier. Même site + identifiants gardés = mise à jour ; identifiants vides = création. 10 000 produits max (7.1).
  - **WooCommerce** (Produits → Importer, cocher « Mettre à jour les produits existants ») : en-têtes anglais (reconnus par l'importateur quelle que soit la langue) `ID, Type, SKU, Name, Published, In stock?, Stock, Regular price, Parent, Attribute 1 name, Attribute 1 value(s), Attribute 1 visible, Attribute 1 global`. **Aucune description, photo ni catégorie** n'est écrite (rien n'écrase la fiche de la boutique). Modèle à déclinaisons = produit `variable` + `variation` (Parent `id:…` si lié, sinon référence `OS-{nom}` créée pour le parent) ; sans déclinaison = `simple`. Liés : `Published` 1 ; nouveaux : -1 (brouillon). À vérifier sur une boutique de test : attributs du parent bien « utilisés pour les variations » à la création.
  - **Shopify** : en-têtes du modèle actuel (sensibles à la casse) ; `Option1 name` = `Title` / `Option1 value` = `Default Title` pour un produit sans déclinaison (sinon les variantes existantes sont supprimées) ; `Status` active/draft ; `Published on online store` true/false ; `Inventory tracker` = `shopify` ; `Inventory quantity` ne vaut que pour une boutique à **un seul emplacement** ; UTF-8, fins de ligne LF, 15 Mo max.

## 6. Synchro par API (niveau 3, non codé)

- **Shopify** : application personnalisée créée par la créatrice (jeton Admin API, droits `read_products`, `write_inventory`, `read_orders`) ; webhooks `orders/create`, `orders/cancelled` → `/api/eshop/webhook/shopify` (HMAC) ; à chaque mouvement de pièce liée, `inventorySetQuantities` sur l'emplacement de la boutique.
- **Squarespace** : clé API (Commerce Advanced) : `POST /1.0/commerce/inventory/adjustments` (`setFiniteOperations`, en-tête `Idempotency-Key`), `GET /1.0/commerce/orders?modifiedAfter=` en relève périodique ; webhooks `order.create` seulement via une extension OAuth (inscription Squarespace Extensions).
- Jeton chiffré côté serveur (jamais dans la base locale), relève par le serveur, ventes déposées comme au §4 via la synchro.
- Questions ouvertes pour Léo : prix (tranché le 2026-12-21 : synchro comprise dans les 9 €), formule Squarespace de l'atelier pilote, priorité Shopify vs Squarespace.

## 7. Hors périmètre

Photos vers Shopify et WooCommerce, photos d'un produit déjà sur la boutique (Squarespace ne les lit qu'à la création : partage depuis la fiche du modèle), images par déclinaison, textes SEO, promotions, codes de réduction, frais de port, retours partiels, multi-devises, autres plateformes (fichier générique via l'import du catalogue).
