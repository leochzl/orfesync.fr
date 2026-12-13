# OrfèSync — Architecture technique

> Version 0.1 — 2026-12-09 · Reprend l'architecture d'OrthoSync (`/Applications/MAMP/htdocs/_SOBO/orthosync.fr/docs/2_ARCHITECTURE.md`), simplifiée : pas de données de santé, donc pas de coffre obligatoire ni d'hébergeur HDS.
> Statut : **à valider par Léo** (le brief laisse l'architecture local-first « à confirmer », §9).

## 1. Vue d'ensemble

```
            ┌──────────────────────── Navigateur (PWA installée) ────────────────────────┐
            │ apps/app (Next 16, écrans client)                                          │
 Créatrice ►│  ├─ UI (React 19, Tailwind v4, shadcn)                                     │
            │  ├─ Domaine (packages/metals, stock, registry, consignment, finance)       │
            │  ├─ LocalStore ──► Dexie ──► IndexedDB   (copie locale, toujours)           │
            │  ├─ Moteur de synchro (packages/sync) ──► cible choisie                     │
            │  │      Cloud OrfèSync (R2, URL présignées) | Drive | OneDrive | Nextcloud | fichier
            │  ├─ Scanner QR (caméra), PDF worker (@react-pdf)                           │
            │  └─ Service Worker (Serwist) : coquille + assets précachés                 │
            └──────────────┬───────────────────────────────────────┬───────────────────┘
                           │ HTTPS : auth, entitlement, présignature, │ PUT/GET présignés
                           │ publications, e-mails, Stripe, cours     │ (sauvegardes)
                           ▼                                          ▼
     ┌──────── Cloudflare Workers ───────────┐          ┌──── Cloudflare R2 « orfesync-public » ────┐
     │ apps/web   → orfesync.fr (+ /a/[atelier])│          │ users/{userId}/… sauvegardes       │
     │ apps/app   → app.orfesync.fr (API, /depot/[jeton])│ │ photos/{userId}/… photos publiées  │
     │ apps/admin → management.orfesync.fr    │          └────────────────────────────────────┘
     └──────────────┬────────────────────────┘
                    │ Hyperdrive (cache OFF)
                    ▼
     ┌──────── Neon Postgres « orfesync » (Frankfurt) ────────┐
     │ comptes, sessions, abonnements, support, annonces,     │
     │ publications (vitrine, portail dépôt, facture envoyée),│
     │ cours des métaux (cache quotidien)                     │
     └────────────────────────────────────────────────────────┘
  Services : Stripe · Resend (send.orfesync.fr) · Turnstile · API cours des métaux · plateforme agréée e-facture (phase 7)
```

**Principe directeur** : l'app travaille toujours sur la copie locale. Le serveur sait *qui* paie, *où* est rangée la sauvegarde, et ne reçoit du métier **que ce que la créatrice publie, au moment où elle le publie**.

## 2. Stack figée (identique à OrthoSync §2)

| Couche | Choix | Version de référence (OrthoSync, 2026-12) |
|---|---|---|
| Runtime | Node 24, **pnpm** workspaces | pnpm 10.23 |
| Monorepo | **Turborepo** | 2.11.x |
| Framework | **Next.js 16** App Router, Turbopack, `middleware.ts` (pas `proxy.ts`), pas de `cacheComponents` | 16.4.6 |
| Cloudflare | `@opennextjs/cloudflare` + wrangler, 1 Worker par app | ≥ 1.20 |
| UI | React 19, Tailwind v4, shadcn/ui (new-york), lucide-react, sonner, cmdk, Recharts | react 19.3 |
| Formulaires | react-hook-form + zod (schémas partagés UI / import / synchro) | |
| Base locale | Dexie 4 + dexie-react-hooks | 4.4.x |
| Recherche | MiniSearch en mémoire | 7.2 |
| PWA | Serwist en mode configurator (`next build && serwist build`) | 9.5.x |
| Auth | Better Auth (`admin`, `twoFactor`, `passkey`, `stripe`, `magicLink`), instance par requête | 1.7.x |
| BDD serveur | Neon + Drizzle (`node-postgres`), client `pg` par requête via Hyperdrive | drizzle 0.45 |
| Paiement | Stripe 23 (`createFetchHttpClient`, `constructEventAsync`) | |
| E-mail | Resend + React Email | |
| PDF | `@react-pdf/renderer` dans un Web Worker | 4.9 |
| QR | `qrcode` (génération) ; lecture : `BarcodeDetector` natif, repli `zxing-wasm` | |
| Signature S3 | aws4fetch | 1.0.20 |
| Tests | **Vitest** (unit, ≥ 90 % sur les packages métier), Playwright (E2E, hors ligne) | |

Les versions exactes sont reprises du `pnpm-lock` d'OrthoSync au moment de la copie (phase 1), puis re-vérifiées.

## 3. Monorepo

```
orfesync/
├─ apps/
│  ├─ web/     orfesync.fr — accueil + scène 3D, fonctionnalités, tarifs, blog, aide, vitrines /a/[atelier]   :6300
│  ├─ app/     app.orfesync.fr — PWA local-first + API (auth, synchro, publications, /depot/[jeton], Stripe)  :6301
│  └─ admin/   management.orfesync.fr — super-admin (2FA obligatoire)                                       :6302
├─ packages/
│  ├─ ui/          design system (shadcn + composants génériques), tokens         ← OrthoSync, renommé
│  ├─ config/      tsconfig, eslint, prettier                                      ← OrthoSync
│  ├─ auth/        fabrique Better Auth, e-mails de compte, push                   ← OrthoSync
│  ├─ db-server/   Drizzle Neon : comptes, abonnements, support, publications     ← OrthoSync, schéma adapté
│  ├─ db-local/    Dexie : schéma métier, HLC, ids UUIDv7, LocalStore              ← moteur repris, schéma neuf
│  ├─ sync/        moteur de synchro extrait de apps/app/src/lib/sync d'OrthoSync ← adapté
│  ├─ crypto/      chiffrement optionnel + kit de secours                          ← OrthoSync
│  ├─ help/        centre d'aide (moteur repris, contenus réécrits)               ← OrthoSync
│  ├─ import/      import / export CSV-XLSX (moteur repris, entités neuves)       ← OrthoSync
│  ├─ emails/      gabarits React Email (facture, ticket, relance, suivi commande) ← nouveau (OrfèSync les avait dans auth)
│  ├─ pdf/         gabarits PDF (facture, bon de dépôt, certificat, livre de police, étiquettes) ← nouveau
│  ├─ metals/      titres, conversions, cours, fonte, perte au feu, valorisation   ← NOUVEAU, TS pur
│  ├─ stock/       journal des mouvements, emplacements, calcul des stocks        ← NOUVEAU, TS pur
│  ├─ registry/    livre de police chaîné, exports                                ← NOUVEAU, TS pur
│  ├─ consignment/ dépôts, relevés, retours, règlements                          ← NOUVEAU, TS pur
│  └─ finance/     micro-entreprise BIC (ventes / prestations), seuils, URSSAF    ← moteur repris, paramètres refaits
├─ docs/  · CLAUDE.md · turbo.json · pnpm-workspace.yaml · package.json · .env.example
```

Règles :
- `metals`, `stock`, `registry`, `consignment`, `finance`, `sync` = **TypeScript pur, zéro React, zéro DOM**, couverture Vitest ≥ 90 %.
- Les packages métier ne connaissent ni Dexie ni le réseau : ils prennent des données et rendent des données (fonctions pures). Les apps branchent le stockage.
- `apps/admin` n'importe jamais `db-local`, `sync`, `crypto` ni les packages métier.
- `apps/web` importe `ui`, `help`, `metals` (simulateur de prix public éventuel) et lit les publications de vitrine.
- `next.config.ts` : `transpilePackages: ['@orfesync/*']`, `turbopack.root` = racine. `.env.local` racine chargé par les trois apps (comme OrthoSync).
- Scripts : `next dev --turbopack -p 6300|6301|6302`, `next start -p …` idem. Racine : `pnpm dev`, `pnpm dev:web|app|admin`.

## 4. `apps/app` : contraintes local-first (reprises d'OrthoSync §4)

- Écrans `(dashboard)` statiques et client ; **pas de segment dynamique pour les données locales** : `/pieces/fiche?id=…`. Chaque route est précachable → navigation hors ligne.
- Seules routes dynamiques : `/api/*` et le portail public `/depot/[jeton]` (servi par le Worker, jamais précaché).
- Service Worker : précache des pages, `NetworkFirst` (2 s) pour la navigation, `NetworkOnly` pour `/api/*`.
- `navigator.storage.persist()` à la première ouverture ; iOS : écran « Installez OrfèSync sur l'écran d'accueil » si non installé.
- `middleware.ts` : vérification légère du cookie de session.
- Droit d'accès hors ligne : jeton **Ed25519** signé (`/api/entitlement`), clé publique embarquée, validité = fin de période + 7 j. Expiré → lecture seule + export.

## 5. Données : lieux, synchro, publications

### 5.1 Copie locale

Dexie, base `orfesync`. Chaque enregistrement : `id` UUIDv7, `hlc` (horloge logique hybride `{ms}-{compteur}-{deviceId}`), `deletedAt` (tombstone), `deviceId`. Schéma : `3_DB_SCHEMA.md`.

Par défaut les champs sont **en clair** dans IndexedDB (pas de données de santé ; le support peut aider à restaurer). Option « Chiffrer mes données sur l'appareil » : on reprend le coffre d'OrthoSync (`packages/crypto` : phrase secrète Argon2id, DEK, kit de secours PDF, déverrouillage rapide). L'option chiffre aussi les sauvegardes envoyées.

### 5.2 Moteur de synchro (`packages/sync`)

On reprend le modèle **« un fichier par appareil »** d'OrthoSync (`lib/sync/client.ts`, `remote.ts`), qui marche sur toutes les cibles avec 4 opérations (lister, lire, écrire, supprimer) :

```
OrfèSync/  (ou users/{userId}/ sur R2)
  atelier.json                              identité de l'atelier + format + (option) enveloppe de chiffrement
  appareil-{deviceId}.orfe                  instantané complet de chaque appareil (un seul écrivain par fichier)
  historique-{AAAA-MM-JJ}-{deviceId}.orfe   une copie par jour et par appareil, 30 jours
```

- Format `.orfe` : `magic "ORFE" | version | flags (gzip, chiffré) | header JSON authentifié | corps (gzip JSON, AES-GCM si chiffré)`. Repris de `.osync`, chiffrement facultatif.
- `syncNow()` : pull des fichiers des autres appareils modifiés → **fusion** → push si `maxHlc` local a avancé. Déclencheurs : démarrage, 15 s après une modification, retour au premier plan, toutes les 2 min, bouton.
- **Fusion** : LWW par enregistrement (HLC), avec trois exceptions métier qui rendent la synchro sûre :
  1. **Mouvements et écritures du livre de police** : immuables, ajout seul → fusion = union par `id`. Jamais de conflit.
  2. **Documents émis** (facture, avoir, bon de dépôt) : figés ; une version émise gagne toujours sur un brouillon.
  3. **Numérotation** : une série par appareil (`F-A-2026-0001` sur l'ordinateur, `F-B-…` sur le téléphone) pour qu'aucun numéro ne soit émis deux fois hors ligne. Continuité garantie par série. *À faire valider par l'experte-comptable.*
- Cibles (`SyncBackend`) :

| Cible | Implémentation | Reprise |
|---|---|---|
| Cloud OrfèSync (défaut) | `/api/storage/presign` → PUT/GET présignés sur R2, préfixe `users/{userId}/` forcé côté serveur | OrthoSync §6.5 |
| Google Drive | OAuth `drive.file`, refresh token chiffré (`DRIVE_TOKEN_KEY`) en base, fichiers navigateur → API Google | OrthoSync §6 quater |
| OneDrive | OAuth `Files.ReadWrite.AppFolder`, idem | OrthoSync |
| Nextcloud | Login Flow v2, relais anti-SSRF `/api/nextcloud` | OrthoSync |
| Sur cet appareil | aucun envoi ; export / import manuel `.orfe` ; rappel hebdomadaire | OrthoSync « fichier » |

- Rétention Cloud : cron quotidien (30 derniers + 1/jour sur 30 j + 1/mois sur 12 mois).

### 5.3 Photos

Les photos (pièces, modèles, matière cliente, commandes) sont redimensionnées sur l'appareil (WebP, 1600 px max + vignette 320 px), stockées dans Dexie (`blobs`) et synchronisées comme fichiers adressés par contenu (`photos/{sha256}.webp`) sur la même cible. Un **modèle** n'a qu'**une** photo (le reconnaître, pas le vendre : galerie et descriptions restent sur la boutique en ligne) ; l'import d'un catalogue de boutique reprend la première image du produit (docs/11_ESHOP.md §3). Pièces, matière cliente, commandes et achats gardent plusieurs photos (preuve, traçabilité). Une photo **publiée** (vitrine, portail) est copiée à part dans `photos/{userId}/pub/…` sur R2, lisible publiquement, et retirée avec la publication.

### 5.4 Publications (seule donnée métier côté serveur)

| Publication | Contenu envoyé | Lu par | Retrait |
|---|---|---|---|
| Vitrine `/a/[atelier]` | Modèles choisis (nom, photo, prix public, collection), points de vente actifs, coordonnées choisies | Public (apps/web, ISR) | Un clic, ou désactivation de Ma vitrine |
| Portail dépôt `/depot/[jeton]` | Liste des pièces du dépôt (réf., photo, désignation, prix public), statut déclaré | La boutique (jeton 256 bits, sans compte) | Clôture du dépôt, ou un clic ; expiration à l'échéance + 60 j |
| Facture envoyée | PDF + métadonnées minimales (n°, montant, échéance) pour le lien « voir / payer » | Le destinataire | 1 an, ou un clic |

Retour du portail : la déclaration de vente par la boutique crée un **événement** `portal_event` côté serveur ; l'app le récupère à la synchro et en fait un mouvement local (l'app reste source de vérité). Table `publication` : `3_DB_SCHEMA.md` §4.

### 5.5 Alternative écartée (à confirmer)

Tout dans Postgres côté serveur + copie automatique vers le Drive. Plus simple à coder, mais on perd l'usage hors ligne (salons, caisse) et l'argument « chez vous ». **Recommandation : rester local-first**, le moteur existe déjà et le journal immuable rend la fusion triviale.

## 6. Serveur (`apps/app/app/api`)

| Route | Rôle | Reprise |
|---|---|---|
| `/api/auth/[...all]` | Better Auth | OrthoSync |
| `/api/entitlement` | Jeton d'accès signé | OrthoSync |
| `/api/billing/*`, `/api/stripe/webhook` | Checkout, portail, `syncCustomer` | OrthoSync (`19_ABONNEMENT`) |
| `/api/storage/presign` | Sauvegardes R2 | OrthoSync |
| `/api/drive/*`, `/api/onedrive/*`, `/api/nextcloud` | Stockages en ligne | OrthoSync |
| `/api/support/*`, `/api/announcements`, `/api/push/*` | Support, annonces, notifications | OrthoSync |
| `/api/publications` | Créer / mettre à jour / retirer une publication | nouveau |
| `/api/portal/[jeton]` | Lecture du dépôt + déclaration de vente par la boutique (rate-limit, Turnstile invisible) | nouveau |
| `/api/mail/send` | Envoi d'une facture, d'un ticket, d'un suivi de commande (Resend, PDF joint) | nouveau |
| `/api/metals/price` | Cours or / argent du jour (cache Postgres 24 h) | nouveau |
| `/api/cron/daily`, `/api/cron/hourly` | Essais, rétention, cours, relances, expiration des publications | OrthoSync + ajouts |

Better Auth : cookies cross-subdomain `orfesync.fr` (app/web), cookies host-only séparés pour l'admin (`cookiePrefix: "ofadm"`), inscription sur invitation **ou** inscription libre avec essai (décision Léo, §9).

## 7. Environnements & déploiement

| Env | Web | App | Admin | Neon | Stripe |
|---|---|---|---|---|---|
| local | localhost:**6300** | localhost:**6301** | localhost:**6302** | branche `dev` | test |
| production | orfesync.fr | app.orfesync.fr | management.orfesync.fr | `main` | live (compte dédié conseillé) |

- 3 Workers : `orfesync-web`, `orfesync-app`, `orfesync-admin` ; `pnpm run deploy` (Turborepo) ; secrets via `scripts/cf-secrets.mjs <app>` (repris).
- Cron Triggers sur `orfesync-app` (`custom-worker.mjs`).
- CI : lint → typecheck → Vitest → build → Playwright.

## 8. Sécurité

- En-têtes repris d'OrthoSync (CSP avec nonce, HSTS, nosniff, COOP). `connect-src` ajoute R2, Google, Graph, API de cours.
- Portail boutique : jeton opaque 256 bits, révocable, aucune donnée client (B2C) jamais publiée, aucun prix d'achat ni coût de revient.
- Livre de police : contient des **identités de particuliers** (vendeurs de vieux bijoux) → données personnelles RGPD : jamais publiées, chiffrement local recommandé à l'activation du module, durée de conservation 6 ans puis purge proposée.
- Logs Workers : `invocation_logs: false`, aucun contenu métier.

## 9. Décisions (2026-12-09)

Léo a validé les docs et demandé de lancer toutes les phases « s'il n'y a plus de questions » : les recommandations ci-dessous sont retenues par défaut, révisables.

1. **Local-first** (copie locale + synchro), pas de tout-serveur.
2. **Inscription libre** avec essai (durée réglée dans l'admin) ; l'invitation reste possible depuis l'admin.
3. **Séries de numérotation par appareil** (factures, livre de police) ; à faire valider par l'experte-comptable.
4. Cours des métaux : fournisseur configurable (`METAL_PRICE_API_KEY`), saisie manuelle du cours en repli ; tant qu'aucun fournisseur n'est branché, le cours est saisi à la main (Réglages › Mes prix › Cours des métaux, `workshop.manualPrices`). Entre les deux, **le plus récent l'emporte, la saisie à date égale** ; « Revenir au cours automatique » efface la saisie (voir `4_UI_UX.md` §5.9).
5. Bucket R2 : **`orfesync-public`** (photos publiées et sauvegardes, sous des préfixes distincts).
6. Secrets dupliqués d'OrthoSync dans `.env.local` : tolérés en dev, Léo les régénère avant la mise en ligne.
7. **Pas de coffre chiffré en v1** : une base locale par compte (`orfesync_{userId}`), ouverte dès la connexion ; hors ligne, la dernière base ouverte sur l'appareil. Chiffrement facultatif reporté (le paquet `crypto` d'OrthoSync n'est pas repris).
8. **Cloud OrfèSync** : les fichiers de synchro transitent par l'API de l'app (`/api/storage`, préfixe `users/{id}/sauvegardes/` imposé côté serveur) plutôt que par des URL présignées : le serveur garde la main sur les noms de fichiers autorisés.
9. **Fonte** : `melt_in` (atelier → hors stock) par entrée et `melt_out` (hors stock → atelier) pour le lingot ; la perte au feu reste sur le lot (voir `3_DB_SCHEMA.md` §2.4).
10. **Notifications serveur réduites** aux e-mails de sécurité et d'abonnement ; pas de push ni de préférences en v1. Les rappels du quotidien sont dans « Ma journée ». Un signal de vie de la synchro (`device_heartbeat`) aide le support.
11. **Vitrine** : contrat de contenu partagé app ↔ site dans `packages/db-server/src/showcase.ts` ; photos publiées réduites dans le contenu en attendant la copie publique sur R2.
12. **Atelier d'exemple** (demande de Léo, 2026-12-09) : « Ouvrir l'atelier d'exemple » (configuration guidée, étape 1, et Réglages → Import & export) bascule l'app sur une base locale séparée `orfesync_demo_{compte}`, remplie d'un atelier fictif (« Atelier des Lices ») par les fonctions métier. Rien n'en sort : synchro, e-mails, portail et vitrine coupés. Bandeau permanent, « Quitter » rouvre la vraie base, « Recommencer » efface la seule base d'exemple. Les vraies données (journal, livre de police immuables) ne reçoivent jamais de données fictives.
