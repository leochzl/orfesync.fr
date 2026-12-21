# OrfèSync — Feuille de route

> Version 0.1 — 2026-12-09 · Sept phases. **Chaque phase se termine par un test avec Juliette sur ses vraies données** avant de passer à la suivante, et par **un commit** (`feat(phase-N): …`).
> Règles : specs validées avant code ; Vitest ≥ 90 % sur les packages métier ; `pnpm typecheck && pnpm test && pnpm build` verts avant chaque commit.

## Vue d'ensemble

| Phase | Contenu | Packages métier | Gate (test Juliette) |
|---|---|---|---|
| 1 Socle | Monorepo depuis OrthoSync, auth, admin, abonnement, aide, design system, déploiement, schéma local, synchro, réglages, configuration guidée | `sync`, `db-local` | Elle crée son compte, configure l'atelier, retrouve ses données sur un 2e appareil |
| 2 Atelier | Matières, achats (dont particuliers), fontes, journal, livre de police, valeur au cours | `stock`, `metals`, `registry` | Elle saisit un achat de vieux bijoux et une fonte réels ; le livre de police est juste |
| 3 Catalogue | Modèles, déclinaisons, lots de fabrication, pièces, étiquettes QR, calcul de prix | `metals` (prix), `stock` | Elle refait un lot de « triples liens » et imprime les étiquettes |
| 4 Confiés & salons | Emplacements, dépôts, bon PDF, portail boutique, scan de retour, caisse de salon | `consignment` | Un vrai dépôt chez une boutique, de la préparation au retour |
| 5 Ventes | Clients, commandes sur-mesure et transformations, devis, factures, avoirs, e-mails, certificats | `finance` (natures) | Une transformation complète avec matière cliente |
| 6 Compta | Livre des recettes, registre des achats, relevé bancaire, justificatifs (repris), URSSAF ventes / prestations, export | `finance` | Elle prépare sa déclaration URSSAF du mois |
| 7 Ouverture | Vitrine, Google Drive, site + scène 3D, pages fonctionnalités, import CSV, e-facture, lancement | — | Un autre créateur s'inscrit seul |

## Phase 1 — Socle (détail)

### 1a. Monorepo (copie d'OrthoSync)
- [ ] `package.json` racine (`orfesync`), `pnpm-workspace.yaml`, `turbo.json`, `.npmrc`, `.env.example` (noms seuls, commentés), `.gitignore`.
- [ ] Copier `packages/config`, `ui`, `auth`, `db-server`, `db-local`, `crypto`, `help`, `import`, `finance` → renommer `@orfesync/*` en `@orfesync/*`.
- [ ] Copier `apps/web`, `apps/app`, `apps/admin` (coquilles, layout, auth, admin, abonnement, aide, support, annonces, notifications, scripts `stripe-setup`, `cf-secrets`, `invite`, `create-user`).
- [ ] **Purge métier** : retirer patients, séances, agenda, NGAP, CRBO, exercices, ludothèque, liste d'attente, FSE, Notion ; packages `clinical`, `ngap`, `exercises` non copiés.
- [ ] **Purge textuelle** : `grep -ri "ortho\|patient\|séance\|cabinet\|praticien\|CPAM\|NGAP\|CRBO\|lapin"` doit être vide hors `docs/` (contrôle automatisé dans un test).
- [ ] Ports : `-p 6300` web, `-p 6301` app, `-p 6302` admin (dev et start).
- [ ] Wrangler : `orfesync-web|app|admin`, domaines `orfesync.fr`, `app.`, `management.`.
- [ ] Palette grenat dans `packages/ui` (tokens), logo provisoire.

### 1b. Synchro et stockage
- [ ] Extraire le moteur de `apps/app/src/lib/sync` vers `packages/sync` (TS pur), format `.orfe`, chiffrement optionnel, fusion avec exceptions (journal en union, documents émis figés).
- [ ] Cibles : Cloud OrfèSync (R2 présigné), fichier local ; Drive / OneDrive / Nextcloud copiés mais masqués jusqu'en phase 7.
- [ ] Tests Vitest : fusion 2 appareils, union du journal, document émis vs brouillon, idempotence, tombstones.

### 1c. Atelier et accueil
- [ ] Schéma Dexie v1 (`workshop`, `settings`, `location`, tables vides des phases suivantes déclarées).
- [ ] Réglages › Atelier, Mes modules, Stockage, Abonnement, Sécurité.
- [ ] Configuration guidée (`4_UI_UX.md` §5.1, étapes 1 à 5).
- [ ] Ma journée vide mais branchée (cartes masquées tant qu'il n'y a rien).
- [ ] Admin : textes « Orthophonistes » → « Ateliers », stats, essai, support.
- [ ] Centre d'aide : moteur repris, 5 premiers guides (Bien démarrer, Où vivent mes données, Plusieurs appareils, Abonnement, Écrire à l'équipe).
- [ ] Stripe : `stripe:setup` crée le produit « OrfèSync » 9 € / 90 € (lookup keys `orfesync_monthly` / `orfesync_yearly`).

### Fin de phase 1
`pnpm dev` lance les trois apps sur 6300 / 6301 / 6302 ; inscription → configuration guidée → Ma journée ; sauvegarde Cloud et restauration sur un 2e navigateur ; admin accessible avec 2FA.

## Phases 2 à 7 — critères de sortie

| Phase | Tests Vitest obligatoires |
|---|---|
| 2 | Stock = somme du journal ; contre-mouvement annule ; perte au feu ; poids fin ; chaîne du livre de police (vérification, falsification détectée) ; valeur au cours |
| 3 | Coût de revient d'un lot ; prix calculé et arrondi ; génération de références uniques ; statut de pièce dérivé |
| 4 | Cycle d'un dépôt (préparation → réassort → relevés → retour) ; écarts vendus / revenus / manquants ; facture au prix net ; commission |
| 5 | Numérotation continue par série ; avoir ; mentions selon statut/TVA ; restitution de matière cliente |
| 6 | Recettes ventes / prestations ; seuils micro-BIC ; montants URSSAF ; export CSV comptable |
| 7 | Import CSV catalogue / clients (remplacé par l’import / export Excel de toutes les listes, docs/10_IMPORT_EXPORT.md) ; payload de vitrine minimal |
| 8 | Site & boutique OrfèSync (docs/17_SITE_BOUTIQUE.md) : `site-kit` (panier, port, disponibilité, textes légaux, reprise Squarespace) ; réservation pendant le paiement ; intégration des commandes en ventes ; thème `capobianco` ; test avec l'atelier pilote (aperçu, Stripe en test, commande de bout en bout) |
| 7 bis | Boutique en ligne Squarespace / Shopify / Etsy (module, page unique) : catalogue (fichier ou adresse), ventes en ligne, fichier produits de retour (docs/11_ESHOP.md) ; synchro API à valider |

## Hors feuille de route (v1.1)
Import e-shop (Squarespace, Shopify, Etsy), photos détourées, déclaration annuelle garantie pré-remplie, rappels clientes, multi-utilisateurs.
