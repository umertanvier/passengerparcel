-- Listing fees in British pounds, next to the US and Canadian dollar rules.
-- Adds one new version of the fee rules: the version in force, plus a GBP
-- minimum of 2.00 and maximum of 20.00 (about the US limits of 2.00 and 25.00
-- at December 2026 rates, rounded to whole pounds). Nothing else changes, and
-- earlier versions stay so past payments keep their rules.
-- Skipped when there are no rules yet (the seed adds them) or GBP is there.
INSERT INTO "fee_configuration" ("version", "percent_bp", "currency_rules", "note", "created_by", "effective_from")
SELECT
  (SELECT max("version") + 1 FROM "fee_configuration"),
  active."percent_bp",
  active."currency_rules" || '{"GBP": {"minMinor": 200, "maxMinor": 2000}}'::jsonb,
  'Added British pounds (minimum £2, maximum £20).',
  'migration 0013',
  now()
FROM (
  SELECT * FROM "fee_configuration"
  WHERE "effective_from" <= now()
  ORDER BY "effective_from" DESC, "version" DESC
  LIMIT 1
) AS active
WHERE NOT active."currency_rules" ? 'GBP';
