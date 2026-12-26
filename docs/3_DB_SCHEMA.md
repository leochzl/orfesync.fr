# OrfèSync — Schéma de données

> Version 0.1 — 2026-12-09 · Base locale Dexie (`packages/db-local`) + base serveur Neon (`packages/db-server`).
> Statut : **à valider par Léo**. Ajustable après les réponses de Juliette (`1_PRD.md` §10).

## 1. Principe : un journal immuable

Tout repose sur un **journal de mouvements** qu'on ne modifie jamais. Les stocks, la valeur au cours, le livre de police et la valeur en dépôt sont des **vues calculées** (`packages/stock`, `packages/registry`, `packages/consignment`).

- Une erreur se corrige par un **contre-mouvement** (même quantité de signe opposé, lien `reverses`), puis le bon mouvement.
- Corriger une entrée de 2022 garde donc le stock juste (problème identifié dans le CMS `capobianco-manager`).
- Le journal est en ajout seul → la synchro entre appareils fusionne par union, sans conflit (`2_ARCHITECTURE.md` §5.2).

Conventions : montants en **centimes** (entiers), poids en **milligrammes** (entiers), titres en **millièmes** (‰, entier : 750, 925). Dates ISO `AAAA-MM-JJ`, horodatages ISO UTC. Chaque table locale porte `id` (UUIDv7), `hlc`, `deviceId`, `createdAt`, `deletedAt?`.

## 2. Base locale (Dexie, base `orfesync`)

### 2.1 Atelier et réglages

| Table | Champs clés | Remarques |
|---|---|---|
| `workshop` (1 ligne) | raisonSociale, nomCommercial, slug (vitrine), siret, statut (`micro` \| `ei` \| `societe`), regimeTva (`franchise` \| `assujetti`), adresse, poinconMaitre (symbole + lettres, image), bureauGarantie, declarationExistence (n°, date), tauxHoraire, coefPro, coefPublic, preciousMetals (bool), modules (masqués), numérotation (séries) | Un compte = un atelier |
| `settings` | clé → valeur | Préférences appareil exclues (base `orfesync_device`) |

### 2.2 Matières et fournitures

| Table | Champs clés | Remarques |
|---|---|---|
| `material` | kind (`metal` \| `supply` \| `packaging`), name, metal (`au` \| `ag` \| `pt` \| `pd` \| `brass` \| `steel` \| `other`), fineness (‰), form (`scrap` \| `ingot` \| `wire` \| `sheet` \| `tube` \| `chain` \| `grain` \| `other`), dimensions, unit (`mg` \| `piece` \| `cm`), alertThreshold, defaultUnitCost | « Argent 925 — fil 1 mm », « Fermoir mousqueton argent » |

### 2.3 Journal et contreparties

| Table | Champs clés | Remarques |
|---|---|---|
| `location` | kind (`workshop` \| `shop` \| `fair` \| `client` \| `foundry` \| `assay_office` \| `outside`), name, refId (dépôt, salon, client), active | Un dépôt ou un salon crée son emplacement ; `outside` = hors stock (vendu, perdu, perte au feu) |
| `counterparty` | kind (`individual` \| `supplier` \| `client` \| `shop` \| `assay_office`), nom, prénom, adresse, idDocument {type, number, issuedBy, issuedAt}, idPhotoBlob?, email, tel | Identité obligatoire pour un achat de métal précieux à un particulier |
| `movement` | at, nature (voir 2.4), materialId? \| pieceId?, qty (± entier, unité de la matière ou 1 pièce), weightMg, fineness, fineWeightMg (calculé), fromLocationId, toLocationId, counterpartyId?, unitPrice / totalPrice (centimes), payment {method, ref}, docType + docId (achat, fonte, lot, facture, dépôt…), reverses?, note | **Jamais modifié** ; immuable dès la création |

### 2.4 Natures de mouvement

| Nature | De → vers | Livre de police | Exemple |
|---|---|---|---|
| `purchase` | outside → workshop | Oui si métal précieux | 100 g de fil argent 925 chez un fournisseur |
| `purchase_individual` | outside → workshop | **Oui** | 12 g de vieux bijoux or 750 achetés à une particulière |
| `client_material_in` | outside → workshop (propriété cliente) | Oui (réception) | Bague de grand-mère à transformer |
| `client_material_out` | workshop → outside | Oui (restitution) | Poids restitué ou intégré à la pièce livrée |
| `melt_in` | workshop → outside | Non (interne) | Entrées d'un lot de fonte, consommées par la fonte |
| `melt_out` | outside → workshop | Non | Lingot obtenu (nouvelle matière) |
| `melt_loss` | outside (réservé) | Non | Non généré : la perte au feu = Σ entrées − sortie, gardée sur le lot. Décision 2026-12-09 : une fonte transforme la matière, un emplacement « fonderie » laisserait des soldes par matière faux. Fonte confiée à une fonderie externe = `transfer` vers l'emplacement fonderie avant le lot. |
| `consumption` | workshop → outside | Non | Matière pesée consommée par un lot de fabrication |
| `production` | outside → workshop (pièce) | Non | Pièces créées par un lot |
| `transfer` | A → B | Non | Pièces envoyées au dépôt Boutique X, au salon Y |
| `sale` | X → outside | **Oui** (vente d'ouvrage en métal précieux) | Vente sur salon, par facture, déclarée par une boutique |
| `return` | outside → workshop | Oui si métal précieux | Retour client, échange |
| `assay_out` / `assay_in` | workshop ↔ assay_office | **Oui** (livraison / réception garantie) | Envoi au poinçonnage |
| `adjustment` | X ↔ outside | Non (sauf métal précieux : à valider) | Inventaire : écart constaté, motif obligatoire. Pièce manquante retrouvée : **contre-mouvement** de la sortie « manquante » (`reverses`), + `transfer` vers l'emplacement choisi s'il diffère (`pieceFoundMovements`, `packages/stock`) ; contre-écriture au livre si la sortie y figurait |

### 2.5 Fonte, catalogue, fabrication

| Table | Champs clés | Remarques |
|---|---|---|
| `melt_batch` | number, at, inputs [{materialId \| pieceId, weightMg, fineness}], output {materialId, weightMg, fineness obtenu}, lossMg (calculé), note, status (`draft` \| `done`) | À la validation, génère `melt_in` (par entrée) et `melt_out` (lingot) |
| `model` | name, collection, category (collier, bracelet, bague, boucle, cheville, porte-clés…), description, photos[], published (vitrine), bom [{materialId, qty}] par défaut, laborMinutes | Une pièce unique = un modèle à une déclinaison |
| `catalog_group` (`catalogGroups`) | kind (`category` \| `collection`), builtin? (catégorie fournie réglée), name, plural?, slug?, description?, photoBlobId?, hidden?, past? (collection passée), removed? (catégorie fournie retirée), sort? | Réglages des catégories et collections (`17_SITE_BOUTIQUE.md` §13). `model.category` = clé fournie ou id de la ligne ; `model.collection` = nom |
| `variant` | modelId, label, size, metal, fineness, finish, refWeightMg, bom override, laborMinutes override, pricePublic, pricePro, priceMode (`manual` \| `computed`), sku | « Triple lien — T54 — argent 925 » |
| `production_batch` | number, at, lines [{variantId, qty}], materialsUsed [{materialId, weightMg \| qty}], laborMinutes, extraCosts, status, costPerUnit (calculé) | À la validation, génère `consumption` + `production` et les `piece` |
| `piece` | ref (unique, lisible : `CAP-24-0137`), qrPayload, variantId, batchId?, locationId (calculé), status (calculé : `workshop` \| `consigned` \| `fair` \| `reserved` \| `sold` \| `missing`), realWeightMg, pricePublic, pricePro, costPrice, hallmarked (bool), photos[], labelPrintedAt? (dernière impression d'étiquette confirmée), labelPriceCents? (prix public imprimé, absent si étiquette sans prix) | Suivi à l'unité ; `qty > 1` possible pour des séries sans étiquette (fantaisie). Étiquette « à imprimer » : pièce en stock sans `labelPrintedAt`, ou dont `pricePublic` ≠ `labelPriceCents` (« prix changé depuis l'étiquette ») |

### 2.6 Ventes

| Table | Champs clés | Remarques |
|---|---|---|
| `client` | kind (`b2c` \| `b2b`), noms, e-mail, tél., adresse, ringSizes[], birthday?, notes, consentMarketing, siret / tvaIntra (b2b) | B2B = boutique (aussi dépositaire) |
| `order` | number, clientId, type (`creation` \| `custom` \| `transformation` \| `repair`), steps [{label, done, at}], quoteId?, depositInvoiceId?, clientMaterialMovementIds[], photos[], dueDate, status | Suivi envoyé à la cliente par e-mail (optionnel) |
| `invoice` | type (`quote` \| `invoice` \| `credit_note` \| `deposit`), series + number (continu par série), issuedAt, clientId, lines [{label, nature (`sale` \| `service`), qty, unitPrice, vatRate?, pieceId?, weightMg?, fineness?}], mentions (franchise TVA, pénalités, etc.), payments [{at, amount, method}], status (`draft` \| `issued` \| `paid` \| `cancelled`), pdfBlob, sentAt, einvoiceStatus? | **Figée une fois émise** ; correction = avoir |
| `consignment` | voir `7_CONFIES.md` | Dépôt + relevés + retour |
| `event` (salon) | name, place, startDate, endDate, fees [{label, amount, mine?, paidBy?}], locationId, status, partners?, feeSplit?, statements? | Caisse : `pos_sale` ; stand partagé : `14_STAND_PARTAGE.md` §11 |
| `pos_sale` | eventId, at, lines [{pieceId, price}], payment {method}, receiptEmail?, invoiceId?, partnerLines?, partnerTotalCents? | Ticket ; facture si demandée ; lignes partenaires hors recettes |

### 2.7 Registres, compta, divers

| Table | Champs clés | Remarques |
|---|---|---|
| `registry_entry` | seq (par appareil-série), at, movementId, kind (`entry` \| `exit`), désignation, metal, fineness, weightMg, counterparty snapshot (nom, adresse, pièce d'identité), price, payment, prevHash, hash, reverses? | `6_REGISTRES_LEGAUX.md` ; écrit automatiquement, jamais modifié |
| `certificate` | pieceId, number, issuedAt, contenu figé | PDF |
| `bank_line`, `expense`, `receipt` | repris d’OrthoSync Ma compta (relevé, dépenses, justificatifs) | Natures de charges refaites ; relevé : `12_RELEVE_BANCAIRE.md` |
| `blob` | sha256, mime, bytes, thumb | Photos, PDF, pièces d'identité |
| `outbox` | kind, payload, status | Envois en attente (e-mail, publication) hors ligne |

## 3. Vues calculées (packages métier)

| Vue | Fonction | Package |
|---|---|---|
| Stock matière par emplacement (qty, poids, poids fin) | `stockByLocation(movements)` | `stock` |
| Emplacement et statut d'une pièce | `pieceState(movements, pieceId)` | `stock` |
| Valeur au cours | `valueAtMarket(stock, prices)` | `metals` |
| Perte au feu d'une fonte | `meltLoss(inputs, output)` | `metals` |
| Coût de revient d'un lot | `batchCost(batch, unitCosts, hourlyRate)` | `metals` |
| Prix calculé | `computePrice(cost, coefPro, coefPublic, rounding)` | `metals` |
| Livre de police (lignes, chaîne, vérification) | `buildRegistry`, `verifyChain` | `registry` |
| État d'un dépôt (pièces, vendues, valeur, échéance) | `consignmentState` | `consignment` |
| Recettes ventes / prestations du mois | `urssafDeclaration(invoices, period)` | `finance` |

## 4. Base serveur (Neon, `packages/db-server`)

Reprise d'OrthoSync : tables Better Auth (`user`, `session`, `account`, `verification`, `two_factor`, `passkey`, `subscription`), `entitlement` (+ `trial_days`, `trial_started_at`), `trial_request`, `admin_audit`, `announcement`, `account_note`, `app_setting`, `support_ticket`, `support_message`, `notification_log`, `push_subscription`, `drive_link`, `onedrive_link`, `device`.

Supprimées par rapport à OrthoSync : `vault` (devient facultative, recréée si l'option chiffrement est activée), tables de page publique de cabinet, tout ce qui est propre aux orthophonistes.

Nouvelles :

| Table | Champs | Remarques |
|---|---|---|
| `publication` | id, userId, kind (`showcase` \| `consignment_portal` \| `sent_invoice`), token (256 bits, unique), slug?, payload jsonb (contenu minimal), expiresAt, revokedAt, updatedAt | Seule donnée métier côté serveur |
| `portal_event` | id, publicationId, kind (`sale_declared` \| `sale_cancelled` \| `viewed`), pieceRef, at, ip hash, consumedAt | Récupéré par l'app à la synchro |
| `metal_price` | date, metal, currency, pricePerGram (centimes, pur), source | Cache quotidien |
| `email_log` | id, userId, kind, to (hash), status, at | Factures, tickets, relances envoyés |

## 5. Migrations

- Dexie : `version(n).stores(...)` + `upgrade()` ; numéro de schéma dans l'en-tête des sauvegardes `.orfe`.
- Neon : drizzle-kit, `packages/db-server/drizzle/0000_init.sql` (repris et nettoyé d'OrthoSync), puis une migration par phase.
