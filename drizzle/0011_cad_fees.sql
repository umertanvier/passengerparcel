-- Listing fees in Canadian dollars, next to the existing US-dollar rules.
-- Adds one new version of the fee rules: the version in force, plus a CAD
-- minimum of 3.00 and maximum of 35.00 (about the US limits of 2.00 and 25.00
-- at the exchange rate of December 2026, rounded to whole dollars). Nothing
-- else changes, and earlier versions stay so past payments keep their rules.
-- Skipped when there are no rules yet (the seed adds them) or CAD is there.
INSERT INTO "fee_configuration" ("version", "percent_bp", "currency_rules", "note", "created_by", "effective_from")
SELECT
  (SELECT max("version") + 1 FROM "fee_configuration"),
  active."percent_bp",
  active."currency_rules" || '{"CAD": {"minMinor": 300, "maxMinor": 3500}}'::jsonb,
  'Added Canadian dollars (minimum CA$3, maximum CA$35).',
  'migration 0011',
  now()
FROM (
  SELECT * FROM "fee_configuration"
  WHERE "effective_from" <= now()
  ORDER BY "effective_from" DESC, "version" DESC
  LIMIT 1
) AS active
WHERE NOT active."currency_rules" ? 'CAD';
