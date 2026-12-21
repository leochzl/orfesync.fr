import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Base serveur (Neon) — comptes, abonnements, support, publications.
 * Seule donnée métier : ce que l'atelier PUBLIE (vitrine, portail dépôt, facture envoyée). Cf. docs/2_ARCHITECTURE.md §5.4.
 */

// ---------------------------------------------------------------- Better Auth
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  role: text('role').default('user'),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires'),
  twoFactorEnabled: boolean('two_factor_enabled').default(false),
  stripeCustomerId: text('stripe_customer_id'),
}, (t) => [index('user_stripe_customer_idx').on(t.stripeCustomerId)]);

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by'),
}, (t) => [index('session_user_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const twoFactor = pgTable('two_factor', {
  id: text('id').primaryKey(),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  verified: boolean('verified').default(true),
  failedVerificationCount: integer('failed_verification_count').default(0),
  lockedUntil: timestamp('locked_until'),
}, (t) => [index('two_factor_user_idx').on(t.userId)]);

export const subscription = pgTable('subscription', {
  id: text('id').primaryKey(),
  plan: text('plan').notNull(),
  referenceId: text('reference_id').notNull(),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  status: text('status').default('incomplete'),
  periodStart: timestamp('period_start'),
  periodEnd: timestamp('period_end'),
  trialStart: timestamp('trial_start'),
  trialEnd: timestamp('trial_end'),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false),
  seats: integer('seats'),
}, (t) => [index('sub_stripe_sub_idx').on(t.stripeSubscriptionId), index('sub_stripe_cus_idx').on(t.stripeCustomerId), index('sub_ref_idx').on(t.referenceId)]);

// ---------------------------------------------------------------- OrfèSync
export const trialRequest = pgTable('trial_request', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  city: text('city'),
  /** precious (or, argent…) | fantasy (bijouterie fantaisie) */
  workshopType: text('workshop_type').notNull().default('precious'),
  workshopName: text('workshop_name'),
  source: text('source'),
  message: text('message'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected | converted
  reviewedBy: text('reviewed_by'),
  reviewedAt: timestamp('reviewed_at'),
  inviteToken: text('invite_token').unique(),
  inviteExpiresAt: timestamp('invite_expires_at'),
  /** Durée d'essai choisie à l'invitation (jours) — appliquée à la création du compte, démarre à la 1re connexion. */
  trialDays: integer('trial_days'),
  /** Compte pré-créé par l'admin (« Ajouter un atelier ») : l'invitation sert à choisir le mot de passe. */
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  adminNote: text('admin_note'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('trial_status_idx').on(t.status)]);

export const entitlement = pgTable('entitlement', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  status: text('status').notNull(), // trialing | active | past_due | read_only | suspended
  plan: text('plan'), // monthly | yearly
  /** Offre : `app` (l'app seule) | `site` (app + site & boutique, docs/17_SITE_BOUTIQUE.md §2). Posée par Stripe ou par l'admin. */
  offer: text('offer').notNull().default('app'),
  /** Essai en attente : `trial_days` fixé, `trial_ends_at` NULL → démarre à la première connexion (docs/15_ADMIN.md §2). */
  trialDays: integer('trial_days'),
  trialStartedAt: timestamp('trial_started_at'),
  trialEndsAt: timestamp('trial_ends_at'),
  currentPeriodEnd: timestamp('current_period_end'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const adminAudit = pgTable('admin_audit', {
  id: text('id').primaryKey(),
  adminId: text('admin_id').notNull(),
  action: text('action').notNull(),
  targetUserId: text('target_user_id'),
  payload: jsonb('payload'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Bandeaux affichés dans l'app (docs/15_ADMIN.md §4). */
export const announcement = pgTable('announcement', {
  id: text('id').primaryKey(),
  title: text('title'),
  message: text('message').notNull(),
  tone: text('tone').notNull().default('info'), // info | success | warning
  linkUrl: text('link_url'),
  linkLabel: text('link_label'),
  audience: text('audience').notNull().default('all'), // all | trialing | active | read_only
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
  active: boolean('active').notNull().default(true),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Notes internes de l'admin sur un compte (support, suivi commercial). Jamais visibles par l'atelier. */
export const accountNote = pgTable('account_note', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  adminId: text('admin_id').notNull(),
  adminEmail: text('admin_email'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('account_note_user_idx').on(t.userId, t.createdAt)]);

/** Réglages de l'admin et marqueurs techniques (ex. dernière exécution des crons). Clé → valeur JSON. */
export const appSetting = pgTable('app_setting', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/** Liaison Google Drive : jeton de renouvellement CHIFFRÉ (DRIVE_TOKEN_KEY). Aucun fichier ne transite par nos serveurs. */
export const driveLink = pgTable('drive_link', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  googleEmail: text('google_email'),
  refreshTokenEnc: text('refresh_token_enc').notNull(),
  folderId: text('folder_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/** Lien OneDrive (Microsoft Graph, scope Files.ReadWrite.AppFolder) : jeton de renouvellement chiffré (DRIVE_TOKEN_KEY).
 *  Microsoft renouvelle ce jeton à chaque utilisation : il est réécrit à chaque accès. */
export const onedriveLink = pgTable('onedrive_link', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  accountEmail: text('account_email'),
  refreshTokenEnc: text('refresh_token_enc').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/**
 * Nextcloud : SEULEMENT l'adresse du serveur et l'identifiant (aucun mot de passe, il reste sur l'appareil).
 * Sert à retrouver la sauvegarde sur un nouvel appareil : « Votre sauvegarde est sur cloud.exemple.fr, reconnectez-vous ».
 */
export const nextcloudLink = pgTable('nextcloud_link', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  server: text('server').notNull(),
  loginName: text('login_name').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/** Journal des e-mails / push (file du récapitulatif, anti-doublon). `data` = compteurs et dates uniquement. Purgé à 90 j. */
export const notificationLog = pgTable('notification_log', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // ServerEventKind | digest
  channel: text('channel').notNull(), // email | push
  status: text('status').notNull(), // queued | sent | failed | delivered
  dedupeKey: text('dedupe_key'),
  data: jsonb('data').$type<Record<string, string | number>>(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  sentAt: timestamp('sent_at'),
}, (t) => [
  index('notif_log_user_dedupe_idx').on(t.userId, t.dedupeKey),
  index('notif_log_status_channel_idx').on(t.status, t.channel),
  index('notif_log_user_kind_idx').on(t.userId, t.kind, t.createdAt),
  index('notif_log_created_idx').on(t.createdAt),
]);

/** Signal de vie de la sauvegarde, par appareil : dates seules (dernière synchro / dernier export). Purgé à 180 j. */
export const deviceHeartbeat = pgTable('device_heartbeat', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  deviceId: text('device_id').notNull(),
  label: text('label'), // « Safari · Mac »
  mode: text('mode'),
  state: text('state'),
  lastSyncAt: timestamp('last_sync_at'),
  lastExportAt: timestamp('last_export_at'),
  lastSeenAt: timestamp('last_seen_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.deviceId] })]);

// ---------------------------------------------------------------- Support (docs/16_AIDE_SUPPORT.md §4)
/**
 * Demande envoyée depuis l'app (Aide & contact) : problème, question ou idée.
 * le contexte joint est uniquement technique
 * (version, navigateur, écran sans paramètres d'URL, mode de sauvegarde).
 */
export const supportTicket = pgTable('support_ticket', {
  id: text('id').primaryKey(),
  /** Numéro lisible, croissant (ex. 1042), cité dans les e-mails. */
  number: integer('number').notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // bug | question | idea
  subject: text('subject').notNull(),
  status: text('status').notNull().default('new'), // new | open | answered | resolved
  context: jsonb('context').$type<Record<string, string | number | boolean | null>>(),
  /** Réponse de l'équipe pas encore lue par l'atelier. */
  userUnread: boolean('user_unread').notNull().default(false),
  /** Message de l'atelier pas encore lu par l'équipe. */
  adminUnread: boolean('admin_unread').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => [index('support_ticket_user_idx').on(t.userId, t.updatedAt), index('support_ticket_status_idx').on(t.status, t.updatedAt)]);

export const supportMessage = pgTable('support_message', {
  id: text('id').primaryKey(),
  ticketId: text('ticket_id').notNull().references(() => supportTicket.id, { onDelete: 'cascade' }),
  author: text('author').notNull(), // user | admin
  adminEmail: text('admin_email'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('support_message_ticket_idx').on(t.ticketId, t.createdAt)]);

// ---------------------------------------------------------------- Publications (docs/2_ARCHITECTURE.md §5.4)
/**
 * Ce que l'atelier publie volontairement : vitrine, portail d'un dépôt, facture envoyée.
 * Contenu minimal, retirable d'un clic (revokedAt). Le jeton (256 bits, base64url) sert de lien secret.
 */
export const publication = pgTable('publication', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // showcase | consignment_portal | sent_invoice
  /** Identifiant de l'objet côté app (dépôt, facture) : une publication par objet. */
  refId: text('ref_id').notNull(),
  token: text('token').notNull().unique(),
  /** Vitrine uniquement : /a/{slug}. */
  slug: text('slug').unique(),
  payload: jsonb('payload').notNull(),
  expiresAt: timestamp('expires_at'),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => [index('publication_user_idx').on(t.userId), index('publication_ref_idx').on(t.userId, t.kind, t.refId)]);

/** Actions venues d'une publication (vente déclarée par une boutique…), récupérées par l'app à la synchro. */
export const portalEvent = pgTable('portal_event', {
  id: text('id').primaryKey(),
  publicationId: text('publication_id').notNull().references(() => publication.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // sale_declared | sale_cancelled | viewed | custom_request
  pieceRef: text('piece_ref'),
  data: jsonb('data'),
  ipHash: text('ip_hash'),
  at: timestamp('at').notNull().defaultNow(),
  consumedAt: timestamp('consumed_at'),
}, (t) => [index('portal_event_user_idx').on(t.userId, t.consumedAt)]);

/** Cours des métaux (cache quotidien), en centimes d'euro par gramme de métal pur. */
export const metalPrice = pgTable('metal_price', {
  date: text('date').notNull(),
  metal: text('metal').notNull(), // au | ag | pt | pd
  pricePerGramCents: integer('price_per_gram_cents').notNull(),
  source: text('source').notNull(),
  fetchedAt: timestamp('fetched_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.date, t.metal] })]);

/** E-mails métier envoyés pour l'atelier (facture, ticket, relance) : type et statut seulement. */
export const emailLog = pgTable('email_log', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  toHash: text('to_hash').notNull(),
  status: text('status').notNull(), // sent | failed
  at: timestamp('at').notNull().defaultNow(),
}, (t) => [index('email_log_user_idx').on(t.userId, t.at)]);

// ---------------------------------------------------------------- Parrainage (docs/9_PROPAGATION.md §5)
/** Code de parrainage d'un compte (créé à la demande). Ambassadrice : code personnalisé posé par l'admin. */
export const referralCode = pgTable('referral_code', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  /** Code court lisible, en minuscules (ex. `lices-7k2`, `juliette`). */
  code: text('code').notNull().unique(),
  ambassador: boolean('ambassador').notNull().default(false),
  /** Libellé interne (admin) : « Juliette — salon de Lyon »… */
  label: text('label'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Un compte parrainé (un seul parrain par compte). `rewardedAt` : mois offert au parrain déjà attribué (idempotence). */
export const referral = pgTable('referral', {
  id: text('id').primaryKey(),
  referrerId: text('referrer_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  referredId: text('referred_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  /** utm_source d'arrivée (bon de dépôt, portail, vitrine…), si connu. */
  source: text('source'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  rewardedAt: timestamp('rewarded_at'),
  /** credit (crédit Stripe) | trial (essai prolongé) | capped (plafond annuel atteint) */
  reward: text('reward'),
}, (t) => [index('referral_referrer_idx').on(t.referrerId, t.createdAt)]);

// ---------------------------------------------------------------- Sites & boutiques (docs/17_SITE_BOUTIQUE.md)
/** Site d'un atelier : un par compte. Contenu, catalogue et réglages = ce que l'app publie (contrat : @orfesync/site-kit). */
export const site = pgTable('site', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  /** Sous-domaine permanent {slug}.orfesync.fr. */
  slug: text('slug').notNull().unique(),
  theme: text('theme').notNull().default('capobianco'),
  status: text('status').notNull().default('draft'), // draft | live | paused
  /** Domaine principal (domaine personnalisé actif) ; NULL = sous-domaine. */
  primaryHost: text('primary_host'),
  /** Aperçu privé avant la mise en ligne (jeton 256 bits). */
  previewToken: text('preview_token').notNull().unique(),
  content: jsonb('content').notNull(),
  catalog: jsonb('catalog'),
  settings: jsonb('settings').notNull(),
  stripeAccountId: text('stripe_account_id').unique(),
  stripeChargesEnabled: boolean('stripe_charges_enabled').notNull().default(false),
  stripeDetailsSubmitted: boolean('stripe_details_submitted').notNull().default(false),
  /** Dernier numéro de commande attribué (le premier sera 1001). */
  orderSeq: integer('order_seq').notNull().default(1000),
  contentPublishedAt: timestamp('content_published_at'),
  catalogPublishedAt: timestamp('catalog_published_at'),
  liveAt: timestamp('live_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/** Domaines personnalisés d'un site. */
export const siteDomain = pgTable('site_domain', {
  hostname: text('hostname').primaryKey(),
  siteId: text('site_id').notNull().references(() => site.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending_dns'), // pending_dns | pending_ssl | active | error
  /** Nom d'hôte personnalisé Cloudflare for SaaS, si configuré. */
  cfHostnameId: text('cf_hostname_id'),
  /** Enregistrements à poser (affichés à l'atelier). */
  records: jsonb('records'),
  error: text('error'),
  lastCheckAt: timestamp('last_check_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('site_domain_site_idx').on(t.siteId)]);

/**
 * Commande de la boutique. Réservation pendant le paiement (`pending` jusqu'à `expiresAt`), puis `paid` (webhook Stripe),
 * récupérée par l'app (`consumedAt`), expédiée. Données de la cliente anonymisées 90 j après l'expédition (`anonymizedAt`).
 */
export const siteOrder = pgTable('site_order', {
  id: text('id').primaryKey(),
  siteId: text('site_id').notNull().references(() => site.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  /** Attribué au paiement (webhook) : pas de trou dans la numérotation pour les paniers abandonnés. */
  number: integer('number'),
  status: text('status').notNull().default('pending'), // pending | paid | shipped | cancelled | expired | refunded
  lines: jsonb('lines').notNull(),
  subtotalCents: integer('subtotal_cents').notNull(),
  shippingCents: integer('shipping_cents').notNull(),
  totalCents: integer('total_cents').notNull(),
  shipping: jsonb('shipping').notNull(),
  customer: jsonb('customer'),
  address: jsonb('address'),
  stripeSessionId: text('stripe_session_id').unique(),
  stripePaymentIntentId: text('stripe_payment_intent_id'),
  expiresAt: timestamp('expires_at'),
  paidAt: timestamp('paid_at'),
  /** Intégrée dans l'app (vente, stock, livre de police). */
  consumedAt: timestamp('consumed_at'),
  shippedAt: timestamp('shipped_at'),
  carrier: text('carrier'),
  tracking: text('tracking'),
  anonymizedAt: timestamp('anonymized_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => [index('site_order_site_idx').on(t.siteId, t.status), index('site_order_user_idx').on(t.userId, t.consumedAt), uniqueIndex('site_order_number_idx').on(t.siteId, t.number)]);
