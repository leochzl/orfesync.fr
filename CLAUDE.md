# OrfèSync — repères pour Claude

Logiciel d'atelier pour créatrices et créateurs de bijoux (France) : matière, fabrication, confiés, ventes, livre de police et compta, 9 €/mois. Premier client et terrain de test : **Atelier Capobianco** (Juliette Moutte, Marseille).
Monorepo pnpm + Turborepo, Next.js 16 : `apps/web` (orfesync.fr, :6300), `apps/app` (PWA local-first + API, app.orfesync.fr, :6301), `apps/admin` (management.orfesync.fr, :6302), `apps/sites` (sites des ateliers, `{slug}.orfesync.fr` et domaines personnalisés, :6303 ; dev `http://{slug}.localhost:6303`), `packages/*` (`@orfesync/*`).
Projet de référence (code repris) : `/Applications/MAMP/htdocs/_SOBO/orthosync.fr`.

## Règles de travail
- **Specs d'abord** : toute fonctionnalité est décrite dans `/docs` et validée par Léo avant le code.
- Docs : `docs/1_PRD.md` → `docs/17_SITE_BOUTIQUE.md` (règles d’écran : `13_ERGONOMIE.md`) ; ordre de travail dans `docs/5_ROADMAP.md` (une phase = un test avec Juliette = un commit).
- **Aucun nom de concurrent** dans l'app, le site ou le code livré.
- **Pas de conseil juridique ou fiscal présenté comme certain** : livre de police, seuils, taux = paramètres datés, à faire valider (bureau de garantie, experte-comptable). Jamais « conforme » sans validation.
- **Le stock ne se saisit jamais** : il se calcule à partir du journal des mouvements (immuable ; correction = contre-mouvement). Idem livre de police (contre-écriture).
- Tout se teste d'abord avec Atelier Capobianco ; l'app reste utilisable par n'importe quel créateur, métaux précieux ou fantaisie.
- Données d'exemple (site, démo, captures) : atelier fictif, jamais Capobianco sans son accord.
- Écriture : « OrfèSync » avec accent dans l'app, le site et les e-mails ; `orfesync` sans accent dans le code, les packages, les domaines, la base, le bucket.
- **Aucun texte ni donnée propre aux orthophonistes** (patient, séance, cabinet, CPAM, NGAP, CRBO…) dans ce dépôt hors `docs/`.

## Technique
- Packages métier `metals`, `stock`, `registry`, `consignment`, `finance`, `sync`, `site-kit` : **TypeScript pur, sans React ni DOM**, tests Vitest ≥ 90 %.
- Unités internes : centimes (entiers), milligrammes (entiers), titres en ‰ (entiers).
- `apps/app` : écrans statiques client, ids en query string (`/pieces/fiche?id=`), pas de segment dynamique pour les données locales.
- Ports imposés : web 6300, app 6301, admin 6302, sites 6303 (`next dev --turbopack -p …` et `next start -p …`).
- `.env.local` à la racine, chargé par les trois apps ; jamais commité. `.env.example` = noms seuls.
- Next.js récent : lire `apps/app/AGENTS.md` (et `node_modules/next/dist/docs/`) avant d'y coder.
- Avant chaque commit : `pnpm typecheck && pnpm test && pnpm build`.

## État (2026-12-09)
- Docs validées par Léo ; décisions par défaut et choix d'implémentation dans `docs/2_ARCHITECTURE.md` §9 (local-first sans coffre, inscription libre, séries par appareil, bucket `orfesync-public`, règle de fonte).
- Phases 1 à 7 codées (un commit par phase) ; rien encore testé avec Juliette ni en navigateur réel (caméra, impression d'étiquettes, scène 3D).
- Stand partagé V1 codé (`docs/14_STAND_PARTAGE.md`) : partenaires sans compte, caisse mixte, étiquettes QR provisoires, relevés, facture de commission, rapprochement bancaire ; non testé en navigateur.
- iPhone (2026-12-14) : rail gauche + poignée à tirer, tableaux en lignes compactes, icône d'écran d'accueil, jusqu'à 10 photos par modèle (import de toutes les images, export Squarespace avec photos via `/api/p/`) ; non testé sur iPhone (`docs/13_ERGONOMIE.md` §8).
- 2026-12-15 : photos optimisées en WebP 1500 px sur l'appareil ; acheteurs des commandes importées → fiches clients ; iPad (colonnes, formulaires en container queries) ; galerie photo iPhone (fiche modèle : photos en tête) ; site : coin photo dans la scène 3D (station 11, moment `photo` en `leave: 'hold'` comme le scan : figé en remontant, remis à zéro hors champ, 2 prises), section boutique avec photos, 3 captures iPhone réelles (`apps/web/public/captures/`, atelier fictif). Non testé sur appareil réel.
- 2026-12-15 : page `/site-internet` (création de site relié à OrfèSync, `docs/16_SITE_CONNECTE.md`) : scène 3D épinglée, offre, synchro, éditeur « en préparation », devis par e-mail (`/api/devis`) ; encart sur l'accueil après la section boutique. API de synchro et éditeur non développés.
- Catalogue de dépôt (2026-12-15, `docs/15_CATALOGUE_DEPOT.md`) : catalogue public `/c/`, page de gestion `/depot/`, e-mail avec logo, photos et QR, e-mail « vente déclarée » à l'atelier, photos CC0 dans la démo ; non testé en navigateur.
- Site & boutique (2026-12-18, `docs/17_SITE_BOUTIQUE.md`) : offre `site` (19 €/mois, `entitlement.offer`, posable dans l'admin), tables `site` / `site_domain` / `site_order`, `packages/site-kit`, API `/api/site/*` + webhook Connect, `apps/sites` (thème `capobianco`, thème par défaut), écran « Mon site » ; compte de Léo en offre `site`, site `capobianco` en brouillon repris d'ateliercapobianco.com (`pnpm --filter @orfesync/app site:seed`). Non déployé, Stripe Connect non testé (à activer sur le compte Stripe). Tarifs alignés le 2026-12-21 : app 9 € (synchro API Shopify/Squarespace ou export comprise), site 19 €.
- 2026-12-26 : **Catégories & collections** (`/modeles/categories`, `docs/17_SITE_BOUTIQUE.md` §13) : table `catalogGroups` (base locale en version 2), rangement, ordre, activation, archives, repris à la publication du site. Vérifié en navigateur sur l'atelier d'exemple, publication réelle non testée.
- Déploiement de test (2026-12-26) : `web`, `app`, `admin` sur `*.leo-chuzel.workers.dev` ; **un push ne déploie pas** (à brancher : Cloudflare Workers Builds). À la main, `.env.local` contient des URL localhost : exporter les URL publiques (`NEXT_PUBLIC_*_URL`, `BETTER_AUTH_URL`) avant `pnpm --filter @orfesync/<app> run deploy`. `sites` jamais déployé.
- Reste ouvert : captures réelles pour le site, textes légaux « [à compléter] », clé Turnstile OrfèSync, relevé bancaire (`bankLines`), e-facture, points à faire valider (bureau de garantie, experte-comptable).
- Secrets de `.env.local` encore partagés avec OrthoSync : toléré en dev, à régénérer avant la mise en ligne (Léo).
