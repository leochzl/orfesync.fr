# 12 — Relevé bancaire (Ma compta › Relevé)

> Repris d'OrthoSync (lecture CSV / OFX, empreintes, guides par banque), refait pour l'atelier : pas d'Assurance maladie, mais des factures, des versements de plateformes et de terminaux, des dépenses et des achats de matière.
> Code : `packages/finance/src/bank.ts` (pur, testé), `apps/app/src/lib/domain/bank.ts`, `apps/app/src/features/accounting/bank-tab.tsx`.

## 1. But

Une fois par mois, importer le relevé du compte professionnel et voir tout de suite :
- un encaissement de facture oublié (virement reçu, facture encore « à encaisser ») ;
- une dépense non saisie (et donc sans justificatif) ;
- ce qui n'a rien à voir avec l'atelier (retrait, virement vers le compte perso, cotisations URSSAF).

OrfèSync ne se connecte pas à la banque (pas d'agrégateur, pas d'identifiants bancaires) : la créatrice exporte un fichier, il est lu **sur l'appareil**.

## 2. Import

- Formats : CSV des banques françaises (séparateur `;`, `,` ou tabulation ; lignes d'information avant l'en-tête ; montant unique ou colonnes débit / crédit ; virgule ou point décimal), OFX / QFX (Money, Quicken). Le PDF n'est pas lu.
- Encodage : UTF-8, sinon Windows-1252 (OFX et vieux exports).
- Plusieurs fichiers d'un coup, glisser-déposer.
- **Empreinte** par opération : date + montant + libellé normalisé + rang de l'opération identique dans le fichier. Réimporter un mois qui chevauche ne double rien ; deux opérations identiques le même jour restent deux.
- « Ma banque » (mémorisée dans `workshop.bank`) affiche le chemin d'export propre à la banque (indicatif, à vérifier sur le terrain), et l'import rappelle la date de la dernière opération importée.

## 3. Propositions de rapprochement

Pour chaque opération « à traiter », au plus une proposition ; chaque facture, dépense ou achat n'est proposé qu'une fois.

| Opération | Proposition | Sûre (validable en masse) |
|---|---|---|
| Crédit = reste dû d'une facture émise (antérieure) | Paiement de la facture (virement) | si le libellé cite le client ou le numéro, ou si c'est la seule facture de ce montant et un virement |
| Crédit d'une plateforme (Shopify, Etsy, Squarespace, Stripe, PayPal, WooCommerce) | Versement boutique en ligne : ventes déjà comptées (tickets « en ligne ») | oui |
| Crédit d'un terminal / remise carte (SumUp, Zettle, remise CB) | Versement des ventes par carte : déjà comptées | oui |
| Débit URSSAF | Cotisations : ignorée (pas une dépense en micro-entreprise) | oui |
| Débit = dépense saisie à ± 7 jours | Lien avec la dépense | oui |
| Débit = achat de matière (fournisseur ou particulier) à ± 10 jours | Lien avec l'achat | oui |
| Retrait, virement vers livret / compte perso | Personnel : ignorée | non |
| Débit au libellé reconnu (La Poste, frais bancaires, salon, garantie, logiciel…) | Nouvelle dépense pré-remplie (fournisseur, catégorie, montant, date, moyen) | non : la créatrice complète et ajoute le justificatif |

Rien n'est validé tout seul. Le bouton « Valider les N propositions sûres » ne valide que les lignes sûres.

## 4. Actions sur une opération

- **Valider** la proposition.
- **Créer la dépense** : ouvre la saisie de dépense pré-remplie ; à l'enregistrement, l'opération est liée.
- Menu : Paiement d'une facture… (liste des factures à encaisser, même montant en tête), Versement boutique en ligne, Versement des ventes par carte, Créer une dépense…, Personnel ou virement interne, Cotisations URSSAF, Ignorer.
- **Défaire** : l'opération redevient « à traiter » ; le paiement que le rapprochement avait enregistré sur la facture est retiré. Une dépense créée reste (elle se supprime depuis Dépenses).

États : `new` (à traiter), `matched` (rapprochée), `ignored` ; `matchKind` dit ce que c'est.

## 5. Ce que le relevé ne fait pas

- Il ne crée pas de recette : les recettes viennent des paiements de factures et des tickets (règle « encaissement »). Valider un paiement de facture enregistre ce paiement, qui entre alors au livre des recettes.
- Il ne vérifie pas le détail d'un versement de plateforme (commissions, frais de port) : à voir avec l'experte-comptable.
- Pas de solde ni de rapprochement « au centime » du compte : c'est un outil de contrôle, pas une comptabilité en partie double.

## 6. Rythme

Routine du mois (guide « Chaque mois ») : relevé avant la déclaration URSSAF, pour qu'aucun encaissement ne manque.
