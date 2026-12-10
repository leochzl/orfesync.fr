import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export { schema };
export type Db = ReturnType<typeof createDb>;

/** Client PAR REQUÊTE (Workers/Hyperdrive : pas de pool global). */
export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 1, maxUses: 1 });
  return drizzle(pool, { schema });
}
export { TRIAL_CHOICES, DEFAULT_TRIAL_DAYS, trialLabel, normalizeTrialDays, startPendingTrial } from './trial';
export { SETTING_DEFAULTS, getSettings, setSetting, getSetting, markCronRun, type SettingKey } from './settings';
export { SUPPORT_KINDS, SUPPORT_STATUS, SUPPORT_LIMITS, isSupportKind, isSupportStatus, sanitizeSupportContext, nextTicketNumber, type SupportKind, type SupportStatus } from './support';
export { REFERRAL, REFERRAL_CODE_RE, normalizeReferralCode, isReservedCode, codeStem, getOrCreateReferralCode, findReferralCode, extendTrial, claimReferral, rewardReferrer, referralStats, listReferralCodes, setReferralCode, referralUrl, type ClaimResult } from './referral';
