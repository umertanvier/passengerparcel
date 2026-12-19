-- Saved searches can follow parcel requests as well as luggage space.
-- Additive: every existing saved search stays a luggage space search.
ALTER TABLE "saved_search" ADD COLUMN "kind" "listing_kind" DEFAULT 'space' NOT NULL;