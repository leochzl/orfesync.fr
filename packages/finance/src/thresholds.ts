import { PARAMS_DISCLAIMER, PARAMS_KNOWN_AT, THRESHOLD_NEAR_PCT, THRESHOLD_PARAMS } from './params';
import type { ThresholdParamSet } from './params';
import type { Cents } from './types';
import { formatEuros } from './format';

export type ThresholdLevel = 'ok' | 'near' | 'exceeded' | 'exceeded_major';

export type ThresholdCode = 'micro_total' | 'micro_services' | 'vat_total' | 'vat_services';

export interface ThresholdCheck {
  code: ThresholdCode;
  label: string;
  amountCents: Cents;
  limitCents: Cents;
  majorLimitCents?: Cents;
  /** Part du plafond atteinte, en % entier (arrondi inférieur). */
  ratioPct: number;
  level: ThresholdLevel;
  message: string;
}

export interface ThresholdStatus {
  year: number;
  paramsFromYear: number;
  checks: ThresholdCheck[];
  /** Les contrôles dont le niveau n'est pas « ok ». */
  alerts: ThresholdCheck[];
  warnings: string[];
}

export function thresholdParamsFor(year: number, params: readonly ThresholdParamSet[] = THRESHOLD_PARAMS): ThresholdParamSet {
  const sorted = [...params].sort((a, b) => a.fromYear - b.fromYear);
  let found = sorted[0]!;
  for (const p of sorted) if (p.fromYear <= year) found = p;
  return found;
}

function check(
  code: ThresholdCode,
  label: string,
  amount: Cents,
  limit: Cents,
  major: Cents | undefined,
  messages: { exceeded: string; major?: string },
): ThresholdCheck {
  const ratioPct = Math.floor((amount * 100) / limit);
  let level: ThresholdLevel = 'ok';
  let message = `${label} : ${formatEuros(amount)} sur ${formatEuros(limit)} (${ratioPct} %).`;
  if (major !== undefined && amount > major) {
    level = 'exceeded_major';
    message = `${label} : seuil majoré de ${formatEuros(major)} dépassé. ${messages.major ?? messages.exceeded}`;
  } else if (amount > limit) {
    level = 'exceeded';
    message = `${label} : ${formatEuros(limit)} dépassé. ${messages.exceeded}`;
  } else if (ratioPct >= THRESHOLD_NEAR_PCT) {
    level = 'near';
    message = `${label} : ${ratioPct} % du plafond de ${formatEuros(limit)} atteint.`;
  }
  const out: ThresholdCheck = { code, label, amountCents: amount, limitCents: limit, ratioPct, level, message };
  if (major !== undefined) out.majorLimitCents = major;
  return out;
}

/**
 * Situation vis-à-vis des plafonds micro-entreprise et des seuils de franchise en base de TVA,
 * à partir du CA de l'année en cours (HT, encaissé).
 * Règle en activité mixte : ventes + prestations ≤ plafond « ventes » ET prestations ≤ plafond « prestations ».
 */
export function thresholdStatus(
  salesYtdCents: Cents,
  servicesYtdCents: Cents,
  year: number,
  opts: { creationYear?: number } = {},
): ThresholdStatus {
  const p = thresholdParamsFor(year);
  const total = salesYtdCents + servicesYtdCents;
  const checks: ThresholdCheck[] = [
    check('micro_total', 'Plafond micro-entreprise (ventes + prestations)', total, p.microSalesCapCents, undefined, {
      exceeded: 'Sortie du régime micro si le plafond est dépassé deux années civiles consécutives — à vérifier avec l\'experte-comptable.',
    }),
    check('micro_services', 'Plafond micro-entreprise (prestations)', servicesYtdCents, p.microServicesCapCents, undefined, {
      exceeded: 'Sortie du régime micro si le plafond est dépassé deux années civiles consécutives — à vérifier avec l\'experte-comptable.',
    }),
    check('vat_total', 'Franchise de TVA (ventes + prestations)', total, p.vatSalesBaseCents, p.vatSalesMajorCents, {
      exceeded: `TVA due à partir du 1er janvier ${year + 1} — à vérifier avec l'experte-comptable.`,
      major: 'TVA due dès le jour du dépassement — à vérifier immédiatement avec l\'experte-comptable.',
    }),
    check('vat_services', 'Franchise de TVA (prestations)', servicesYtdCents, p.vatServicesBaseCents, p.vatServicesMajorCents, {
      exceeded: `TVA due à partir du 1er janvier ${year + 1} — à vérifier avec l'experte-comptable.`,
      major: 'TVA due dès le jour du dépassement — à vérifier immédiatement avec l\'experte-comptable.',
    }),
  ];
  const warnings: string[] = [PARAMS_DISCLAIMER];
  if (year > Number(PARAMS_KNOWN_AT.slice(0, 4))) warnings.push(`Seuils connus au ${PARAMS_KNOWN_AT} appliqués à ${year} : à vérifier.`);
  if (opts.creationYear === year) warnings.push('Année de création : règles de prorata des plafonds à vérifier avec l\'experte-comptable.');
  return { year, paramsFromYear: p.fromYear, checks, alerts: checks.filter((c) => c.level !== 'ok'), warnings };
}
