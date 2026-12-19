import { z } from "zod";
import { addDays, earliestAllowedDate, isIsoDate } from "@/lib/listing-rules";
import { checkContacts, contactFields } from "@/lib/validation/listing";

/**
 * Parcel requests: someone who needs something carried describes it, and
 * travellers on the route can contact them. Always free. Pure rules only.
 */
export const PARCEL_LIMITS = {
  minItemNameLength: 3,
  maxItemNameLength: 80,
  minContentsLength: 20,
  maxContentsLength: 1000,
  maxNotesLength: 500,
  /**
   * PassengerParcel's own limit for one request. It is not an airline
   * allowance: what a traveller can carry depends on their airline and ticket.
   */
  minWeightKg: 0.1,
  maxWeightKg: 32,
  maxBudget: 100_000, // in major units of the chosen currency
  maxOpenRequestsPerUser: 10,
  maxDaysAhead: 365,
} as const;

/** Bump when the wording of the declarations below changes. */
export const PARCEL_DECLARATION_VERSION = "parcel-contents-2026-12-19";

/** What the sender confirms, each with its own tick box. Keys are stored in form state only. */
export const PARCEL_DECLARATIONS = {
  declareContents:
    "I have described everything that will be in the parcel, accurately and completely.",
  notProhibited:
    "Nothing in it is a prohibited item, and I have checked that any restricted goods are allowed by both countries and the airline.",
  allowInspection:
    "The traveller may open and inspect everything before agreeing, and may refuse to carry any of it.",
  unsealed:
    "I will hand it over unsealed, packed in front of the traveller or open for inspection. I will never give a sealed, wrapped or uninspectable package.",
  ownership:
    "I own these items or have permission to send them, and I will tell the traveller about anything that must be declared at customs.",
} as const;

export type ParcelDeclaration = keyof typeof PARCEL_DECLARATIONS;

const L = PARCEL_LIMITS;

const confirm = (message: string) => z.literal(true, { error: message });

export function parcelRequestSchema(now: Date) {
  const earliest = earliestAllowedDate(now);
  const latest = addDays(earliest, L.maxDaysAhead);

  return z
    .object({
      originCountry: z.string().length(2, "Choose the country it’s going from"),
      originCityId: z.coerce.number().int().positive("Choose the city it’s going from"),
      destinationCountry: z.string().length(2, "Choose the country it’s going to"),
      destinationCityId: z.coerce.number().int().positive("Choose the city it’s going to"),
      itemName: z
        .string()
        .trim()
        .min(L.minItemNameLength, "Say what you’re sending, e.g. Clothing")
        .max(L.maxItemNameLength, `Keep it to ${L.maxItemNameLength} characters or fewer`),
      contents: z
        .string()
        .trim()
        .min(
          L.minContentsLength,
          "List everything that will be in the parcel, so a traveller knows exactly what it is",
        )
        .max(L.maxContentsLength, `Keep it to ${L.maxContentsLength} characters or fewer`),
      weightKg: z.coerce
        .number({ error: "Enter the approximate weight" })
        .min(L.minWeightKg, `The weight must be at least ${L.minWeightKg} kg`)
        .max(
          L.maxWeightKg,
          `PassengerParcel requests can be up to ${L.maxWeightKg} kg. Split a heavier parcel into separate requests`,
        )
        .refine((v) => Math.round(v * 10) === v * 10, "Use at most one decimal place"),
      neededByDate: z.string().refine(isIsoDate, "Choose the date you need it there by"),
      budget: z
        .string()
        .trim()
        .regex(/^\d+(\.\d{1,3})?$/, "Enter an amount like 40 or 40.50, or leave it empty")
        .refine((v) => Number(v) > 0, "Leave it empty if you don’t have a budget")
        .refine((v) => Number(v) <= L.maxBudget, "That budget is too high")
        .optional()
        .or(z.literal("").transform(() => undefined)),
      currencyCode: z.string().length(3, "Choose a currency"),
      notes: z
        .string()
        .trim()
        .max(L.maxNotesLength, `Keep it to ${L.maxNotesLength} characters or fewer`)
        .optional()
        .transform((v) => v || undefined),
      ...contactFields,
      declareContents: confirm("Confirm you have described everything in the parcel"),
      notProhibited: confirm("Confirm nothing in it is prohibited or restricted"),
      allowInspection: confirm("Confirm the traveller may inspect the contents"),
      unsealed: confirm("Confirm you will hand it over unsealed"),
      ownership: confirm("Confirm you own the items or may send them"),
      acceptTerms: z.literal(true, { error: "Confirm that your request follows the rules" }),
    })
    .superRefine((v, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });
      if (v.originCountry === v.destinationCountry) {
        issue(["destinationCountry"], "Choose a different country from where it’s going from");
      }
      if (v.neededByDate < earliest) issue(["neededByDate"], "That date has already passed");
      if (v.neededByDate > latest) {
        issue(["neededByDate"], `Choose a date within ${L.maxDaysAhead} days`);
      }
      checkContacts(v, issue);
    });
}

export type ParcelRequestInput = z.input<ReturnType<typeof parcelRequestSchema>>;
export type ParcelRequestData = z.output<ReturnType<typeof parcelRequestSchema>>;
