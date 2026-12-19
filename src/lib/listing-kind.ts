/**
 * The two kinds of listing. Luggage space is a traveller's trip; a parcel
 * request is someone who needs something carried. Pure functions only.
 */
export type ListingKind = "space" | "request";

export const LISTING_KIND_LABELS: Record<ListingKind, string> = {
  space: "Luggage space",
  request: "Parcel request",
};

type TripFields = {
  departureDate: string | null;
  enquiryDeadline: string | null;
  pricePerKgMinor: number | null;
};

/** The trip fields, as every luggage space listing has them. */
export type SpaceFields = {
  departureDate: string;
  enquiryDeadline: string;
  pricePerKgMinor: number;
};

/**
 * A luggage space row, with its trip fields typed as present. The database
 * check `listing_kind_fields_check` guarantees them on every luggage space
 * listing, so this only throws if a parcel request reaches luggage-space code.
 */
export function asSpace<T extends TripFields>(row: T): Omit<T, keyof SpaceFields> & SpaceFields {
  const { departureDate, enquiryDeadline, pricePerKgMinor } = row;
  if (departureDate === null || enquiryDeadline === null || pricePerKgMinor === null) {
    throw new Error("Expected a luggage space listing, got a parcel request.");
  }
  return { ...row, departureDate, enquiryDeadline, pricePerKgMinor };
}
