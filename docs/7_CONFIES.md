# OrfèSync — Confiés (dépôts en bijouterie) et salons

> Version 0.1 — 2026-12-09 · Package `@orfesync/consignment` (TS pur) + écrans `/confies`, `/salons`, portail `/depot/[jeton]`.
> Statut : **à valider par Léo**, puis à confronter aux pratiques de Juliette (nombre de boutiques, commission, papiers).

## 1. Principe

Un **confié** est un lot de bijoux déposé dans une boutique, qui les vend. Quelques mois plus tard, la créatrice récupère le lot : un **inventaire de retour** remet les invendus en stock et déclenche la **facture** des pièces vendues. Les bijoux restent sa propriété jusqu'à la vente.

Un **salon** suit le même mécanisme (lot emporté, ventes sur place, inventaire au retour). OrfèSync généralise donc l'**emplacement** : atelier, boutique X, salon Y, chez une cliente pour essai.

## 2. Cycle de vie d'un dépôt

```
brouillon ──signer──► en cours ──(réassort / relevés / ventes portail)──► retour en cours ──valider──► clos
     │                    │                                                     │
     └── annuler          └── échéance proche (alerte Ma journée)               └── facture émise, paiement suivi
```

| Étape | Ce qui se passe | Mouvements |
|---|---|---|
| Préparer | Choix des pièces (scan ou liste) ; prix public et prix net calculés ; valeur totale | — |
| Signer | Bon de dépôt numéroté (PDF) + contrat ; signature tablette ou par lien | `transfer` atelier → emplacement « Boutique X » |
| Réassort | Ajout de pièces, avenant au bon | `transfer` |
| Pendant | La boutique déclare ses ventes (portail) ou la créatrice saisit un relevé | `sale` (sortie du stock, livre de police) |
| Retour | Scan des pièces revenues ; chaque pièce attendue = revenue / vendue / manquante ; écarts listés avant validation | `transfer` retour ; `sale` pour les vendues non déclarées ; manquantes : statut `missing`, à régler |
| Régler | Facture au dépositaire pour les pièces vendues au **prix net**, e-mail, suivi paiement, relances | — |

## 3. Fiche dépositaire (client B2B)

Boutique, contact, e-mail, SIRET / TVA intracom., **mode de rémunération** (`commission` en % du prix public, ex. 40 % ; ou `wholesale` = prix pro fixe), durée de dépôt par défaut (ex. 90 j), rythme des relevés (mensuel, à la demande), conditions (assurance, casse, vol : texte repris dans le contrat), prix public imposé oui/non.

## 4. Calculs (`packages/consignment`)

- `netPrice(piece, terms)` : commission → `pricePublic × (1 − taux)` ; prix pro → `piece.pricePro`. Arrondi au centime.
- `consignmentState(depot, movements, declarations)` → pièces par statut, valeur en dépôt (public et net), montant dû, jours avant échéance.
- `reconcileReturn(expected, scanned, declaredSold)` → `{ returned, sold, missing, unexpected }`.
- `settlementLines(sold, terms)` → lignes de facture (nature `sale`, poids et titre si métal précieux).
- Tableau de bord : valeur en dépôt par boutique, taux de vente par boutique et par modèle (`sold / deposited`), dépôts à échéance sous 14 j.

## 5. Portail boutique (`app.orfesync.fr/depot/[jeton]`)

> Refonte proposée (catalogue public + page de gestion, QR d'étiquette, e-mail) : `15_CATALOGUE_DEPOT.md`.

- **Sans compte** : lien secret (jeton 256 bits) envoyé par e-mail à la boutique, révocable, expire à l'échéance + 60 j.
- Contenu publié (table `publication`, `2_ARCHITECTURE.md` §5.4) : nom de l'atelier, n° et date du dépôt, liste des pièces (photo, réf., désignation, prix public), statut déclaré. **Jamais** : coût de revient, prix d'achat, autres boutiques, clients.
- Action : **« Vendue »** sur une pièce (date, confirmation), annulation possible 24 h. Crée un `portal_event` côté serveur ; la créatrice reçoit une notification ; l'app en fait un mouvement `sale` à la synchro.
- Anti-abus : rate-limit par jeton et IP, Turnstile invisible, journal des consultations (`viewed`).
- Mobile d'abord ; s'imprime proprement (liste des pièces en dépôt).

## 6. Documents PDF (`packages/pdf`)

| Document | Contenu |
|---|---|
| Bon de dépôt | N°, dates, dépositaire, tableau des pièces (photo, réf., métal, titre, poids, prix public, prix net), totaux, conditions, signatures |
| Avenant de réassort | Idem, pièces ajoutées |
| Relevé de retour | Revenues / vendues / manquantes, montant dû |
| Facture de règlement | Facture standard (`5_ROADMAP` phase 5), lignes au prix net, référence du dépôt |

Contrat de dépôt-vente : modèle éditable fourni par OrfèSync, **à faire relire par un juriste** avant mise en avant.

## 7. Salons (`/salons`)

- Fiche : nom, lieu, dates, frais (emplacement, transport, repas…) → charges en compta.
- **Préparer le lot** : scan des pièces emportées → emplacement « Salon Y ».
- **Caisse** (téléphone, hors ligne) : scan → panier → encaissement (espèces, carte via son propre terminal, virement) → ticket par e-mail (file `outbox`) ; facture à la demande.
- **Retour** : même inventaire par scan qu'un dépôt ; écarts listés.
- Bilan : chiffre d'affaires, nombre de pièces, panier moyen, frais, marge, ventes par modèle.

## 8. Tests (Vitest, ≥ 90 %)

Prix net (commission / prix pro, arrondis) ; cycle complet avec réassort ; rapprochement retour (revenues, vendues déclarées, vendues non déclarées, manquantes, inattendues) ; annulation de déclaration dans les 24 h ; lignes de règlement ; salon : ventes caisse + retour ; taux de vente par modèle.
