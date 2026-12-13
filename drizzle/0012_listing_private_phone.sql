ALTER TABLE "listing" ADD COLUMN "private_phone_encrypted" text;--> statement-breakpoint
-- WhatsApp is no longer a separate contact method. A WhatsApp number an owner
-- already shows on a listing stays shown, as their phone number.
UPDATE "listing_contact" AS c SET "method" = 'phone'
WHERE c."method" = 'whatsapp' AND NOT EXISTS (
  SELECT 1 FROM "listing_contact" AS p WHERE p."listing_id" = c."listing_id" AND p."method" = 'phone'
);
