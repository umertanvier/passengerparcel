/**
 * Builds reference data from open datasets (used by the seed script only):
 * - Countries: ISO 3166-1 alpha-2 (i18n-iso-countries), with friendly
 *   English names from the runtime's Intl data.
 * - Currencies: ISO 4217 (currency-codes), excluding funds, metals and
 *   other non-cash codes.
 * - Cities: GeoNames (all-the-cities), CC-BY 4.0, places with 15,000+ people.
 */
import allCities from "all-the-cities";
import countries from "i18n-iso-countries";
import currencyCodes from "currency-codes";

export const CITY_MIN_POPULATION = 15_000;

export type CountryRow = { code: string; name: string };
export type CurrencyRow = { code: string; name: string; minorUnits: number };
export type CityRow = {
  id: number;
  countryCode: string;
  name: string;
  asciiName: string;
  population: number;
  latitude: number | null;
  longitude: number | null;
};

export function buildCountries(): CountryRow[] {
  const display = new Intl.DisplayNames(["en"], { type: "region" });
  return Object.keys(countries.getAlpha2Codes())
    .map((code) => {
      const friendly = display.of(code);
      const name = friendly && friendly !== code ? friendly : countries.getName(code, "en");
      return { code, name: name ?? code };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Not spendable cash currencies: fund codes, precious metals, testing, SDRs etc. */
const NON_CASH = new Set([
  "BOV",
  "CHE",
  "CHW",
  "CLF",
  "COU",
  "MXV",
  "USN",
  "UYI",
  "UYW",
  "XAG",
  "XAU",
  "XBA",
  "XBB",
  "XBC",
  "XBD",
  "XDR",
  "XPD",
  "XPT",
  "XSU",
  "XTS",
  "XUA",
  "XXX",
]);

export function buildCurrencies(): CurrencyRow[] {
  return currencyCodes
    .codes()
    .filter((code) => !NON_CASH.has(code))
    .map((code) => {
      const info = currencyCodes.code(code)!;
      return { code, name: info.currency, minorUnits: info.digits };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Populated places only: skip historical, abandoned, destroyed places and city sections. */
const EXCLUDED_FEATURES = new Set(["PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"]);

/** Removes accents for case-insensitive, accent-insensitive search. */
export function toAscii(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

export function buildCities(validCountries: Set<string>): CityRow[] {
  return allCities
    .filter(
      (c) =>
        c.population >= CITY_MIN_POPULATION &&
        validCountries.has(c.country) &&
        !EXCLUDED_FEATURES.has(c.featureCode),
    )
    .map((c) => ({
      id: c.cityId,
      countryCode: c.country,
      name: c.name,
      asciiName: toAscii(c.name),
      population: c.population,
      longitude: c.loc?.coordinates?.[0] ?? null,
      latitude: c.loc?.coordinates?.[1] ?? null,
    }));
}
