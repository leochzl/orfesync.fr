# OrfèSync — Site & boutique (plateforme multi-sites, thèmes, Stripe, domaines)

> Version 0.1 — 2026-12-18 · Demandé par Léo le 2026-12-18 (« un mini-Squarespace relié à OrfèSync ; analyse, planifie et développe selon tes recommandations »). Complète `16_SITE_CONNECTE.md` (page de vente) et `11_ESHOP.md` (boutiques existantes).
> Statut : **V1 en cours de développement, à tester avec l'atelier pilote**. Rien n'est en ligne tant que Léo n'a pas déployé `apps/sites` et branché le DNS.

## 1. Principe

- **OrfèSync ne dépend jamais du site.** L'app reste complète sans site ; le site OrfèSync n'est qu'une **source de commandes** de plus, au même rang qu'un fichier Squarespace ou Shopify (`11_ESHOP.md`).
- **Une seule app de rendu**, `apps/sites`, sert **tous** les sites : elle lit le nom de domaine, retrouve l'atelier, son **thème** et son **contenu publié**, et affiche. Un thème = un dossier de composants (`apps/sites/src/themes/{id}/`) ; il ne fait **que** de l'affichage. Panier, paiement, stock, e-mails, pages légales : dans le **cœur** (`apps/sites/src/core/`), écrit une fois pour tous.
- **Aucune logique propre à un atelier dans la plateforme** : un besoin d'atelier pilote devient une fonction générique.
- **Ce que la créatrice touche est dans l'app** (« Mon site ») ; les visiteuses ne voient que le site.

## 2. Offre

| Offre | Contenu | Prix (Stripe, `stripe:setup`) |
|---|---|---|
| `app` | l'app seule | 9 €/mois · 90 €/an (`orfesync_monthly`, `orfesync_yearly`) |
| `site` | l'app + site & boutique OrfèSync | **19 €/mois · 190 €/an** (`orfesync_site_monthly`, `orfesync_site_yearly`) — demandé par Léo le 2026-12-18 |

- Stripe : deux produits (`metadata.offer` = `app` / `site`), le portail client exigeant des intervalles uniques par produit ; `stripe:setup` déplace les prix au besoin (`transfer_lookup_key`, ancien prix archivé).
- L'offre est portée par `entitlement.offer` (`app` par défaut), déduite du prix de l'abonnement Stripe (lookup key contenant `site`). Un admin peut la poser à la main (compte offert, atelier pilote).
- Page publique alignée le 2026-12-21 (`apps/web/src/site-offers.ts`) : boutique connectée comprise dans les 9 € (API ou export), site & boutique OrfèSync 19 €.
- Création sur mesure (thème dédié) : sur devis, hors abonnement.
- Frais Stripe de la boutique : payés par l'atelier sur son propre compte Stripe ; OrfèSync ne prélève **aucune commission**.

## 3. Adresses

- **Sous-domaine permanent** : `{slug}.orfesync.fr`, choisi à l'activation, **jamais supprimable** (il reste servi même avec un domaine personnalisé, en redirection 301 vers le domaine principal). Changement de slug : par le support seulement.
- Slug : `^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$`, unique (table `site`), hors liste réservée (`app`, `www`, `management`, `admin`, `api`, `mail`, `sites`, `domains`, `static`, `cdn`, `blog`, `aide`, `help`, `support`, `status`, `docs`, `orfesync`…). Vérification en direct pendant la saisie (`GET /api/site/slug?s=`).
- **Domaine personnalisé (facultatif)** : la créatrice saisit `www.sondomaine.fr`, OrfèSync affiche l'enregistrement DNS à poser (CNAME vers `domains.orfesync.fr`), vérifie (DNS public via DNS-over-HTTPS) et, si Cloudflare for SaaS est configuré (`CF_API_TOKEN`, `CF_ZONE_ID`), crée le nom d'hôte personnalisé et suit le certificat. Plusieurs domaines possibles ; **un domaine principal** (le sous-domaine par défaut) ; les autres redirigent vers lui.
- Domaine nu (`sondomaine.fr`) : CNAME impossible chez la plupart des registrars → conseil « redirigez `sondomaine.fr` vers `www.sondomaine.fr` chez votre registrar ».
- Déploiement (Léo) : Worker `orfesync-sites`, route `*.orfesync.fr/*` + nom de secours `domains.orfesync.fr` (fallback origin Cloudflare for SaaS). Les Workers `app`, `management` et le site gardent leurs routes exactes (plus spécifiques).

## 4. Activation (« Mon site » dans l'app)

Écran **Mon site** (menu, visible seulement avec l'offre `site`). Sans l'offre : Réglages › Abonnement propose « Passer à l'offre Site & boutique » (Stripe Checkout ; abonnement en cours → portail Stripe, changement de formule).

Liste de mise en route, chaque étape repliable, état visible (fait / à faire / facultatif) :

1. **Adresse** — slug (vérifié en direct), domaine personnalisé (facultatif, §3).
2. **Contenu** — « Reprendre le contenu de mon site actuel » (adresse Squarespace : textes et images de l'accueil, à propos, contact, logo) ; puis textes modifiables : accroche, présentation, à propos, contact, réseaux ; logo, photos du héros (galerie des modèles ou import).
3. **Catalogue** — les modèles marqués « En ligne » (`Model.online`, déjà existant), collections, catégories. Bouton **Publier le catalogue** (photos copiées sur le stockage public, comme l'export Squarespace).
4. **Paiement** — « Connecter Stripe » (compte Stripe **de l'atelier**, Stripe Connect, tableau de bord Stripe complet ; l'argent va directement sur son compte). État : non connecté / informations à compléter / **paiements actifs**.
5. **Livraison** — modes proposés (nom, prix, délai, livraison offerte dès X €, retrait à l'atelier), pays desservis (France par défaut).
6. **Informations légales** — raison sociale, statut, SIRET, adresse, e-mail, TVA (franchise ou non), médiateur de la consommation, hébergeur (pré-rempli). Alimente CGV, mentions légales, confidentialité, livraison & retours (**textes types à faire relire**, jamais « conformes »).
7. **Mise en ligne** — possible seulement si : paiement **actif**, informations légales complètes, ≥ 1 produit publié. Avant : **aperçu privé** (lien avec jeton, `noindex`). Après : « Mettre hors ligne » (page « Boutique fermée temporairement »).

Écran (`apps/app/src/features/site/`) : une page par section, reliées au groupe **Mon site** du menu (le 2026-12-19, à la demande de Léo : « l'artisan paie plus pour le site, ça mérite un groupe ») :

| Menu | Adresse | Contenu |
|---|---|---|
| Vue d'ensemble | `/site` | avant la mise en ligne : la liste ci-dessus ; ensuite : à expédier, ventes du mois (et mois précédent), produits en ligne (« à republier » si des modèles ont changé), état des paiements, dernières commandes, raccourcis (produits, pages, livraison, paiement, légal, adresse), mise en route repliée (mise hors ligne) |
| Commandes | `/site/commandes` | « À régler », « Retour de pièce à enregistrer », « À expédier », expédiées ; badge du menu = à expédier + à régler |
| — | `/site/produits` | publication du catalogue (ouverte depuis la vue d'ensemble ; les produits se gèrent dans Modèles : `13_ERGONOMIE.md` §9) |
| Pages & photos | `/site/contenu` | contenu du site (reprise d'un site existant, marque, accueil, à propos, contact, réseaux, référencement) |
| — | `/site/reglages` | paiement, livraison, informations légales, e-mails, domaines (bouton « Réglages » de la vue d'ensemble ; ancres `#paiement`, `#livraison`, `#legal`, `#domaines`) |

Les anciens liens `/site?onglet=…` redirigent vers la page de la section. Les commandes payées sont intégrées par la coque de l'app (ouverture, retour du réseau, après chaque synchro). Logos : PNG/WebP envoyés tels quels (transparence) ; photos en JPEG.

**Ma journée** (offre `site`) : « À faire » reçoit les commandes du site à régler (urgent), à expédier, et « Republier le catalogue » ; une carte **Mon site** résume l'état (en préparation : étapes restantes ; en ligne : à expédier, ventes du mois, produits en ligne).

**Menu resserré** (même date, pour toutes et tous ; organisation complète : `13_ERGONOMIE.md` §9) : Fontes passe sous Matières (bouton « Fontes », action rapide « Fondre » dans Ma journée), Fournisseurs sous Achats (bouton « Fournisseurs ») ; les deux restent dans ⌘K et allument l'entrée de leur parent. « Commandes » (atelier) devient **Sur mesure**, pour ne pas la confondre avec les commandes du site. La **Caisse** (vente au comptoir de l'atelier, aussi utilisée en salon) sort de Salons et ouvre le groupe Ventes, visible même si le module Salons est masqué : pour un atelier ouvert au public, c'est le geste du quotidien. Caisse, site, dépôts et factures vendent le même stock (Pièces & stock). Avec l'offre `site` : « Ma vitrine » disparaît (le site la remplace) et la boutique externe (Squarespace…) passe dans le groupe Mon site sous « Ancienne boutique », tant qu'elle est activée.

Rien de tout ça n'apparaît sans l'offre `site` (règle d'ergonomie : pas d'entrée grisée, pas de cadenas ; au plus une ligne dans Réglages › Abonnement).

## 5. Données publiées (serveur)

L'app reste source de vérité ; le serveur ne reçoit **que ce que la créatrice publie** (`2_ARCHITECTURE.md` §5.4).

- `site` : `userId` (unique), `slug` (unique, permanent), `theme`, `status` (`draft` | `live` | `paused`), `primaryHost`, `previewToken`, `content` (document du site, JSON versionné), `catalog` (catalogue publié), `settings` (livraison, légal, e-mails), `stripeAccountId`, `stripeChargesEnabled`, `publishedAt`, `catalogPublishedAt`, `liveAt`.
- `site_domain` : `hostname` (unique), `siteId`, `status` (`pending_dns` | `pending_ssl` | `active` | `error`), `cfHostnameId`, `lastCheckAt`, `error`.
- `site_order` : commande de la boutique (§6).
- Contrat des documents publiés : `packages/site-kit` (TypeScript pur, testé) — `SiteContent`, `SiteCatalog`, `SiteSettings`, calculs (panier, port, disponibilité), textes légaux types, lecture d'un site Squarespace.

Catalogue publié : par modèle « En ligne » : id, slug (repris de la boutique précédente si connu → **mêmes adresses** `/shop/p/{slug}`, pas de redirection à écrire), nom, collection, catégorie, description, photos (adresses publiques), déclinaisons (id, libellé, taille, prix public, **quantité disponible** à l'atelier au moment de la publication), métal et titre, poids de métal indicatif, mention « pièce unique » ou « série de N ». Jamais : prix pro, coûts, références internes de pièces, clientes.

## 6. Commandes et stock

**Disponibilité en ligne** (le serveur fait foi pour le site) : `dispo(variante) = publié(variante) − Σ quantités des commandes payées ou en cours de paiement (non expirées) non encore intégrées à un catalogue publié après leur prise en compte par l'app`.

1. **Panier** (navigateur) → **Commander** : le serveur revérifie prix et disponibilité, crée `site_order` en `pending` (réservation **30 min**, **sans numéro**), puis une session **Stripe Checkout** sur le compte de l'atelier (paiement direct, `locale: fr`, adresse de livraison, téléphone, mode de livraison choisi avant). Rien de disponible → message « Cette pièce vient de partir ». Échec à cette étape (pièce partie entre-temps, Stripe indisponible) → `expired`, jamais montrée à l'atelier.
2. **Retour depuis Stripe sans payer** (flèche « retour » du Checkout) : `cancel_url` = `/panier?annule={id}` → le panier appelle `POST /api/checkout/cancel` : la session Stripe est fermée (un onglet resté ouvert ne peut plus payer) et la commande passe en `expired` : pièces libérées tout de suite, la cliente peut repasser commande sans se bloquer elle-même. Session déjà payée ou terminée : rien ne change, le webhook fait foi.
3. Webhook Connect `checkout.session.completed` → `paid` (+ `paidAt`, **numéro de commande**, total, adresse) ; e-mail de confirmation à la cliente (au nom de l'atelier, `reply-to` = atelier) ; e-mail « Nouvelle commande » à l'atelier. `checkout.session.expired` → `expired` (réservation levée).
4. **L'app récupère** les commandes payées à la synchro (`GET /api/site/orders?pending=1`) et les transforme en **ventes** par le même chemin que l'import (`recordPosSale` avec `eshop.ref = n° de commande`) : ticket, sortie de stock (pièces disponibles de la déclinaison), livre de police, fiche cliente (retrouvée par e-mail, sinon créée). Puis `POST /api/site/orders/consume`. Republication automatique du catalogue (nouvelle disponibilité).
5. **Conflit** (pièce vendue entre-temps au salon, hors connexion) : la commande est intégrée **sans pièce** et marquée **« À régler »** dans l'app avec trois choix : autre pièce de la même déclinaison, fabriquer (commande atelier), rembourser (lien vers le tableau de bord Stripe). Jamais de remboursement automatique.
6. **Expédition** : liste **À expédier** dans l'app (toutes les commandes en ligne payées non expédiées) → « Marquer expédiée » (transporteur, numéro de suivi facultatif) → `shipped` + e-mail à la cliente avec le lien de suivi. Étiquettes transporteur : V2 (agrégateur), hors V1.
7. Numéro de commande : `{n}` croissant par site, à partir de 1001, **attribué au paiement** (webhook) : les paniers abandonnés ne laissent pas de trou. Page `/commande/merci?s={CHECKOUT_SESSION_ID}` : affiche le numéro s'il est déjà posé (sinon il est dans l'e-mail). Commandes jamais payées (`pending`, `expired`) : supprimées par le cron après 7 jours ; `cancelled` = commande payée puis annulée.

## 7. Thèmes

- Contrat (`site-kit`) : un thème reçoit `{ site, content, catalog, page }` et rend la page ; il déclare ses **blocs** (héros, texte, image et texte, grille de produits, citation, galerie, appel à l'action) et ses jetons (couleurs, polices).
- Routes communes (servies par le cœur, mises en page par le thème) : `/` · `/shop` · `/shop/{categorie}` · `/shop/p/{slug}` · `/collections/{slug}` · `/a-propos` · `/contact` · `/panier` · `/commande/merci` · `/livraison-retours` · `/cgv` · `/mentions-legales` · `/confidentialite` · `/archives` (collections épuisées, sans achat) · `sitemap.xml` · `robots.txt`. Ce sont les adresses d'un site Squarespace par défaut : une migration ne casse pas le référencement.
- **Thème `capobianco`** (premier thème, thème par défaut jusqu'à ce que Léo en fasse un autre) : repris de la direction artistique d'ateliercapobianco.com — noir / blanc / crème, sections noires pleine largeur, sérif Garamond pour le texte, grotesque en capitales pour la navigation, photographie plein cadre. **Polices libres équivalentes** (les polices du site actuel sont sous licence Adobe via Squarespace, et Carioca Grotesk sous licence propre) ; la créatrice peut fournir **ses propres fichiers de police** (contenu du site, stockage public) si sa licence le permet.
- Logo, photos et textes ne sont **jamais** dans le thème : ils sont dans le contenu de chaque atelier. Le thème par défaut ne montre donc jamais Capobianco à un autre atelier.

## 8. Sécurité, RGPD

- Session Stripe et prix calculés **côté serveur** uniquement ; webhook signé (`STRIPE_CONNECT_WEBHOOK_SECRET`), idempotent.
- Données clientes (nom, adresse, e-mail, téléphone) : en base serveur le temps de l'intégration par l'app + **90 jours** (suivi d'expédition), puis anonymisées (cron). Base légale : exécution du contrat ; page confidentialité générée.
- **Pièce épuisée** (fiche produit) : bouton « Demander une fabrication » → fenêtre (nom, e-mail, message prérempli, modifiable) → e-mail « Demande de fabrication : {pièce} » à l'atelier avec le lien de la pièce, `reply_to` = visiteuse ; même route, mêmes protections que le contact, rien de stocké. Pas sur une collection archivée.
- Formulaire de contact : pot de miel + limitation (5/h/IP) ; e-mail à l'atelier, rien de stocké.
- Aperçu privé : jeton 256 bits, `noindex`. Site `paused` : 503 + page d'attente.

## 9. Variables d'environnement

Comptes connectés créés en **Accounts v2** (`v2.core.accounts`, `dashboard: full`, configuration `merchant`, frais et pertes `stripe`) : Stripe refuse la création v1 aux nouvelles plateformes ; l'état reste lu par `accounts.retrieve` (v1, compatible). Dev : `pnpm --filter @orfesync/app stripe:listen` (Stripe CLI, clé `sk_test` de `.env.local`) relaie `/api/stripe/webhook` et `/api/stripe/connect-webhook` ; son secret est dans `STRIPE_WEBHOOK_SECRET` et `STRIPE_CONNECT_WEBHOOK_SECRET`.

`STRIPE_CONNECT_WEBHOOK_SECRET`, `SITES_ROOT_DOMAIN` (`orfesync.fr`), `NEXT_PUBLIC_SITES_URL` (dev : `http://{slug}.localhost:6303`), `CF_API_TOKEN` + `CF_ZONE_ID` (facultatifs : domaines personnalisés automatiques), `SITES_CNAME_TARGET` (`domains.orfesync.fr`). Port de `apps/sites` en dev : **6303**.

## 10. Hors V1 (suite)

Points connus de la V1 : frais de port encaissés **non enregistrés** dans la vente (`recordPosSale` n'a pas de ligne de port : recettes = pièces seules, à corriger avec l'experte-comptable) ; une pièce de **série** vendue compte comme sortie entière (comportement existant de l'app) : le site affiche alors moins de stock qu'il n'en reste, jamais plus.


Étiquettes transporteur (Boxtal / Sendcloud, QR sans impression, PDF A4 ou thermique), éditeur visuel par blocs avec aperçu en direct, codes promo, cartes cadeaux, avis, newsletter, multi-langue, retours en ligne, notification push « Nouvelle commande ».

## 11. Atelier pilote

Compte de Léo (rôle admin) : offre `site` posée à la main, site `capobianco` (`capobianco.orfesync.fr`), thème `capobianco`, contenu et catalogue repris d'ateliercapobianco.com par le script `apps/app/scripts/site-seed.mjs` (aperçu immédiat) ; ensuite l'app publie son propre catalogue (modèles « En ligne »), qui remplace la reprise. Nom de l'atelier dans l'app (« Atelier Chichi » → Capobianco) : dans les données locales de l'appareil, à changer dans Réglages › Atelier (rien côté serveur).

## 12. API (contrat)

Types : `@orfesync/site-kit`. Accès base : `@orfesync/db-server/site`. Toutes les routes `apps/app` exigent la session (cookie) sauf webhook ; celles qui modifient exigent l'offre `site` (403 `{ error: 'offer' }` sinon).

**apps/app (`/api/site/*`)**

| Méthode | Route | Corps → réponse |
|---|---|---|
| GET | `/api/site` | → `{ offer, site: MySite \| null }` (voir ci-dessous) |
| POST | `/api/site` | `{ slug, name }` → `{ site: MySite }` (crée ; 409 si adresse prise) |
| PATCH | `/api/site` | `{ content?, settings?, theme? }` → `{ site: MySite }` (contenu publié aussitôt, assaini) |
| GET | `/api/site/slug?s=` | → `{ ok: true } \| { ok: false, reason, message }` (`taken` compris) |
| POST | `/api/site/catalog` | `{ catalog: SiteCatalog }` → `{ ok, products, publishedAt }` |
| POST | `/api/site/import` | `{ url }` → `{ content: SiteContent, catalogUrl?: string }` (reprise d'un site Squarespace, images sur leur CDN d'origine) |
| POST | `/api/site/stripe/connect` | → `{ url }` (création du compte Stripe de l'atelier si besoin + lien d'activation) |
| GET | `/api/site/stripe/status` | → `{ connected, chargesEnabled, detailsSubmitted }` (relu chez Stripe) |
| POST | `/api/site/domains` | `{ hostname }` → `{ domain }` |
| POST | `/api/site/domains/check` | `{ hostname }` → `{ domain }` (DNS + certificat) |
| DELETE | `/api/site/domains?hostname=` | → `{ ok }` |
| POST | `/api/site/domains/primary` | `{ hostname \| null }` → `{ site }` |
| POST | `/api/site/status` | `{ status: 'live' \| 'paused' \| 'draft' }` → `{ site }` ou 409 `{ blockers }` |
| GET | `/api/site/orders?pending=1` | → `{ orders: SiteOrder[] }` (payées non intégrées ; sans `pending` : les 200 dernières) |
| POST | `/api/site/orders/consume` | `{ ids }` → `{ ok }` |
| POST | `/api/site/orders/ship` | `{ id, carrier?, tracking? }` → `{ order }` (+ e-mail à la cliente) |
| POST | `/api/stripe/connect-webhook` | Stripe (comptes connectés) : `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `account.updated` |

`MySite` = `{ id, slug, theme, status, primaryHost, urls: { subdomain, primary, preview }, content, settings, catalog: { publishedAt, source, products } \| null, contentPublishedAt, liveAt, stripe: { connected, chargesEnabled, detailsSubmitted }, domains: { hostname, status, records, error }[], blockers: GoLiveBlocker[] }`.

**apps/sites** : `POST /api/cart` `{ lines, methodId?, country? }` → `{ totals, options, avail }` ; `POST /api/checkout` `{ lines, methodId, email? }` → `{ url }` (Stripe Checkout sur le compte de l'atelier, commande `pending` 30 min) ; `POST /api/contact` `{ name, email, message, website, product?, variant? }` → `{ ok }` (`product` = slug : demande de fabrication, nom et lien de la pièce repris du catalogue publié).

## 13. Catégories & collections (2026-12-26)

Demandé par Léo le 2026-12-26 : sans boutique externe, rien ne permettait de gérer le rangement du site (catégories figées dans le code, collection en texte libre).

- **Où** : `/modeles/categories`, deux onglets. **Pas d'entrée de menu** (menu déjà chargé) : bouton dans l'en-tête de Modèles (icône seule au téléphone), lien dans Produits du site, ⌘K. L'écran allume « Modèles ».
- **Catégorie** = type de bijou (une par modèle). Les neuf fournies se renomment, se désactivent, se suppriment et se remettent ; l'atelier ajoute les siennes. **Collection** = série ou saison (une au plus par modèle), reliée par son nom ; celles déjà saisies ou importées apparaissent toutes seules, sans doublon de casse ni d'accent.
- **Actions** : créer, modifier, monter / descendre (ordre du site), activer / désactiver, supprimer (« Annuler » 8 s). Supprimer ne supprime **aucun modèle** : ils passent dans la catégorie choisie, ou dans une autre collection (ou aucune).
- **Désactivée** : plus proposée dans les fiches, absente du site ; ses modèles restent en vente dans « Tout ».
- **Collection passée** : page Archives du site, ses pièces ne s'achètent plus en ligne (contrôlé aussi au paiement).
- **Présentation** : catégorie = nom au pluriel (menu) ; collection = description et photo (à défaut, celle de son premier modèle).
- **Adresse** (`/shop/{…}`, `/collections/{…}`) : gardée quand on renomme ; modifiable, avec avertissement ; unique.
- Seules celles qui ont un produit publié paraissent sur le site. Tout changement demande une **republication** (bandeau « Catégories ou collections modifiées », Ma journée, vue d'ensemble).
- **Rangement groupé** : Modèles, cocher, « Ranger » (iPad et ordinateur).
- Noms de l'atelier repris dans l'import / export du catalogue, l'export boutique, la vitrine et le catalogue de dépôt.
- Données : table locale synchronisée `catalogGroups` (`3_DB_SCHEMA.md` §2.5), règles dans `apps/app/src/lib/domain/catalog-groups.ts`.
