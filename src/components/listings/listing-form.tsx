"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderIcon, LockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { CityCombobox, type CityOption } from "@/components/listings/city-combobox";
import { createListingAction, updateListingAction } from "@/app/dashboard/listings/actions";
import { FeeBreakdown } from "@/components/payments/fee-breakdown";
import { computeFee, type FeeConfig } from "@/lib/fees";
import {
  CONTACT_METHOD_LABELS,
  LISTING_LIMITS,
  toMinorUnits,
  type ContactMethod,
} from "@/lib/listing-rules";
import { normalisePhone, type ListingInput } from "@/lib/validation/listing";
import { PhoneVerify } from "@/components/phone/phone-verify";
import { cn } from "@/lib/utils";

type Country = { code: string; name: string };
type Currency = { code: string; name: string; minorUnits: number };

type FormValues = Omit<
  ListingInput,
  "acceptTerms" | "capacityKg" | "originCityId" | "destinationCityId"
> & {
  capacityKg: string;
  acceptTerms: boolean;
};

const emptyContacts: ListingInput["contacts"] = {
  whatsapp: { enabled: false, value: "", consent: false },
  email: { enabled: false, value: "", consent: false },
  phone: { enabled: false, value: "", consent: false },
  messaging: { enabled: false, value: "", consent: false },
};

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-[15px] shadow-xs outline-none focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive";
const textareaClass =
  "w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

const CONSENT_NOUN: Record<ContactMethod, string> = {
  whatsapp: "WhatsApp number",
  email: "email address",
  phone: "phone number for calls",
  messaging: "",
};

const CONTACT_HINTS: Record<ContactMethod, string> = {
  whatsapp: "Number with country code, e.g. +44 7911 123456",
  email: "The address people can email you at",
  phone: "Number with country code, e.g. +234 803 123 4567",
  messaging: "",
};

export function ListingForm({
  mode,
  listingId,
  countries,
  currencies,
  initial,
  initialCities,
  coreLocked = false,
  feeConfig = null,
  verifiedPhones = [],
  phoneVerificationAvailable = true,
  freeUntilLabel = null,
}: {
  mode: "create" | "edit";
  listingId?: string;
  countries: Country[];
  currencies: Currency[];
  initial?: ListingInput;
  initialCities?: { origin: CityOption; destination: CityOption };
  /** After payment, route, date, capacity, price and currency can't change. */
  coreLocked?: boolean;
  /** Active fee rules, for the live fee preview. */
  feeConfig?: FeeConfig | null;
  /** Numbers (E.164) this member has already verified by SMS code. */
  verifiedPhones?: string[];
  /** False when new numbers can't be verified (production without Twilio). */
  phoneVerificationAvailable?: boolean;
  /** Free launch period end, e.g. "21 December 2026". Null once fees apply. */
  freeUntilLabel?: string | null;
}) {
  const router = useRouter();
  const [verified, setVerified] = useState(() => new Set(verifiedPhones));
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [values, setValues] = useState<FormValues>(() => ({
    originCountry: initial?.originCountry ?? "",
    destinationCountry: initial?.destinationCountry ?? "",
    departureDate: initial?.departureDate ?? "",
    departureTime: initial?.departureTime ?? "",
    arrivalDate: initial?.arrivalDate ?? "",
    enquiryDeadline: initial?.enquiryDeadline ?? "",
    capacityKg: initial ? String(initial.capacityKg) : "",
    pricePerKg: initial?.pricePerKg ?? "",
    currencyCode:
      initial?.currencyCode ??
      (currencies.some((c) => c.code === "USD") ? "USD" : (currencies[0]?.code ?? "USD")),
    airlineName: initial?.airlineName ?? "",
    description: initial?.description ?? "",
    routeNotes: initial?.routeNotes ?? "",
    contacts: initial?.contacts ?? emptyContacts,
    acceptTerms: false,
  }));
  const [originCity, setOriginCity] = useState<CityOption | null>(initialCities?.origin ?? null);
  const [destinationCity, setDestinationCity] = useState<CityOption | null>(
    initialCities?.destination ?? null,
  );

  /** Clears the error for a field as soon as the user changes it. */
  const clearError = (...keys: string[]) =>
    setErrors((e) => {
      if (!keys.some((k) => k in e)) return e;
      const next = { ...e };
      for (const k of keys) delete next[k];
      return next;
    });
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    clearError(key);
  };
  // Date order, checked as you pick (the server checks it again on save).
  // Same messages as the listing schema in lib/validation/listing.ts.
  const deadlineAfterDeparture = Boolean(
    values.departureDate && values.enquiryDeadline && values.enquiryDeadline > values.departureDate,
  );
  const arrivalBeforeDeparture = Boolean(
    values.departureDate && values.arrivalDate && values.arrivalDate < values.departureDate,
  );
  const setContact = (method: ContactMethod, patch: Partial<FormValues["contacts"]["email"]>) => {
    setValues((v) => ({
      ...v,
      contacts: { ...v.contacts, [method]: { ...v.contacts[method], ...patch } },
    }));
    clearError("contacts", ...Object.keys(patch).map((k) => `contacts.${method}.${k}`));
  };
  const chooseOrigin = (city: CityOption | null) => {
    setOriginCity(city);
    clearError("originCityId");
  };
  const chooseDestination = (city: CityOption | null) => {
    setDestinationCity(city);
    clearError("destinationCityId");
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    setErrors({});
    if (deadlineAfterDeparture || arrivalBeforeDeparture) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    const payload = {
      ...values,
      originCityId: originCity?.id ?? 0,
      destinationCityId: destinationCity?.id ?? 0,
    };
    startTransition(async () => {
      const result =
        mode === "create"
          ? await createListingAction(payload)
          : await updateListingAction(listingId!, payload);
      if (result.ok) {
        const createdId = "data" in result ? (result.data as { id: string }).id : null;
        router.push(
          createdId ? `/dashboard/listings/${createdId}/pay` : "/dashboard/listings?saved=1",
        );
        router.refresh();
        return;
      }
      setFormError(result.formError);
      setErrors(result.fieldErrors ?? {});
      // Move focus to the first problem so keyboard and screen-reader users find it.
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>("[aria-invalid='true'], [role='alert']")?.focus?.();
      });
    });
  }

  const selectedCurrency = currencies.find((c) => c.code === values.currencyCode);

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      {formError && <FormAlert>{formError}</FormAlert>}

      {coreLocked && (
        <FormAlert tone="info">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <LockIcon className="size-4" aria-hidden="true" /> Some details are locked
          </span>
          <br />
          This listing has been paid for, so its route, departure date, capacity and price can’t
          change. You can still edit the airline, notes and contact options.
        </FormAlert>
      )}

      <Fieldset legend="Route" description="Where you’re flying from and to.">
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Departure country"
            value={values.originCountry}
            error={errors.originCountry}
            disabled={coreLocked}
            onChange={(v) => {
              set("originCountry", v);
              setOriginCity(null);
            }}
          >
            <option value="">Choose a country</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <CityCombobox
            label="Departure city"
            countryCode={values.originCountry}
            value={originCity}
            onChange={chooseOrigin}
            error={errors.originCityId}
            disabled={coreLocked}
          />
          <SelectField
            label="Destination country"
            value={values.destinationCountry}
            error={errors.destinationCountry}
            disabled={coreLocked}
            onChange={(v) => {
              set("destinationCountry", v);
              setDestinationCity(null);
            }}
          >
            <option value="">Choose a country</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <CityCombobox
            label="Destination city"
            countryCode={values.destinationCountry}
            value={destinationCity}
            onChange={chooseDestination}
            error={errors.destinationCityId}
            disabled={coreLocked}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Only countries open for listings are shown. We add routes after reviewing local rules.
        </p>
      </Fieldset>

      <Fieldset legend="Dates" description="Use your local dates and times.">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Departure date"
            type="date"
            value={values.departureDate}
            onChange={(e) => set("departureDate", e.target.value)}
            error={errors.departureDate}
            disabled={coreLocked}
            required
          />
          <FormField
            label="Departure time (optional)"
            type="time"
            value={values.departureTime}
            onChange={(e) => set("departureTime", e.target.value)}
            error={errors.departureTime}
          />
          <FormField
            label="Arrival date (optional)"
            type="date"
            value={values.arrivalDate}
            onChange={(e) => set("arrivalDate", e.target.value)}
            min={values.departureDate || undefined}
            error={
              errors.arrivalDate ??
              (arrivalBeforeDeparture ? "Arrival can’t be before departure" : undefined)
            }
          />
          <FormField
            label="Last day for enquiries"
            type="date"
            value={values.enquiryDeadline}
            onChange={(e) => set("enquiryDeadline", e.target.value)}
            max={values.departureDate || undefined}
            error={
              errors.enquiryDeadline ??
              (deadlineAfterDeparture
                ? "The last day for enquiries can’t be after your departure date. Nobody can hand you anything once you’ve flown."
                : undefined)
            }
            hint="On or before your departure date."
            required
          />
        </div>
      </Fieldset>

      <Fieldset
        legend="Space and price"
        description="Your asking price. Any agreement is made directly between you and the other person."
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <FormField
            label="Available space (kg)"
            type="number"
            inputMode="decimal"
            min={LISTING_LIMITS.minCapacityKg}
            max={LISTING_LIMITS.maxCapacityKg}
            step="0.5"
            value={values.capacityKg}
            onChange={(e) => set("capacityKg", e.target.value)}
            error={errors.capacityKg}
            disabled={coreLocked}
            required
          />
          <FormField
            label="Price per kg"
            inputMode="decimal"
            placeholder={selectedCurrency?.minorUnits === 0 ? "1500" : "12.50"}
            value={values.pricePerKg}
            onChange={(e) => set("pricePerKg", e.target.value)}
            error={errors.pricePerKg}
            disabled={coreLocked}
            required
          />
          <SelectField
            label="Currency"
            value={values.currencyCode}
            error={errors.currencyCode}
            disabled={coreLocked}
            onChange={(v) => set("currencyCode", v)}
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        {!coreLocked && freeUntilLabel ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
            <p className="text-sm font-semibold">Listing fee: free</p>
            <p className="mt-1 text-sm">
              Publishing is free during our launch, until {freeUntilLabel}.
            </p>
          </div>
        ) : (
          !coreLocked &&
          feeConfig &&
          selectedCurrency && (
            <FeePreview
              config={feeConfig}
              capacityKg={values.capacityKg}
              pricePerKg={values.pricePerKg}
              currency={selectedCurrency}
            />
          )
        )}
      </Fieldset>

      <Fieldset legend="About the trip" description="Optional details that help people decide.">
        <FormField
          label="Airline (optional)"
          value={values.airlineName}
          maxLength={LISTING_LIMITS.maxAirlineLength}
          onChange={(e) => set("airlineName", e.target.value)}
          error={errors.airlineName}
        />
        <TextAreaField
          label="Description (optional)"
          value={values.description ?? ""}
          max={LISTING_LIMITS.maxDescriptionLength}
          onChange={(v) => set("description", v)}
          error={errors.description}
          hint="What you’re happy to carry, and anything you won’t. Don’t include contact details here."
        />
        <TextAreaField
          label="Route notes (optional)"
          value={values.routeNotes ?? ""}
          max={LISTING_LIMITS.maxRouteNotesLength}
          onChange={(v) => set("routeNotes", v)}
          error={errors.routeNotes}
          hint="Stopovers, or where you can meet at either end."
        />
      </Fieldset>

      <Fieldset
        legend="How people can contact you"
        description="Choose at least one. A contact detail is only shown on your listing if you tick its consent box."
      >
        {errors.contacts && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errors.contacts}
          </p>
        )}
        <div className="space-y-3">
          {(["whatsapp", "email", "phone"] as const).map((method) => {
            const entry = values.contacts[method];
            return (
              <div
                key={method}
                className={cn(
                  "rounded-2xl border p-4 transition-colors",
                  entry.enabled ? "border-sky/40 bg-sky-mist/40" : "bg-white",
                )}
              >
                <Checkbox
                  checked={entry.enabled}
                  onChange={(checked) =>
                    setContact(
                      method,
                      checked ? { enabled: true } : { enabled: false, consent: false },
                    )
                  }
                >
                  <span className="font-medium text-navy">{CONTACT_METHOD_LABELS[method]}</span>
                </Checkbox>
                {entry.enabled && (
                  <div className="mt-3 space-y-3 pl-7">
                    <FormField
                      label={method === "email" ? "Email address" : "Phone number"}
                      type={method === "email" ? "email" : "tel"}
                      autoComplete={method === "email" ? "email" : "tel"}
                      value={entry.value}
                      onChange={(e) => setContact(method, { value: e.target.value })}
                      error={errors[`contacts.${method}.value`]}
                      hint={CONTACT_HINTS[method]}
                    />
                    {method !== "email" &&
                      (normalisePhone(entry.value ?? "") || !phoneVerificationAvailable) && (
                        <PhoneVerify
                          phone={entry.value ?? ""}
                          available={phoneVerificationAvailable}
                          verified={verified.has(normalisePhone(entry.value ?? "") ?? "")}
                          onVerified={(e164) => {
                            setVerified((v) => new Set(v).add(e164));
                            clearError("contacts.whatsapp.value", "contacts.phone.value");
                          }}
                        />
                      )}
                    <Checkbox
                      checked={entry.consent}
                      onChange={(checked) => setContact(method, { consent: checked })}
                      error={errors[`contacts.${method}.consent`]}
                    >
                      I agree to show my {CONSENT_NOUN[method]} on my public listing, where anyone
                      viewing it can see it.
                    </Checkbox>
                  </div>
                )}
              </div>
            );
          })}
          <div
            className={cn(
              "rounded-2xl border p-4 transition-colors",
              values.contacts.messaging.enabled ? "border-sky/40 bg-sky-mist/40" : "bg-white",
            )}
          >
            <Checkbox
              checked={values.contacts.messaging.enabled}
              onChange={(checked) =>
                setContact(
                  "messaging",
                  checked ? { enabled: true } : { enabled: false, consent: false },
                )
              }
            >
              <span className="font-medium text-navy">{CONTACT_METHOD_LABELS.messaging}</span>
              <span className="block text-sm text-muted-foreground">
                Signed-in members message you on PassengerParcel without seeing your number or
                email. You can block or report anyone.
              </span>
            </Checkbox>
            {values.contacts.messaging.enabled && (
              <div className="mt-3 pl-7">
                <Checkbox
                  checked={values.contacts.messaging.consent}
                  onChange={(checked) => setContact("messaging", { consent: checked })}
                  error={errors["contacts.messaging.consent"]}
                >
                  I agree to receive messages about this listing from signed-in members, and to get
                  an email when a new message arrives.
                </Checkbox>
              </div>
            )}
          </div>
        </div>
      </Fieldset>

      <div className="space-y-5 rounded-2xl border bg-white p-5">
        <Checkbox
          checked={values.acceptTerms}
          onChange={(checked) => set("acceptTerms", checked)}
          error={errors.acceptTerms}
        >
          I confirm this is my own trip, the details are accurate, and I will follow airline,
          customs and local rules. I won’t carry anything I can’t inspect, and I’ve read the{" "}
          <Link
            href="/legal/prohibited-content"
            className="font-medium text-sky-ink underline"
            target="_blank"
          >
            prohibited items and content rules
          </Link>
          .
        </Checkbox>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={pending} className="rounded-xl">
            {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
            {mode === "create" ? "Save listing" : "Save changes"}
          </Button>
          <Link
            href="/dashboard/listings"
            className="text-sm font-medium text-muted-foreground hover:text-navy"
          >
            Cancel
          </Link>
        </div>
        {mode === "create" && (
          <p className="text-xs text-muted-foreground">
            {freeUntilLabel
              ? "Next, you’ll publish it for free. Most listings go live straight away; some are checked by our team first."
              : "Next, you’ll see the listing fee and pay it. Most listings go live as soon as they’re paid; some are checked by our team first."}
          </p>
        )}
      </div>
    </form>
  );
}

function Fieldset({
  legend,
  description,
  children,
}: {
  legend: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-5 rounded-2xl border bg-white p-5 sm:p-6">
      <div>
        <legend className="font-display text-lg font-semibold text-navy">{legend}</legend>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

function SelectField({
  label,
  value,
  onChange,
  error,
  disabled,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={selectClass}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  max,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-navy">
          {label}
        </label>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {value.length}/{max}
        </span>
      </div>
      <textarea
        id={id}
        rows={3}
        maxLength={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-desc`}
        className={textareaClass}
      />
      <p
        id={`${id}-desc`}
        className={cn("text-xs", error ? "font-medium text-destructive" : "text-muted-foreground")}
      >
        {error ?? hint}
      </p>
    </div>
  );
}

function Checkbox({
  checked,
  onChange,
  error,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-4 shrink-0 accent-navy"
        />
        <label htmlFor={id} className="text-sm leading-6">
          {children}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 pl-7 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Live listing-fee breakdown as the publisher types (PLAN.md §7 item 7). */
function FeePreview({
  config,
  capacityKg,
  pricePerKg,
  currency,
}: {
  config: FeeConfig;
  capacityKg: string;
  pricePerKg: string;
  currency: Currency;
}) {
  const kg = Number(capacityKg);
  const priceMinor = toMinorUnits(pricePerKg, currency.minorUnits);
  const ready =
    capacityKg.trim() !== "" &&
    Number.isFinite(kg) &&
    kg >= LISTING_LIMITS.minCapacityKg &&
    kg <= LISTING_LIMITS.maxCapacityKg &&
    priceMinor !== null &&
    priceMinor > 0;
  const quote = ready
    ? computeFee(
        {
          capacityKg: Math.round(kg * 10) / 10,
          pricePerKgMinor: priceMinor,
          currencyCode: currency.code,
        },
        config,
      )
    : null;

  return (
    <div aria-live="polite" className="rounded-xl border border-sky/30 bg-sky-mist/40 p-4">
      <p className="mb-2 text-sm font-semibold text-navy">Listing fee</p>
      {!config.currencyRules[currency.code] ? (
        <p className="text-sm text-muted-foreground">
          Payments in {currency.code} aren’t available yet. Choose another currency to publish.
        </p>
      ) : quote?.available ? (
        <FeeBreakdown
          quote={quote}
          capacityKg={Math.round(kg * 10) / 10}
          pricePerKgMinor={priceMinor!}
          minorUnits={currency.minorUnits}
          totalLabel="You’ll pay"
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Enter the space and price to see the fee. It’s a one-off payment to publish this listing.
        </p>
      )}
    </div>
  );
}
