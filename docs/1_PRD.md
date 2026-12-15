# OrfèSync — Product Requirements Document

> Version 0.1 — 2026-12-09 · Source : brief « OrfèSync — Brief projet » (claude.ai, 2026-12-09).
> Statut : **à valider par Léo** avant toute ligne de code.

## 0. En une phrase

OrfèSync est le logiciel d'atelier des créatrices et créateurs de bijoux : matière, fabrication, confiés, ventes, livre de police et compta, pour **9 € par mois**. Argument n° 1 : **« Votre livre de police se remplit tout seul. »**

Premier client et terrain de test : **Atelier Capobianco** (Juliette Moutte, Marseille). Chaque écran se teste d'abord avec elle.

## 1. Cible et positionnement

| Segment | Taille (France) | Ce qui compte pour lui | Module « métaux précieux » |
|---|---|---|---|
| **Cœur** : créateurs en or et argent | quelques milliers | Livre de police, déclaration d'existence, poinçon de maître, fonte, valeur au cours | Activé |
| **Extension** : bijouterie fantaisie | ≈ 14 600 entreprises (baromètre ISM/MAAF 2024) | Stock, confiés, salons, factures | Désactivé |

- Ce n'est **pas** un « CRM pour artisans » général : sa force est de coller au métier.
- Écart avec l'existant : les outils pour petits fabricants (≈ 20 à 80 $/mois, en anglais) n'ont ni fonte, ni livre de police, ni facturation française ; les logiciels de bijouterie avec caisse (78 €/mois et plus) sont trop lourds pour une créatrice seule.
- **Règle absolue** : aucun nom de concurrent dans l'app, le site ou le code livré.

## 2. Offre

| Élément | Valeur |
|---|---|
| Prix | 9 € TTC/mois ou 90 € TTC/an (Stripe, comme OrthoSync) |
| Essai | Gratuit, durée réglable dans l'admin (14 j · 30 j · 3 mois · 6 mois), démarre à la 1re connexion |
| Fin d'essai / impayé | Lecture seule + export, jamais de blocage de l'accès aux données (14 j de grâce en impayé) |
| Pourquoi pas 5 € | Le support ne serait pas rentable |

## 3. Marque

- Nom : **OrfèSync** (retenu le 2026-12-09), de « orfèvre », dans la gamme OrthoSync / AvoSync.
- Écriture : « OrfèSync » **avec accent** dans l'app, le site et les e-mails ; `orfesync` **sans accent** pour domaines, packages (`@orfesync/*`), base, bucket et code.
- Toujours associer « OrfèSync » à « créateurs de bijoux ».
- Domaines : `orfesync.fr` (site), `app.orfesync.fr` (PWA + API), `management.orfesync.fr` (admin), `send.orfesync.fr` (e-mails).

## 4. Le cas pilote : Atelier Capobianco

| Sujet | Réalité de Juliette | Conséquence produit |
|---|---|---|
| Matière | Or et argent uniquement, presque sans pierres | Matières par titre (‰), pierres en option plus tard |
| Approvisionnement | Achète de vieux bijoux (bijoutiers, vide-greniers, Emmaüs, internet, clientes) | Achat à un particulier avec identité, pièce d'identité, pesée, paiement → livre de police |
| Transformation | Refond or et argent séparément au chalumeau, tire fil et jonc, brase | Module Fontes : entrées → lingot/fil/plaque, perte au feu |
| Produits | Colliers, bracelets, bagues, mono-boucles, chaînes de cheville, collabs, porte-clés inox ; 38 € à 390 € | Modèles + déclinaisons (taille, métal, finition) |
| Collections | Saisonnières, modèles déclinés en tailles (« triple lien ») | Collection sur le modèle ; lot de fabrication multi-déclinaisons |
| Canaux | E-shop (probablement Squarespace), salons, Instagram, confiés en bijouteries | Confiés + salons en v1 ; import e-shop en v1.1 |
| Clientes | Apportent leurs bijoux à transformer | Matière cliente pesée, reçu signé, restitution sur facture |

**Grammage** (question ouverte en 2022, tranchée) : chaque déclinaison a un **poids de référence**, mais la consommation réelle se saisit **par lot de fabrication**, d'après la pesée (« 6 triples liens, T52 à T58, 38 g d'argent 925 utilisés »). Refaire un modèle qui marche = relancer un lot.

**Sécurité** : le mail de 2022 contient un mot de passe en clair de l'ancien `capobianco-manager`. À couper s'il est encore en ligne (action Léo, hors code).

## 5. Les modules (v1)

Sidebar groupée comme OrthoSync. Chaque module optionnel est masquable (Réglages › Mes modules).

| Groupe | Module | Ce qu'on y fait | Masquable |
|---|---|---|---|
| Accueil | **Ma journée** | Commandes à avancer, dépôts à échéance, factures à relancer (J+7, J+15, J+30), salon à venir, alerte stock matière, déclaration URSSAF du mois | Non |
| Atelier | **Matières** | Métaux par titre (or 750/585/375, argent 925/999, laiton, inox…), fournitures à l'unité, stock et valeur au cours | Non |
| Atelier | **Achats & récupérations** | Achat fournisseur, achat de vieux bijoux à un particulier, matière confiée par une cliente | Non |
| Atelier | **Fontes** | Lot de fonte : entrées → sortie au titre obtenu, perte au feu calculée | Oui (auto masqué en fantaisie) |
| Atelier | **Fabrication** | Lots : modèle, déclinaisons, quantités, matière pesée, fournitures, temps → coût de revient | Non |
| Catalogue | **Modèles** | Modèles, déclinaisons, poids de référence, nomenclature, photos, prix public / pro | Non |
| Catalogue | **Pièces & stock** | Chaque pièce ou série, emplacement, statut, étiquettes QR | Non |
| Ventes | **Commandes** | Sur-mesure et transformations : devis, acompte, étapes, photos, suivi | Oui |
| Ventes | **Clients** | Particuliers (B2C) et boutiques (B2B), historique, tailles de bague, anniversaires | Non |
| Ventes | **Confiés** | Dépositaires, dépôts, relevés, retours, portail boutique — `7_CONFIES.md` | Oui |
| Ventes | **Salons** | Événements, lot emporté, caisse rapide, inventaire de retour, frais | Oui |
| Ventes | **Factures** | Devis, factures, avoirs, acomptes ; numérotation continue ; e-mail ; paiements | Non |
| Administratif | **Registres** | Livre de police, envois au bureau de garantie, certificats — `6_REGISTRES_LEGAUX.md` | Auto (métaux précieux) |
| Administratif | **Ma compta** | Livre des recettes (ventes / prestations), registre des achats, relevé bancaire, justificatifs, URSSAF, export | Oui |
| Administratif | **Ma vitrine** | Page publique : modèles choisis, points de vente actifs, demande de sur-mesure | Oui |
| — | **Réglages, Aide** | Atelier (SIRET, statut, TVA, poinçon, bureau de garantie), stockage, abonnement, centre d'aide | Non |

## 6. Les dix idées prioritaires (toutes en v1)

1. **Livre de police automatique** — chaque achat, vente, réception ou livraison de métal précieux y entre tout seul ; non modifiable (correction = contre-écriture), chaîné par empreinte, horodaté, export PDF et CSV, conservation 6 ans. Format à faire valider par le bureau de garantie.
2. **Étiquettes QR** — chaque pièce a une petite étiquette (référence, prix) ; inventaire de retour en scannant avec l'appareil photo du téléphone.
3. **Portail boutique** — la boutique dépositaire voit ses pièces et déclare une vente en un clic, sans compte.
4. **Prix calculé au cours du métal** — matière (cours du jour ou prix d'achat) + fournitures + temps × taux horaire + frais → prix pro et public (coefficient réglable). Alerte si le cours monte et qu'un prix devient trop bas.
5. **Matière de la cliente** — pesée à réception, photo, reçu signé, restitution du poids utilisé sur la facture.
6. **Ventes et prestations séparées** — chaque ligne de facture porte sa nature ; la déclaration URSSAF affiche les deux montants à reporter.
7. **Inventaire valorisé** — matière au cours, pièces finies, confiés par boutique (assurance, bilan, vol).
8. **Certificat d'authenticité** — PDF ou carte imprimée : métal, titre, poids, poinçon, origine recyclée, lien vers la vitrine.
9. **Caisse de salon hors ligne** — scanner, encaisser (espèces, carte via son terminal, virement), ticket par e-mail ; stock du salon à jour.
10. **Facturation électronique** — factures B2B aux boutiques via une plateforme agréée (API) : réception obligatoire dès septembre 2026, émission en septembre 2027 pour les micro-entreprises.

**v1.1** : import des commandes e-shop (Squarespace, Shopify, Etsy), photos détourées, déclaration annuelle à la garantie pré-remplie, rappels d'entretien ou d'anniversaire aux clientes.

## 7. Données : « Vos données restent à vous »

L'atelier choisit où vivent ses données (Réglages › Stockage) :

| Lieu | Pour qui | Fonctionnement |
|---|---|---|
| **Google Drive** (recommandé ; + OneDrive, Nextcloud) | La plupart (décidé par Léo le 2026-12-14 : les créatrices ont déjà leurs fichiers et images dans leur Drive) | Tout l'atelier, photos comprises, dans un dossier « OrfèSync » de leur Drive. Bouton « Connecter », proposé en premier à l'accueil |
| **Cloud OrfèSync** | Celles sans Drive ou qui ne veulent rien connecter | Sauvegarde et synchro multi-appareils sur nos serveurs (Cloudflare R2). Rien à configurer. Repli si Drive n'est pas configuré sur le serveur |
| **Sur cet appareil** | Les plus prudentes | Rien ne sort de l'appareil, export manuel du fichier de sauvegarde |

Pas de données de santé : contrairement à OrthoSync, on **peut** envoyer des e-mails (factures, tickets, suivi de commande), publier une vitrine et ouvrir un portail aux boutiques. Ces publications sont les seules données métier côté serveur (`2_ARCHITECTURE.md` §5).

## 8. Exigences transverses

- **Le stock ne se saisit jamais** : il se calcule à partir du journal des mouvements (`3_DB_SCHEMA.md` §2). Corriger une entrée garde le stock juste.
- **Hors ligne** : l'app fonctionne sans réseau (salon, atelier sans Wi-Fi) ; seules les publications et l'envoi d'e-mails attendent le retour du réseau.
- **Téléphone d'abord pour** : scan, caisse de salon, inventaire de retour, pesée en achat. **Ordinateur d'abord pour** : catalogue, factures, compta.
- **Pas de conseil juridique ou fiscal présenté comme certain** : règles (livre de police, seuils, taux) = paramètres datés, à faire valider (bureau de garantie, experte-comptable).
- **Accessibilité** : WCAG 2.2 AA ; cibles tactiles ≥ 44 px ; tout fonctionne au clavier.
- **Données d'exemple** : un atelier fictif cohérent (site, captures, démo). Jamais Capobianco sans son accord.

## 9. Ce que la v1 ne fait pas

Multi-utilisateurs (un compte = un atelier), caisse certifiée NF525 (la caisse de salon émet des tickets, pas un système de caisse au sens fiscal — à faire valider), gestion fine des pierres (4C), synchro de stock bidirectionnelle avec l'e-shop, application native.

## 10. Questions à poser à Juliette (avant la phase 2)

1. Statut : micro-entreprise ? TVA en franchise ? Qui fait sa compta ?
2. Déclarée au bureau de garantie ? Tient-elle un livre de police, sous quelle forme ?
3. Poinçon de maître ? Fait-elle poinçonner par la garantie ?
4. Combien d'achats à des particuliers par an ? Moyens de paiement ?
5. Confiés : combien de boutiques, quelle commission, quelle durée, quels papiers, comment les ventes lui remontent ?
6. Suivi à l'unité ou par modèle × quantité ? Accepterait-elle une petite étiquette par pièce ?
7. Calcul des prix aujourd'hui (coefficient, temps passé) ?
8. Combien de salons par an, comment encaisse-t-elle (terminal) ?
9. Plateforme de l'e-shop ? Veut-elle synchroniser le stock ?
10. Appareil à l'atelier (ordi, tablette, téléphone) ?

## 11. Actions hors code (Léo)

- Réserver `orfesync.fr` ; vérifier la marque (INPI, TMview) ; dépôt INPI au nom de SOBO Unipessoal, classes 9, 42 et 35.
- Couper l'ancien `capobianco-manager` s'il est en ligne.
- Projet Neon « orfesync », bucket R2 « orfesync-public », produit Stripe OrfèSync, domaine Resend `send.orfesync.fr`, widget Turnstile, applications OAuth Google / Microsoft au nom d'OrfèSync.
- Choisir le fournisseur de cours des métaux (`METAL_PRICE_API_KEY`) et la plateforme agréée de facturation électronique.
