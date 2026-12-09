import { ACRE_PARAMS, PARAMS_DISCLAIMER, PARAMS_KNOWN_AT, URSSAF_PARAMS } from './params';
import type { AcreParamSet, CfpCategory, UrssafParamSet } from './params';
import { revenueByNature } from './revenue';
import type { RevenueBasis, RevenueOptions } from './revenue';
import type { Cents, Invoice, IsoDate } from './types';
import { applyBp, day, isoOf, lastDayOfMonth, pctToBp, roundHalfAway } from './util';

export interface Period {
  from: IsoDate;
  to: IsoDate;
}

export interface DeclarationPeriod extends Period {
  label: string;
  /** Date limite de déclaration et de paiement : dernier jour du mois suivant la période. */
  deadline: IsoDate;
}

const MONTHS_FR = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

function deadlineAfter(year: number, month: number): IsoDate {
  const y = month === 12 ? year + 1 : year;
  const m = month === 12 ? 1 : month + 1;
  return isoOf(y, m, lastDayOfMonth(y, m));
}

/** Périodes de déclaration URSSAF d'une année, avec date limite (fin du mois suivant — à vérifier). */
export function periodsFor(year: number, frequency: 'monthly' | 'quarterly'): DeclarationPeriod[] {
  const out: DeclarationPeriod[] = [];
  if (frequency === 'monthly') {
    for (let m = 1; m <= 12; m++) {
      out.push({
        label: `${MONTHS_FR[m - 1]} ${year}`,
        from: isoOf(year, m, 1),
        to: isoOf(year, m, lastDayOfMonth(year, m)),
        deadline: deadlineAfter(year, m),
      });
    }
  } else {
    for (let q = 1; q <= 4; q++) {
      const last = q * 3;
      out.push({
        label: `T${q} ${year}`,
        from: isoOf(year, last - 2, 1),
        to: isoOf(year, last, lastDayOfMonth(year, last)),
        deadline: deadlineAfter(year, last),
      });
    }
  }
  return out;
}

/** Jeu de paramètres URSSAF applicable à une date (le plus récent dont la date d'effet est passée). */
export function urssafParamsAt(date: IsoDate, params: readonly UrssafParamSet[] = URSSAF_PARAMS): UrssafParamSet {
  const sorted = [...params].sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  let found = sorted[0]!;
  for (const p of sorted) if (p.validFrom <= day(date)) found = p;
  return found;
}

/** Taux de réduction ACRE selon la date de début d'activité (première valeur si inconnue). */
export function acreParamsFor(activityStart?: IsoDate, params: readonly AcreParamSet[] = ACRE_PARAMS): AcreParamSet {
  const sorted = [...params].sort((a, b) => a.activityStartFrom.localeCompare(b.activityStartFrom));
  let found = sorted[0]!;
  if (activityStart) for (const p of sorted) if (p.activityStartFrom <= day(activityStart)) found = p;
  return found;
}

export interface UrssafOptions extends RevenueOptions {
  liberatoire: boolean;
  /** ACRE applicable sur la période (l'appelant vérifie la durée d'éligibilité). */
  acre?: boolean;
  /** Date de début d'activité, pour choisir le taux ACRE. */
  acreActivityStart?: IsoDate;
  /** Catégorie CFP ; par défaut « artisan » (bijoutier-créateur immatriculé au RNE comme artisan — à vérifier). */
  cfpCategory?: CfpCategory;
  /** Base de calcul ; par défaut encaissements (règle micro). */
  basis?: RevenueBasis;
}

export interface UrssafDeclaration {
  period: Period;
  salesCents: Cents;
  servicesCents: Cents;
  /** Montants arrondis à l'euro, à reporter sur la déclaration. */
  toDeclare: { salesEuros: number; servicesEuros: number };
  contributionsCents: { sales: Cents; services: Cents; cfp: Cents; liberatoire: Cents };
  totalCents: Cents;
  rates: {
    salesPct: number;
    servicesPct: number;
    cfpPct: number;
    liberatoireSalesPct: number;
    liberatoireServicesPct: number;
    acreReductionPct: number;
    paramsValidFrom: string;
    knownAt: string;
  };
  warnings: string[];
}

/** Estimation de la déclaration de CA micro-BIC et des cotisations, avec ventes et prestations séparées. */
export function urssafDeclaration(invoices: readonly Invoice[], period: Period, opts: UrssafOptions): UrssafDeclaration {
  const warnings: string[] = [PARAMS_DISCLAIMER];
  const p = urssafParamsAt(period.from);
  if (urssafParamsAt(period.to) !== p) {
    warnings.push('Les taux changent en cours de période : vérifier le calcul avec l\'experte-comptable.');
  }
  if (day(period.from).slice(0, 7) > PARAMS_KNOWN_AT) {
    warnings.push(`Période postérieure à ${PARAMS_KNOWN_AT} : les taux ont pu changer, à vérifier.`);
  }
  const revenue = revenueByNature(invoices, period.from, period.to, opts.basis ?? 'cash', opts);

  let salesBp = pctToBp(p.salesPct);
  let servicesBp = pctToBp(p.servicesPct);
  let acreReductionPct = 0;
  if (opts.acre) {
    const acre = acreParamsFor(opts.acreActivityStart);
    acreReductionPct = acre.reductionPct;
    salesBp = Math.round((salesBp * (100 - acreReductionPct)) / 100);
    servicesBp = Math.round((servicesBp * (100 - acreReductionPct)) / 100);
    warnings.push(
      `ACRE : réduction de ${acreReductionPct} % appliquée aux cotisations sociales (taux selon la date de début d'activité, durée d'éligibilité à vérifier).`,
    );
    if (!opts.acreActivityStart) warnings.push('ACRE : date de début d\'activité non fournie, taux par défaut retenu.');
  }
  const cfpBp = pctToBp(p.cfpPct[opts.cfpCategory ?? 'artisan']);
  const libSalesBp = opts.liberatoire ? pctToBp(p.liberatoireSalesPct) : 0;
  const libServicesBp = opts.liberatoire ? pctToBp(p.liberatoireServicesPct) : 0;

  const contributions = {
    sales: applyBp(revenue.salesCents, salesBp),
    services: applyBp(revenue.servicesCents, servicesBp),
    cfp: applyBp(revenue.totalCents, cfpBp),
    liberatoire: applyBp(revenue.salesCents, libSalesBp) + applyBp(revenue.servicesCents, libServicesBp),
  };
  if (revenue.salesCents < 0 || revenue.servicesCents < 0) {
    warnings.push('Chiffre d\'affaires négatif sur la période (remboursements) : voir avec l\'experte-comptable comment le déclarer.');
  }
  warnings.push('Taxe pour frais de chambre consulaire (CMA/CCI) non calculée ici.');

  return {
    period: { from: day(period.from), to: day(period.to) },
    salesCents: revenue.salesCents,
    servicesCents: revenue.servicesCents,
    toDeclare: {
      salesEuros: roundHalfAway(revenue.salesCents / 100),
      servicesEuros: roundHalfAway(revenue.servicesCents / 100),
    },
    contributionsCents: contributions,
    totalCents: contributions.sales + contributions.services + contributions.cfp + contributions.liberatoire,
    rates: {
      salesPct: salesBp / 100,
      servicesPct: servicesBp / 100,
      cfpPct: cfpBp / 100,
      liberatoireSalesPct: libSalesBp / 100,
      liberatoireServicesPct: libServicesBp / 100,
      acreReductionPct,
      paramsValidFrom: p.validFrom,
      knownAt: p.knownAt,
    },
    warnings,
  };
}
