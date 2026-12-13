# 14 — Stand partagé (salons)

> Version 0.3 — 2026-12-13 · Statut : **version 1 codée** (avec étiquettes QR provisoires, import CSV et facture de commission) sur demande de Léo (« go »), à confronter à la pratique de l'atelier pilote (questions §10). Pas encore essayée en navigateur.
> Code : calculs purs dans `@orfesync/consignment` (`src/stand.ts`), domaine `apps/app/src/lib/domain/stand.ts`, caisse `pos.ts`, écrans `features/fairs/stand-card.tsx` (fiche salon), `features/pos/register.tsx` (caisse), PDF `features/fairs/stand-pdf.tsx`, rapprochement `@orfesync/finance` (bank.ts).

## 1. Constat

En salon, les créatrices louent souvent un stand à deux, trois ou quatre : le coût est partagé et le stand est toujours tenu. Aujourd'hui, ça se règle avec un cahier : qui a vendu quoi, qui a encaissé quoi par carte sur quel terminal, et qui doit combien à qui le dimanche soir.

OrfèSync sait déjà tenir un salon (lot emporté, caisse hors ligne, retour, bilan : `7_CONFIES.md` §7, `4_UI_UX.md` §5.8). Le stand partagé ajoute **les ventes des autres créatrices encaissées par l'atelier**, la **répartition des frais** et le **relevé de fin de salon** pour chacune.

## 2. Périmètre

**Version 1 (cette spec) : l'atelier gère tout.**
- Les partenaires n'ont **pas besoin de compte** OrfèSync.
- Tout se passe sur l'appareil de l'atelier, hors ligne, comme la caisse actuelle. Aucun échange de données entre ateliers : on reste local-first.
- Leurs pièces **n'entrent pas dans le stock** de l'atelier. Pas de mouvement, pas de livre de police, pas de livre des recettes pour ces pièces (§6).

**Version 2 (plus tard, §9)** : chaque partenaire inscrite rejoint le stand avec son propre compte et son téléphone.

## 3. Partenaires du salon

Sur la fiche salon, interrupteur **« Je partage ce stand »**, puis une liste de partenaires :

| Champ | Obligatoire | Remarque |
|---|---|---|
| Nom (atelier ou créatrice) | oui | Imprimé sur le ticket et le relevé |
| E-mail | non | Pour l'envoi du relevé |
| SIRET | non | Imprimé sur le ticket si renseigné (§6) |
| Part des frais | oui | Voir §5 |
| Commission de l'atelier | non, 0 par défaut | Pourcentage prélevé sur ses ventes, si c'est convenu |
| Frais de carte répercutés | non, désactivé par défaut | Pourcentage du terminal de l'atelier appliqué à ses ventes par carte |

Les partenaires d'un salon peuvent être **repris d'un salon précédent** (« Mêmes partenaires que [salon] ») : on garde un petit carnet de partenaires dans l'atelier.

## 4. Pièces des partenaires et caisse

### 4.1 Préparer (facultatif)

Chaque partenaire peut fournir sa liste avant le salon : **libellé, prix, quantité** et une référence si elle en a une.
- Saisie rapide sur la fiche du salon (une ligne = une pièce), **ou collage** d'une liste copiée depuis un tableur, **ou import d'un fichier CSV** (colonnes dans le même ordre ; « ; », tabulation ou virgule avec guillemets).
- Une **référence** fournie par la partenaire se scanne ou se tape dans la caisse comme celle d'une pièce de l'atelier.
- **Étiquettes QR provisoires** (« Pièces » de la partenaire → « Étiquettes QR ») : les pièces sans référence en reçoivent une (initiales de la partenaire + numéro, « AC-01 », jamais la même qu'une pièce de l'atelier ou du salon). Même QR `ofs:p:{ref}`, mêmes formats que les étiquettes de l'atelier (`/salons/etiquettes?id=&partenaire=`), libellé préfixé du nom de la partenaire. Rien n'est marqué « imprimé » : ces pièces ne sont pas au stock.

### 4.2 Encaisser

La caisse reste la même : un panier, un seul paiement, un seul ticket, avec en plus :
- dans la grille, des **pastilles par créatrice** (« Moi », « Léa », « Nina ») pour filtrer ;
- le bouton **« Vente libre »** (montant, créatrice, libellé facultatif) pour une partenaire qui n'a rien préparé ;
- un panier qui peut **mélanger les créatrices** : une cliente achète une bague de l'atelier et des boucles d'une partenaire, elle paie une seule fois.

Règles :
- Une **remise sur le ticket** se répartit sur les lignes au prorata. Le reste d'arrondi au centime va à la ligne la plus chère.
- Les lignes des partenaires **ne créent aucun mouvement** de stock et aucune écriture au livre de police de l'atelier.
- **Annuler un ticket** (flux actuel `cancelPosSale`) retire aussi les lignes partenaires du relevé. Aucun contre-mouvement n'est à écrire pour elles.
- Une pièce partenaire listée avec une quantité passe à « vendue » quand toutes sont vendues. Une vente libre n'a pas de quantité.
- **Facture sur demande** : seulement pour les lignes de l'atelier. Pour une pièce d'une partenaire, le ticket indique de lui demander la facture (ses coordonnées y figurent).

### 4.3 Clôture de journée

Total par mode de paiement, **réparti par créatrice** (« Espèces : 640 € dont Léa 180 €, Nina 95 € »), pour savoir tout de suite quelle part de la caisse en espèces revient à qui.

## 5. Frais du stand

Les frais du salon (emplacement, électricité, décoration…) sont saisis comme aujourd'hui. On choisit pour chaque frais, ou une fois pour tous :

| Mode | Calcul |
|---|---|
| **À parts égales** (par défaut) | Montant ÷ nombre de créatrices, atelier compris |
| **Au prorata des ventes** | Selon le chiffre d'affaires de chacune sur le salon |
| **Parts fixées** | Pourcentages saisis, total = 100 % |
| **À ma charge seule** | Repas, transport de l'atelier… |
| **Payé par une partenaire** | Elle a avancé le frais : il vient en déduction de ce qu'elle doit |

Le reste d'arrondi au centime revient à l'atelier. En compta, l'atelier ne garde **que sa part** comme charge (§6).

## 6. Argent encaissé pour les autres et compta

Principe proposé, **à faire valider par l'experte-comptable** avant le code :
- Les ventes des partenaires **ne sont pas des recettes de l'atelier**. Elles n'entrent ni au livre des recettes ni dans le chiffre d'affaires du mois, ni dans les montants URSSAF. Elles apparaissent dans une rubrique à part : **« Encaissé pour le compte de partenaires »**.
- La **commission** éventuelle de l'atelier, elle, est une recette : une prestation de service. Elle est déduite sur le relevé ; l'écran « Comptes » propose **« Préparer la facture »** : brouillon au nom de la partenaire (fiche client boutique créée ou retrouvée par SIRET, e-mail ou nom), une ligne « Prestation » du montant retenu (TTC si l'atelier est assujetti : HT recalculé au taux par défaut, à faire valider). Le brouillon se met à jour tant qu'il n'est pas émis. Une fois émise, « Payée par retenue » enregistre le paiement (moyen « Autre », date du règlement du relevé).
- Pour les **frais payés par l'atelier**, seule sa part est une charge. La part des partenaires est un montant à récupérer, retenu sur le reversement.
- **Relevé bancaire** (`12_RELEVE_BANCAIRE.md`) :
  - le versement du terminal de carte reste « déjà compté », même s'il inclut des ventes de partenaires ;
  - un virement sortant égal au net d'un relevé est proposé comme **« Reversement stand partagé »**, ni dépense, ni personnel ;
  - si la partenaire doit de l'argent à l'atelier (net négatif), le crédit reçu est proposé comme **« Remboursement stand partagé »**.

**Le ticket**, à valider aussi : il porte le nom de l'atelier qui encaisse, puis les lignes groupées par créatrice avec son nom (et son SIRET s'il est renseigné), et la mention « Encaissé par [atelier] pour le compte de [créatrice] ». Formulation à faire relire. On n'écrit pas « conforme ».

## 7. Relevé de fin de salon

Pour chaque partenaire, l'écran **« Faire les comptes »** de la fiche salon, puis un PDF à la marque de l'atelier (`9_PROPAGATION.md`) :

```
Ventes                         1 240,00 €
  dont espèces                   180,00 €
  dont carte                     980,00 €
  dont virement                   80,00 €
Commission atelier (0 %)           0,00 €
Frais de carte (1,75 % de 980)   − 17,15 €
Part des frais du stand         − 95,00 €
Frais avancés par Léa           + 40,00 €
Déjà remis en espèces sur place − 180,00 €
────────────────────────────────────────
Reste à vous verser              987,85 €
```

- Liste des pièces vendues (libellé, prix, ticket, date) et **liste des invendus à rendre** pour celles qui avaient préparé une liste.
- **Espèces remises sur place** : en général, chacune reprend ses espèces le soir même. Un bouton « Espèces remises » les déduit.
- Un net négatif s'affiche « Vous devez à l'atelier ».
- Envoi par e-mail (file `outbox`, hors ligne possible). La mention « Propulsé par OrfèSync » suit la règle « pro » de `9_PROPAGATION.md` : le relevé part vers une autre créatrice, c'est la meilleure invitation possible.
- **« Marquer comme réglé »** : date et moyen. Le salon ne se clôt qu'une fois tous les relevés réglés, ou si l'atelier force la clôture avec confirmation.
- Le relevé est **figé une fois envoyé**. Si un ticket est annulé ensuite, l'app produit un relevé rectificatif, sans modifier le premier.

## 8. Bilan du salon

- **Mon bilan** (inchangé) : seulement les ventes de l'atelier, sa part des frais et sa commission.
- **Bilan du stand** (nouveau, si le stand est partagé) : total du stand, ventes par créatrice, panier moyen, frais totaux. Utile pour décider ensemble de refaire le salon.

## 9. Version 2 : partenaires avec leur propre compte (non spécifiée en détail)

- Invitation au stand par lien. La partenaire inscrite encaisse sur son téléphone, ses ventes sortent de **son** stock et passent dans **ses** registres.
- Tableau commun du stand côté serveur (ventes par créatrice, frais) : c'est **la première donnée partagée entre ateliers**. Il faut un modèle de droits et une synchronisation qui supporte le réseau des salons. À spécifier à part.
- Passage de la V1 à la V2 : un relevé V1 envoyé à une partenaire qui s'inscrit peut **s'importer dans son atelier**, ses ventes deviennent des tickets chez elle. C'est un fort levier pour faire venir de nouvelles inscrites.

## 10. À demander à l'atelier pilote

1. Partage-t-elle des stands ? Avec combien de créatrices, et sur quels salons ?
2. Aujourd'hui, une seule caisse ou chacune la sienne ? Un seul terminal de carte ?
3. Comment sont réparties les frais (parts égales, prorata) ? Y a-t-il une commission ?
4. Ses partenaires étiquettent-elles leurs pièces ? Ont-elles une liste avec les prix ?
5. Les espèces sont-elles partagées le soir même ?

## 11. Modèle de données (local)

Pas de nouvelle table : tout tient dans le salon et le ticket (synchro inchangée).

| Champ | Contenu |
|---|---|
| `fair.partners[]` | {id, name, email?, siret?, shareBp?, commissionBp?, cardFeeBp?, items[], cashHandedCents?, clientId?, commissionInvoiceId?} ; l'id est gardé d'un salon à l'autre (carnet = partenaires des salons précédents) |
| `fair.partners[].items[]` | {id, label, priceCents, qty, ref?} : pièces de la partenaire, hors stock |
| `fair.feeSplit` | `equal` (défaut) \| `prorata` \| `fixed` |
| `fair.fees[]` | + `mine?` (à la charge de l'atelier seul), `paidBy?` (id de la partenaire qui l'a avancé) |
| `fair.statements[]` | {partnerId, version, at, statement (figé), sentAt?, sentTo?, settledAt?, settledMethod?} |
| `posSale.partnerLines[]` | {partnerId, itemId?, label, priceCents, netCents} ; `posSale.partnerTotalCents`. `lines`, `discountCents` et `totalCents` ne portent que la part de l'atelier (recettes inchangées) ; encaissé = totalCents + partnerTotalCents |
| `bankLine` | matchKind + `stand_payout` \| `stand_refund`, `standRef` (`fairId:partnerId`) |

Montants en centimes ; pourcentages en **points de base** (1/10 000 : 175 = 1,75 %), le ‰ ne suffisant pas pour les frais de terminal.

## 12. Calculs purs et tests (Vitest, ≥ 90 %)

`@orfesync/consignment` › `stand.ts` :
- `splitProrata(prices, total)` : répartition de la remise, reste d'arrondi aux lignes les plus chères ;
- `splitFees(fees, partners, salesByCreator)` : les cinq modes, le reste d'arrondi à l'atelier ;
- `standStatement({ partner, sales, fees, cashHandedCents })` : ventes par mode, commission, frais de carte, part des frais, frais avancés, net ;
- `standSummary(sales, creators)` : bilan du stand, ventes par créatrice.

Tests app : `apps/app/test/stand.test.ts` (ticket mixte, refus, relevé et rectificatif, frais, carnet, relevé bancaire).

Cas testés : panier mixte, remise répartie, ticket annulé avant et après l'envoi du relevé (rectificatif), net négatif, frais avancé par une partenaire, total des parts fixées différent de 100 % (refusé), salon sans partenaire (même résultat qu'aujourd'hui), livre des recettes sans aucune ligne partenaire.

## 13. Hors périmètre V1

Comptes partenaires et synchronisation (V2), paiement en ligne du reversement, stock des partenaires, factures émises au nom d'une partenaire, livre de police pour leurs pièces (c'est leur affaire, dans leur propre registre).
