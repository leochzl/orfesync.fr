CREATE TABLE "site" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"slug" text NOT NULL,
	"theme" text DEFAULT 'capobianco' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"primary_host" text,
	"preview_token" text NOT NULL,
	"content" jsonb NOT NULL,
	"catalog" jsonb,
	"settings" jsonb NOT NULL,
	"stripe_account_id" text,
	"stripe_charges_enabled" boolean DEFAULT false NOT NULL,
	"stripe_details_submitted" boolean DEFAULT false NOT NULL,
	"order_seq" integer DEFAULT 1000 NOT NULL,
	"content_published_at" timestamp,
	"catalog_published_at" timestamp,
	"live_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "site_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "site_slug_unique" UNIQUE("slug"),
	CONSTRAINT "site_preview_token_unique" UNIQUE("preview_token"),
	CONSTRAINT "site_stripe_account_id_unique" UNIQUE("stripe_account_id")
);
--> statement-breakpoint
CREATE TABLE "site_domain" (
	"hostname" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"status" text DEFAULT 'pending_dns' NOT NULL,
	"cf_hostname_id" text,
	"records" jsonb,
	"error" text,
	"last_check_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_order" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"user_id" text NOT NULL,
	"number" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"lines" jsonb NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"shipping_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"shipping" jsonb NOT NULL,
	"customer" jsonb,
	"address" jsonb,
	"stripe_session_id" text,
	"stripe_payment_intent_id" text,
	"expires_at" timestamp,
	"paid_at" timestamp,
	"consumed_at" timestamp,
	"shipped_at" timestamp,
	"carrier" text,
	"tracking" text,
	"anonymized_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "site_order_stripe_session_id_unique" UNIQUE("stripe_session_id")
);
--> statement-breakpoint
ALTER TABLE "entitlement" ADD COLUMN "offer" text DEFAULT 'app' NOT NULL;--> statement-breakpoint
ALTER TABLE "site" ADD CONSTRAINT "site_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_domain" ADD CONSTRAINT "site_domain_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_order" ADD CONSTRAINT "site_order_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_order" ADD CONSTRAINT "site_order_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_domain_site_idx" ON "site_domain" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "site_order_site_idx" ON "site_order" USING btree ("site_id","status");--> statement-breakpoint
CREATE INDEX "site_order_user_idx" ON "site_order" USING btree ("user_id","consumed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "site_order_number_idx" ON "site_order" USING btree ("site_id","number");