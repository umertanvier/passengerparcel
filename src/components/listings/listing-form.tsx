"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckIcon,
  ClipboardCheckIcon,
  ClockIcon,
  InboxIcon,
  LoaderIcon,
  LockIcon,
  LuggageIcon,
  type LucideIcon,
  MessageCircleIcon,
  NotebookPenIcon,
  PencilIcon,
  PlaneIcon,
  PlaneLandingIcon,
  PlaneTakeoffIcon,
  SparklesIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { guides } from "@/content/guides";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { CityCombobox, type CityOption } from "@/components/listings/city-combobox";
import { CONTACT_ICONS } from "@/components/listings/contact-method-icons";
import { createListingAction, updateListingAction } from "@/app/dashboard/listings/actions";
import { FeeBreakdown } from "@/components/payments/fee-breakdown";
import { computeFee, listingValueMinor, type FeeConfig } from "@/lib/fees";
import { formatDate } from "@/lib/format";
import {
  addDays,
  CONTACT_METHOD_LABELS,
  CONTACT_METHODS,
  earliestAllowedDate,
  formatMoney,
  LISTING_LIMITS,
  toMinorUnits,
  type ContactMethod,
} from "@/lib/listing-rules";
import { listingSchema, type ListingInput } from "@/lib/validation/listing";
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
  email: { enabled: false, value: "", consent: false },
  messaging: { enabled: false, value: "", consent: false },
};

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-[15px] shadow-xs outline-none transition-colors focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive";
const textareaClass =
  "w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

/**
 * The listing form as a guided journey. Each step shows one group of fields;
 * Continue checks that step with the same rules the server uses, and the
 * server checks everything again on save.
 */
const STEPS: {
  title: string;
  icon: LucideIcon;
  heading: string;
  description: string;
  tip: string;
  /** Top-level field names whose errors belong to this step. */
  fields: string[];
}[] = [
  {
    title: "Route",
    icon: PlaneTakeoffIcon,
    heading: "Where are you flying?",
    description: "Choose the cities you’re flying from and to.",
    tip: "It only takes a couple of minutes to list your trip.",
    fields: ["originCountry", "originCityId", "destinationCountry", "destinationCityId"],
  },
  {
    title: "Dates",
    icon: CalendarDaysIcon,
    heading: "When are you travelling?",
    description: "Use your local dates and times.",
    tip: "Close enquiries a day or two before you fly, so there’s time to meet.",
    fields: ["departureDate", "departureTime", "arrivalDate", "enquiryDeadline"],
  },
  {
    title: "Space & price",
    icon: LuggageIcon,
    heading: "How much space can you offer?",
    description:
      "Your asking price. Any agreement is made directly between you and the other person.",
    tip: `You can offer from ${LISTING_LIMITS.minCapacityKg} kg up to ${LISTING_LIMITS.maxCapacityKg} kg.`,
    fields: ["capacityKg", "pricePerKg", "currencyCode"],
  },
  {
    title: "Trip details",
    icon: NotebookPenIcon,
    heading: "Tell people about your trip",
    description: "Optional details that help people decide.",
    tip: "Everything here is optional, but clear details help people decide.",
    fields: ["airlineName", "description", "routeNotes"],
  },
  {
    title: "Contact",
    icon: MessageCircleIcon,
    heading: "How can people reach you?",
    description:
      "Choose messaging, email or both. A phone number is optional, and stays hidden unless you display it.",
    tip: "Website messaging keeps your contact details private.",
    fields: ["contacts", "phone", "showPhone"],
  },
  {
    title: "Review",
    icon: ClipboardCheckIcon,
    heading: "Review and save",
    description: "Check everything looks right before you save.",
    tip: "Almost there. You can still edit any step.",
    fields: ["acceptTerms"],
  },
];
const LAST = STEPS.length - 1;
const FIX_FIELDS = "Please fix the highlighted fields.";

/** Valid values for every field, used to check one step on its own. */
function validFiller(earliest: string): Record<string, unknown> {
  const date = addDays(earliest, 2);
  return {
    originCountry: "AA",
    originCityId: 1,
    destinationCountry: "BB",
    destinationCityId: 2,
    departureDate: date,
    departureTime: "",
    arrivalDate: "",
    enquiryDeadline: date,
    capacityKg: "1",
    pricePerKg: "1",
    currencyCode: "USD",
    airlineName: "",
    description: "",
    routeNotes: "",
    contacts: { ...emptyContacts, messaging: { enabled: true, value: "", consent: true } },
    phone: "",
    showPhone: false,
    acceptTerms: true,
  };
}

function stepOfKey(key: string) {
  const top = key.split(".")[0];
  return STEPS.findIndex((s) => s.fields.includes(top));
}

export function ListingForm({
  mode,
  listingId,
  countries,
  currencies,
  initial,
  initialCities,
  coreLocked = false,
  feeConfig = null,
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
  /** Free launch period end, e.g. "18 December 2026 at 00:00 UTC". Null once fees apply. */
  freeUntilLabel?: string | null;
}) {
  const uid = useId();
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useAction(setFormError);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The journey: the step on screen, and the furthest step reached. When
  // editing, every step is already filled in, so all of them are open.
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(mode === "edit" ? LAST : 0);
  const [check] = useState(() => {
    const now = new Date();
    return { schema: listingSchema(now), filler: validFiller(earliestAllowedDate(now)) };
  });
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
    phone: initial?.phone ?? "",
    showPhone: initial?.showPhone ?? false,
    acceptTerms: false,
  }));
  const [originCity, setOriginCity] = useState<CityOption | null>(initialCities?.origin ?? null);
  const [destinationCity, setDestinationCity] = useState<CityOption | null>(
    initialCities?.destination ?? null,
  );

  // Refreshing or closing the tab would lose the form, so the browser asks first.
  const [startValues] = useState(values);
  const unsaved = values !== startValues;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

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
  const setContact = (
    method: keyof FormValues["contacts"],
    patch: Partial<FormValues["contacts"]["email"]>,
  ) => {
    setValues((v) => ({
      ...v,
      contacts: { ...v.contacts, [method]: { ...v.contacts[method], ...patch } },
    }));
    clearError("contacts", ...Object.keys(patch).map((k) => `contacts.${method}.${k}`));
  };
  const setPhone = (patch: Partial<Pick<FormValues, "phone" | "showPhone">>) => {
    setValues((v) => {
      const next = { ...v, ...patch };
      // Without a number there's nothing to display.
      return { ...next, showPhone: Boolean(next.phone?.trim() && next.showPhone) };
    });
    clearError("phone", "contacts");
  };
  const chooseOrigin = (city: CityOption | null) => {
    setOriginCity(city);
    clearError("originCityId");
  };
  const chooseDestination = (city: CityOption | null) => {
    setDestinationCity(city);
    clearError("destinationCityId");
  };

  const payload = () => ({
    ...values,
    originCityId: originCity?.id ?? 0,
    destinationCityId: destinationCity?.id ?? 0,
  });

  /** Problems the server would report, keyed like its field errors and grouped by step. */
  // The schema only runs its cross-field checks (dates in the past, date order,
  // contact consent) once every field is valid. So each step is checked with
  // the other steps' fields swapped for valid stand-ins: a step gets exactly
  // the server's messages for its own fields, whatever is still unfilled later.
  const issues = useMemo(() => {
    const actual: Record<string, unknown> = {
      ...values,
      originCityId: originCity?.id ?? 0,
      destinationCityId: destinationCity?.id ?? 0,
    };
    return STEPS.map((s, index) => {
      const candidate: Record<string, unknown> = { ...check.filler };
      for (const f of s.fields) candidate[f] = actual[f];
      const parsed = check.schema.safeParse(candidate);
      const found: Record<string, string> = {};
      if (!parsed.success) {
        for (const i of parsed.error.issues) {
          const key = i.path.map(String).join(".") || "form";
          if (stepOfKey(key) === index) found[key] ??= i.message;
        }
      }
      return found;
    });
  }, [check, values, originCity, destinationCity]);
  const stepOk = issues.map((i) => Object.keys(i).length === 0);
  const stepDone = (i: number) => i <= reached && stepOk[i] && (i < reached || i === LAST);
  const doneCount = STEPS.filter((_, i) => stepDone(i) && i !== step).length;
  const progress = Math.round(
    ((doneCount + (stepOk[step] && step !== LAST ? 0.5 : 0)) / STEPS.length) * 100,
  );

  const focusFirstProblem = () =>
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("[aria-invalid='true'], [role='alert']")?.focus?.();
    });

  const goTo = (target: number) => {
    setStep(target);
    setReached((r) => Math.max(r, target));
    setFormError(undefined);
    requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      topRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      document.getElementById(`${uid}-step-${target}`)?.focus({ preventScroll: true });
    });
  };

  const next = () => {
    const problems = issues[step];
    if (Object.keys(problems).length > 0) {
      setErrors((e) => ({ ...e, ...problems }));
      setFormError(FIX_FIELDS);
      focusFirstProblem();
      return;
    }
    goTo(Math.min(step + 1, LAST));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Enter in a field moves on a step; only the last step saves.
    if (step < LAST) {
      next();
      return;
    }
    setFormError(undefined);
    setErrors({});
    if (deadlineAfterDeparture || arrivalBeforeDeparture) {
      setFormError(FIX_FIELDS);
      goTo(1);
      return;
    }
    // Same checks as the server, so problems on earlier steps take you back to them.
    const firstBad = issues.findIndex((i) => Object.keys(i).length > 0);
    if (firstBad >= 0) {
      setErrors(Object.assign({}, ...issues));
      setFormError(FIX_FIELDS);
      if (firstBad !== step) goTo(firstBad);
      else focusFirstProblem();
      return;
    }
    startTransition(async () => {
      const result =
        mode === "create"
          ? await createListingAction(payload())
          : await updateListingAction(listingId!, payload());
      if (result.ok) {
        const createdId = "data" in result ? (result.data as { id: string }).id : null;
        router.push(
          createdId ? `/dashboard/listings/${createdId}/pay` : "/dashboard/listings?saved=1",
        );
        router.refresh();
        return;
      }
      setFormError(result.formError);
      const fieldErrors = result.fieldErrors ?? {};
      setErrors(fieldErrors);
      const bad = Object.keys(fieldErrors)
        .map(stepOfKey)
        .filter((s) => s >= 0);
      if (bad.length > 0 && Math.min(...bad) !== step) goTo(Math.min(...bad));
      // Move focus to the first problem so keyboard and screen-reader users find it.
      else focusFirstProblem();
    });
  }

  const selectedCurrency = currencies.find((c) => c.code === values.currencyCode);
  const countryName = (code: string) => countries.find((c) => c.code === code)?.name;
  const priceMinor = selectedCurrency
    ? toMinorUnits(values.pricePerKg, selectedCurrency.minorUnits)
    : null;
  const kg = Number(values.capacityKg);
  const kgValid =
    values.capacityKg.trim() !== "" &&
    Number.isFinite(kg) &&
    kg >= LISTING_LIMITS.minCapacityKg &&
    kg <= LISTING_LIMITS.maxCapacityKg;
  const money = (minor: number) =>
    selectedCurrency ? formatMoney(minor, selectedCurrency.code, selectedCurrency.minorUnits) : "";
  const hasPhone = Boolean(values.phone?.trim());
  /** What people will see on the listing. */
  const activeContacts = CONTACT_METHODS.filter((m) =>
    m === "phone" ? hasPhone && values.showPhone : values.contacts[m].enabled,
  );
  const preview: TripPreviewData = {
    from: originCity?.name,
    fromCountry: countryName(values.originCountry),
    to: destinationCity?.name,
    toCountry: countryName(values.destinationCountry),
    date: values.departureDate ? formatDate(values.departureDate) : undefined,
    time: values.departureTime || undefined,
    kg: kgValid ? `${Math.round(kg * 10) / 10} kg` : undefined,
    price: priceMinor && priceMinor > 0 ? money(priceMinor) : undefined,
    total:
      kgValid && priceMinor && priceMinor > 0
        ? money(listingValueMinor(Math.round(kg * 10) / 10, priceMinor))
        : undefined,
    airline: values.airlineName?.trim() || undefined,
    contacts: activeContacts,
  };
  const feeNote =
    !coreLocked && freeUntilLabel ? (
      <div className="flex gap-3 rounded-2xl border border-emerald-200 bg-linear-to-br from-emerald-50 to-white p-4 text-emerald-950">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <SparklesIcon className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold">Listing fee: free</p>
          <p className="mt-0.5 text-sm">
            Publishing is free during our launch trial, until {freeUntilLabel}.
          </p>
        </div>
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
    );

  const current = STEPS[step];
  // "Please fix…" goes away once every highlighted field has been fixed.
  const shownFormError =
    formError === FIX_FIELDS && Object.keys(errors).length === 0 ? undefined : formError;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-6 [&_input:not([type=checkbox]):not(:disabled):hover]:border-sky/60 [&_select:not(:disabled):hover]:border-sky/60 [&_textarea:hover]:border-sky/60"
    >
      <div ref={topRef} className="scroll-mt-24">
        <Progress
          step={step}
          reached={reached}
          progress={progress}
          stepDone={stepDone}
          needsAttention={(i) => i <= reached && i !== step && !stepOk[i] && i < reached}
          onJump={(i) => goTo(i)}
        />
      </div>

      {shownFormError && <FormAlert>{shownFormError}</FormAlert>}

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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section
          aria-labelledby={`${uid}-step-${step}`}
          className="min-w-0 overflow-hidden rounded-3xl border border-navy/10 bg-white shadow-lg shadow-navy/5"
        >
          <StepHeader id={`${uid}-step-${step}`} index={step} />

          {/* Every step stays mounted so nothing typed is lost; only the current one shows. */}
          <div className="p-5 sm:p-8">
            <div hidden={step !== 0} className={stepPanel(step === 0)}>
              <Stop
                icon={PlaneTakeoffIcon}
                eyebrow="From"
                title={originCity?.name ?? "Departure"}
                filled={Boolean(originCity)}
              >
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
              </Stop>

              <div aria-hidden="true" className="flex items-center gap-3 py-1 pl-7">
                <span className="h-8 border-l-2 border-dashed border-sky/50" />
                <span className="inline-flex size-7 items-center justify-center rounded-full bg-sky-mist text-sky-ink ring-1 ring-sky/20">
                  <ArrowDownIcon className="size-3.5" />
                </span>
              </div>

              <Stop
                icon={PlaneLandingIcon}
                eyebrow="To"
                title={destinationCity?.name ?? "Destination"}
                filled={Boolean(destinationCity)}
              >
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
              </Stop>
              <p className="mt-4 text-xs text-muted-foreground">
                Only countries open for listings are shown. We add routes after reviewing local
                rules.
              </p>
            </div>

            <div hidden={step !== 1} className={stepPanel(step === 1)}>
              <Group icon={PlaneTakeoffIcon} title="Your flight">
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
                      (arrivalBeforeDeparture ? "Arrival can’t be before departure" : undefined) ??
                      errors.arrivalDate
                    }
                  />
                </div>
              </Group>
              <Group icon={InboxIcon} title="Enquiries" className="mt-4">
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label="Last day for enquiries"
                    type="date"
                    value={values.enquiryDeadline}
                    onChange={(e) => set("enquiryDeadline", e.target.value)}
                    max={values.departureDate || undefined}
                    error={
                      (deadlineAfterDeparture
                        ? "The last day for enquiries can’t be after your departure date. Nobody can hand you anything once you’ve flown."
                        : undefined) ?? errors.enquiryDeadline
                    }
                    hint="On or before your departure date."
                    required
                  />
                  <DeadlineNote
                    departure={values.departureDate}
                    deadline={deadlineAfterDeparture ? "" : values.enquiryDeadline}
                  />
                </div>
              </Group>
            </div>

            <div hidden={step !== 2} className={stepPanel(step === 2)}>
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
              <div
                aria-live="polite"
                className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-sky/20 bg-linear-to-br from-sky-mist to-white px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-white text-sky-ink shadow-xs ring-1 ring-sky/15">
                    <LuggageIcon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy">If all your space is booked</p>
                    <p className="text-xs text-muted-foreground">
                      {preview.kg && preview.price
                        ? `${preview.kg} × ${preview.price}`
                        : "Enter the space and price to see the total"}
                    </p>
                  </div>
                </div>
                <p className="text-xl font-bold text-navy tabular-nums">{preview.total ?? "—"}</p>
              </div>
              {feeNote && <div className="mt-4">{feeNote}</div>}
            </div>

            <div hidden={step !== 3} className={cn(stepPanel(step === 3), "space-y-5")}>
              <FormField
                label="Airline (optional)"
                value={values.airlineName}
                maxLength={LISTING_LIMITS.maxAirlineLength}
                onChange={(e) => set("airlineName", e.target.value)}
                error={errors.airlineName}
              />
              <p className="-mt-2 text-sm leading-6 text-muted-foreground">
                Some airlines, including Emirates, don’t allow you to carry items for other people.{" "}
                <Link
                  href={guides.airlineRules.path}
                  target="_blank"
                  className="font-medium text-navy underline underline-offset-4"
                >
                  Check yours
                </Link>{" "}
                before you publish.
              </p>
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
            </div>

            <div hidden={step !== 4} className={cn(stepPanel(step === 4), "space-y-3")}>
              {errors.contacts && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {errors.contacts}
                </p>
              )}
              <ContactTile method="email" enabled={values.contacts.email.enabled}>
                <Checkbox
                  checked={values.contacts.email.enabled}
                  onChange={(checked) =>
                    setContact(
                      "email",
                      checked ? { enabled: true } : { enabled: false, consent: false },
                    )
                  }
                >
                  <span className="font-medium text-navy">{CONTACT_METHOD_LABELS.email}</span>
                </Checkbox>
                {values.contacts.email.enabled && (
                  <div className="mt-3 space-y-3 pl-7">
                    <FormField
                      label="Email address"
                      type="email"
                      autoComplete="email"
                      value={values.contacts.email.value}
                      onChange={(e) => setContact("email", { value: e.target.value })}
                      error={errors["contacts.email.value"]}
                      hint="The address people can email you at"
                    />
                    <Checkbox
                      checked={values.contacts.email.consent}
                      onChange={(checked) => setContact("email", { consent: checked })}
                      error={errors["contacts.email.consent"]}
                    >
                      I agree to show my email address on my public listing, where anyone viewing it
                      can see it.
                    </Checkbox>
                  </div>
                )}
              </ContactTile>
              <ContactTile
                method="messaging"
                enabled={values.contacts.messaging.enabled}
                badge="Most private"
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
                    Signed-in members message you on PassengerParcel without seeing your contact
                    details. You can block or report anyone.
                  </span>
                </Checkbox>
                {values.contacts.messaging.enabled && (
                  <div className="mt-3 pl-7">
                    <Checkbox
                      checked={values.contacts.messaging.consent}
                      onChange={(checked) => setContact("messaging", { consent: checked })}
                      error={errors["contacts.messaging.consent"]}
                    >
                      I agree to receive messages about this listing from signed-in members, and to
                      get an email when a new message arrives.
                    </Checkbox>
                  </div>
                )}
              </ContactTile>
              <ContactTile method="phone" enabled={Boolean(values.showPhone)}>
                <div className="space-y-3">
                  <FormField
                    label="Phone Number (Optional)"
                    type="tel"
                    autoComplete="tel"
                    value={values.phone}
                    onChange={(e) => setPhone({ phone: e.target.value })}
                    error={errors.phone}
                    hint="With country code, e.g. +44 7911 123456"
                  />
                  <Checkbox
                    checked={Boolean(values.showPhone)}
                    disabled={!hasPhone}
                    onChange={(checked) => setPhone({ showPhone: checked })}
                  >
                    <span className="font-medium text-navy">
                      Display my phone number on this listing
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {values.showPhone
                        ? "Anyone viewing your listing can see it."
                        : "Off: only you can see your number."}
                    </span>
                  </Checkbox>
                </div>
              </ContactTile>
            </div>

            <div hidden={step !== LAST} className={cn(stepPanel(step === LAST), "space-y-5")}>
              <div className="xl:hidden">
                <TripPreview data={preview} />
              </div>
              <dl className="divide-y overflow-hidden rounded-2xl border">
                <ReviewRow label="Route" onEdit={() => goTo(0)}>
                  {preview.from && preview.to ? `${preview.from} → ${preview.to}` : "Not set"}
                </ReviewRow>
                <ReviewRow label="Dates" onEdit={() => goTo(1)}>
                  {preview.date ? (
                    <>
                      Departs {formatDate(values.departureDate, "long")}
                      {preview.time && <> at {preview.time}</>}
                      {values.enquiryDeadline && !deadlineAfterDeparture && (
                        <span className="block text-muted-foreground">
                          Enquiries until {formatDate(values.enquiryDeadline, "long")}
                        </span>
                      )}
                    </>
                  ) : (
                    "Not set"
                  )}
                </ReviewRow>
                <ReviewRow label="Space & price" onEdit={() => goTo(2)}>
                  {preview.kg && preview.price
                    ? `${preview.kg} at ${preview.price} per kg`
                    : "Not set"}
                </ReviewRow>
                <ReviewRow label="Trip details" onEdit={() => goTo(3)}>
                  {[
                    preview.airline,
                    values.description?.trim() && "Description added",
                    values.routeNotes?.trim() && "Route notes added",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "None added (optional)"}
                </ReviewRow>
                <ReviewRow label="Contact" onEdit={() => goTo(4)}>
                  {activeContacts.length > 0
                    ? activeContacts.map((m) => CONTACT_METHOD_LABELS[m]).join(", ")
                    : "Not set"}
                  {hasPhone && !values.showPhone && (
                    <span className="block text-muted-foreground">
                      Phone number saved, not displayed
                    </span>
                  )}
                </ReviewRow>
              </dl>
              {feeNote}
              <div className="rounded-2xl border border-navy/10 bg-sky-mist/40 p-4 sm:p-5">
                <Checkbox
                  checked={values.acceptTerms}
                  onChange={(checked) => set("acceptTerms", checked)}
                  error={errors.acceptTerms}
                >
                  I confirm this is my own trip, the details are accurate, and I will follow
                  airline, customs and local rules. I won’t carry anything I can’t inspect, and I’ve
                  read the{" "}
                  <Link
                    href="/legal/prohibited-items"
                    className="font-medium text-sky-ink underline"
                    target="_blank"
                  >
                    prohibited items and content rules
                  </Link>
                  .
                </Checkbox>
              </div>
              {mode === "create" && (
                <p className="text-xs text-muted-foreground">
                  {freeUntilLabel
                    ? "Next, you’ll publish it for free. Most listings go live straight away; some are checked by our team first."
                    : "Next, you’ll see the listing fee and pay it. Most listings go live as soon as they’re paid; some are checked by our team first."}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-4 sm:px-8">
            {step > 0 ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => goTo(step - 1)}
                className="rounded-full"
              >
                <ArrowLeftIcon className="size-4" aria-hidden="true" /> Back
              </Button>
            ) : (
              <Link
                href="/dashboard/listings"
                className="px-3 text-sm font-medium text-muted-foreground hover:text-navy"
              >
                Cancel
              </Link>
            )}
            <p className="order-last hidden w-full text-xs text-muted-foreground sm:order-none sm:block sm:w-auto sm:flex-1 sm:text-center">
              {current.tip}
            </p>
            {step < LAST ? (
              // Distinct keys: if React reused this button as the submit button, the
              // click that moves to the last step would also submit the form.
              <Button
                key="continue"
                type="button"
                size="lg"
                onClick={next}
                className="rounded-full px-6"
              >
                Continue <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                key="submit"
                type="submit"
                size="lg"
                disabled={pending}
                className="rounded-full px-6 shadow-md shadow-navy/20"
              >
                {pending ? (
                  <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckIcon className="size-4" aria-hidden="true" />
                )}
                {mode === "create" ? "Save listing" : "Save changes"}
              </Button>
            )}
          </div>
        </section>

        <aside className="hidden xl:block">
          <div className="sticky top-24 space-y-4">
            <TripPreview data={preview} />
            <p className="px-1 text-xs leading-5 text-muted-foreground">
              This is how the key details of your trip will look to people searching your route.
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}

const stepPanel = (active: boolean) =>
  cn(active && "animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none");

/** "Step 2 of 6", the step list and the overall progress bar. */
function Progress({
  step,
  reached,
  progress,
  stepDone,
  needsAttention,
  onJump,
}: {
  step: number;
  reached: number;
  progress: number;
  stepDone: (i: number) => boolean;
  needsAttention: (i: number) => boolean;
  onJump: (i: number) => void;
}) {
  return (
    <div className="rounded-3xl border border-navy/10 bg-linear-to-br from-white via-white to-sky-mist p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="font-medium text-navy">
          <span className="text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </span>
          <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
            ·
          </span>
          {STEPS[step].title}
        </p>
        <p className="text-xs font-semibold text-sky-ink tabular-nums">{progress}% complete</p>
      </div>
      <div
        role="progressbar"
        aria-label="Listing progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-navy/10"
      >
        <div
          className="h-full rounded-full bg-linear-to-r from-sky to-navy transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.max(progress, 3)}%` }}
        />
      </div>

      <nav aria-label="Listing steps" className="mt-4">
        <ol className="grid grid-cols-6 gap-1">
          {STEPS.map((s, i) => {
            const active = i === step;
            const done = !active && stepDone(i);
            const attention = !active && needsAttention(i);
            const open = i <= reached;
            const Icon = s.icon;
            const status = active
              ? "current step"
              : attention
                ? "needs attention"
                : done
                  ? "completed"
                  : open
                    ? "not finished"
                    : "not started";
            return (
              <li key={s.title} className="relative flex justify-center">
                {i > 0 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-5 right-1/2 left-[-50%] hidden h-0.5 -translate-y-1/2 rounded-full sm:block",
                      i <= reached ? "bg-sky" : "bg-navy/10",
                    )}
                  />
                )}
                <button
                  type="button"
                  disabled={!open || active}
                  onClick={() => onJump(i)}
                  aria-current={active ? "step" : undefined}
                  className="group relative flex flex-col items-center gap-1.5 rounded-xl px-1 outline-none focus-visible:ring-3 focus-visible:ring-sky/30 disabled:cursor-default"
                >
                  <span
                    className={cn(
                      "inline-flex size-8 items-center justify-center rounded-full text-xs font-semibold transition-all duration-300 sm:size-10",
                      active && "scale-105 bg-navy text-white shadow-md ring-4 ring-sky/25",
                      done && "bg-sky text-white group-hover:bg-sky-ink",
                      attention && "bg-amber-50 text-amber-700 ring-2 ring-amber-300",
                      !active &&
                        !done &&
                        !attention &&
                        (open
                          ? "bg-white text-navy ring-1 ring-navy/20 group-hover:ring-sky"
                          : "bg-white text-muted-foreground ring-1 ring-border"),
                    )}
                  >
                    {done ? (
                      <CheckIcon className="size-4 sm:size-5" aria-hidden="true" />
                    ) : active ? (
                      <Icon className="size-4 sm:size-[18px]" aria-hidden="true" />
                    ) : (
                      i + 1
                    )}
                  </span>
                  {/* On phones the title is for screen readers only; the number shows. */}
                  <span
                    className={cn(
                      "sr-only text-center text-[11px] leading-tight font-medium md:not-sr-only md:block",
                      active ? "text-navy" : open ? "text-navy/70" : "text-muted-foreground",
                    )}
                  >
                    {" "}
                    {s.title}
                  </span>
                  <span className="sr-only">
                    {" "}
                    (step {i + 1} of {STEPS.length}, {status})
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

/** The navy band at the top of each step. */
function StepHeader({ id, index }: { id: string; index: number }) {
  const s = STEPS[index];
  const Icon = s.icon;
  return (
    <div className="relative overflow-hidden bg-linear-to-br from-navy via-navy to-navy-deep px-5 py-6 text-white sm:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-sky/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-8 hidden -translate-y-1/2 items-center gap-2 text-sky/60 sm:flex"
      >
        <span className="h-px w-20 border-t-2 border-dashed border-sky/40" />
        <PlaneIcon className="size-5" />
      </div>
      <div className="relative flex items-center gap-4">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-sky ring-1 ring-white/15">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.16em] text-sky uppercase">
            Step {index + 1} · {s.title}
          </p>
          <h2
            id={id}
            tabIndex={-1}
            className="font-display mt-1 text-xl font-semibold outline-none sm:text-2xl"
          >
            {s.heading}
          </h2>
          <p className="mt-1 text-sm text-white/70">{s.description}</p>
        </div>
      </div>
    </div>
  );
}

/** One end of the route: an icon, a label that fills in, and its fields. */
function Stop({
  icon: Icon,
  eyebrow,
  title,
  filled,
  children,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  filled: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 transition-colors sm:p-5",
        filled ? "border-sky/30 bg-sky-mist/50" : "border-navy/10 bg-muted/30",
      )}
    >
      <div className="mb-4 flex items-center gap-3">
        <span
          className={cn(
            "inline-flex size-10 items-center justify-center rounded-xl shadow-xs ring-1 transition-colors",
            filled ? "bg-navy text-white ring-navy" : "bg-white text-navy ring-navy/10",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-ink uppercase">{eyebrow}</p>
          <p
            className={cn(
              "font-display text-lg leading-tight font-semibold",
              filled ? "text-navy" : "text-muted-foreground",
            )}
          >
            {title}
          </p>
        </div>
        {filled && (
          <CheckIcon className="ml-auto size-5 text-emerald-600" aria-label="City chosen" />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/** A tinted group of related fields with a small heading. */
function Group({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border border-navy/10 bg-muted/30 p-4 sm:p-5", className)}>
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-navy">
        <span className="inline-flex size-7 items-center justify-center rounded-lg bg-white text-sky-ink ring-1 ring-sky/15">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
        {title}
      </p>
      {children}
    </div>
  );
}

/** How long people have to get in touch, once both dates are set. */
function DeadlineNote({ departure, deadline }: { departure: string; deadline: string }) {
  if (!departure || !deadline) {
    return (
      <p className="flex items-start gap-2 self-center text-sm text-muted-foreground">
        <ClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        People can contact you until this date.
      </p>
    );
  }
  const days = Math.round((Date.parse(departure) - Date.parse(deadline)) / 86_400_000);
  return (
    <p className="flex items-start gap-2 self-center text-sm text-navy">
      <ClockIcon className="mt-0.5 size-4 shrink-0 text-sky-ink" aria-hidden="true" />
      {days === 0
        ? "Enquiries close on the day you fly."
        : `Enquiries close ${days} ${days === 1 ? "day" : "days"} before you fly.`}
    </p>
  );
}

function ContactTile({
  method,
  enabled,
  badge,
  children,
}: {
  method: ContactMethod;
  enabled: boolean;
  badge?: string;
  children: ReactNode;
}) {
  const Icon = CONTACT_ICONS[method];
  return (
    <div
      className={cn(
        "relative rounded-2xl border p-4 pr-16 transition-all duration-200 sm:p-5 sm:pr-16",
        enabled
          ? "border-sky/40 bg-sky-mist/50 shadow-sm"
          : "border-navy/10 bg-white hover:border-sky/30 hover:bg-sky-mist/20",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-4 right-4 inline-flex size-9 items-center justify-center rounded-xl transition-colors sm:top-5 sm:right-5",
          enabled ? "bg-navy text-white" : "bg-sky-mist text-sky-ink",
        )}
      >
        <Icon className="size-4" />
      </span>
      {badge && (
        <span className="mb-2 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
          {badge}
        </span>
      )}
      {children}
    </div>
  );
}

function ReviewRow({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    // Label above the value on phones, beside it on wider screens.
    <div className="bg-white px-4 py-3.5 sm:flex sm:gap-4 sm:px-5">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:w-32 sm:shrink-0 sm:pt-1">
        {label}
      </dt>
      <dd className="mt-0.5 flex min-w-0 items-start justify-between gap-3 text-sm font-medium text-navy sm:mt-0 sm:flex-1">
        <span className="min-w-0 pt-0.5">{children}</span>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${label.toLowerCase()}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-sky-ink hover:bg-sky-mist"
        >
          <PencilIcon className="size-3" aria-hidden="true" /> Edit
        </button>
      </dd>
    </div>
  );
}

type TripPreviewData = {
  from?: string;
  fromCountry?: string;
  to?: string;
  toCountry?: string;
  date?: string;
  time?: string;
  kg?: string;
  price?: string;
  total?: string;
  airline?: string;
  contacts: ContactMethod[];
};

/** A boarding-pass style preview that fills in as the form is completed. */
function TripPreview({ data }: { data: TripPreviewData }) {
  const ph = "text-white/35";
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-lg ring-1 shadow-navy/10 ring-navy/10">
      <div className="relative overflow-hidden bg-linear-to-br from-navy to-navy-deep p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -bottom-16 size-40 rounded-full bg-sky/25 blur-2xl"
        />
        <p className="relative flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-sky uppercase">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-sky" />
          </span>
          Live preview
        </p>
        <div className="relative mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <div className="min-w-0">
            <p className={cn("truncate text-lg font-bold", !data.from && ph)}>
              {data.from ?? "From"}
            </p>
            <p className="truncate text-xs text-white/60">{data.fromCountry ?? "Country"}</p>
          </div>
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-white/10 text-sky ring-1 ring-white/15">
            <PlaneIcon className="size-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-right">
            <p className={cn("truncate text-lg font-bold", !data.to && ph)}>{data.to ?? "To"}</p>
            <p className="truncate text-xs text-white/60">{data.toCountry ?? "Country"}</p>
          </div>
        </div>
      </div>
      {/* Ticket perforation */}
      <div aria-hidden="true" className="relative h-0">
        <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full bg-background ring-1 ring-navy/10" />
        <span className="absolute -top-2.5 -right-2.5 size-5 rounded-full bg-background ring-1 ring-navy/10" />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-dashed border-navy/15 px-5 py-4 text-sm">
        <PreviewItem
          label="Departs"
          value={data.date && `${data.date}${data.time ? ` · ${data.time}` : ""}`}
          wide
        />
        <PreviewItem label="Space" value={data.kg} />
        <PreviewItem label="Price" value={data.price && `${data.price}/kg`} />
        {data.airline && <PreviewItem label="Airline" value={data.airline} wide />}
      </dl>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5">
        <p className="text-xs text-muted-foreground">
          {data.total ? (
            <>
              Up to <span className="font-semibold text-navy">{data.total}</span>
            </>
          ) : (
            "Total appears here"
          )}
        </p>
        <ul className="flex gap-1" aria-label="Contact options">
          {data.contacts.length === 0 ? (
            <li className="text-xs text-muted-foreground">No contact yet</li>
          ) : (
            data.contacts.map((m) => {
              const Icon = CONTACT_ICONS[m];
              return (
                <li
                  key={m}
                  title={CONTACT_METHOD_LABELS[m]}
                  className="inline-flex size-7 items-center justify-center rounded-full bg-sky-mist text-navy"
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">{CONTACT_METHOD_LABELS[m]}</span>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

function PreviewItem({ label, value, wide }: { label: string; value?: string; wide?: boolean }) {
  return (
    <div className={cn(wide && "col-span-2")}>
      <dt className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className={cn("font-semibold", value ? "text-navy" : "text-muted-foreground/60")}>
        {value ?? "—"}
      </dd>
    </div>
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
        <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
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
  disabled,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  disabled?: boolean;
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
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-navy disabled:cursor-not-allowed"
        />
        <label htmlFor={id} className="cursor-pointer text-sm leading-6">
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
    <div aria-live="polite" className="rounded-2xl border border-sky/30 bg-sky-mist/40 p-4">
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
