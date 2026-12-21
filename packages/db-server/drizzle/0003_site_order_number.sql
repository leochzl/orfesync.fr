ALTER TABLE "site_order" ALTER COLUMN "number" DROP NOT NULL;--> statement-breakpoint
-- Échecs de passage au paiement enregistrés en `cancelled` avant ce correctif : jamais payés → `expired` (purgés par le cron).
UPDATE "site_order" SET "status" = 'expired' WHERE "status" = 'cancelled' AND "paid_at" IS NULL;
