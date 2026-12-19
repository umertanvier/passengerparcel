"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  InfoIcon,
  LoaderIcon,
  MailIcon,
  MessagesSquareIcon,
  PackageIcon,
  PhoneIcon,
  RouteIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormAlert, FormField } from "@/components/forms/form-field";
import { CityCombobox, type CityOption } from "@/components/listings/city-combobox";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { CONTACT_METHOD_LABELS } from "@/lib/listing-rules";
import {
  PARCEL_DECLARATIONS,
  PARCEL_LIMITS,
  type ParcelDeclaration,
  type ParcelRequestInput,
} from "@/lib/validation/parcel-request";
import {
  createParcelRequestAction,
  updateParcelRequestAction,
} from "@/app/dashboard/parcels/actions";

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-[15px] shadow-xs outline-none transition-colors focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive";
const textareaClass =
  "w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[15px] shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-sky focus-visible:ring-3 focus-visible:ring-sky/25 aria-invalid:border-destructive";

type Values = {
  originCountry: string;
  destinationCountry: string;
  itemName: string;
  contents: string;
  weightKg: string;
  neededByDate: string;
  budget: string;
  currencyCode: string;
  notes: string;
  contacts: ParcelRequestInput["contacts"];
  phone: string;
  showPhone: boolean;
  acceptTerms: boolean;
} & Record<ParcelDeclaration, boolean>;

const DECLARATION_KEYS = Object.keys(PARCEL_DECLARATIONS) as ParcelDeclaration[];

function initialValues(initial: Partial<ParcelRequestInput> | undefined, currency: string): Values {
  return {
    originCountry: initial?.originCountry ?? "",
    destinationCountry: initial?.destinationCountry ?? "",
    itemName: initial?.itemName ?? "",
    contents: initial?.contents ?? "",
    weightKg: initial?.weightKg !== undefined ? String(initial.weightKg) : "",
    neededByDate: initial?.neededByDate ?? "",
    budget: initial?.budget ?? "",
    currencyCode: initial?.currencyCode ?? currency,
    notes: initial?.notes ?? "",
    contacts: {
      email: { enabled: false, value: "", consent: false, ...initial?.contacts?.email },
      messaging: { enabled: true, value: "", consent: false, ...initial?.contacts?.messaging },
    },
    phone: initial?.phone ?? "",
    showPhone: initial?.showPhone ?? false,
    // The declarations and rules are confirmed again on every save.
    acceptTerms: false,
    ...(Object.fromEntries(DECLARATION_KEYS.map((k) => [k, false])) as Record<
      ParcelDeclaration,
      boolean
    >),
  };
}

export function ParcelRequestForm({
  mode,
  requestId,
  countries,
  currencies,
  earliestDate,
  latestDate,
  initial,
  initialCities,
}: {
  mode: "create" | "edit";
  requestId?: string;
  countries: { code: string; name: string }[];
  currencies: { code: string; name: string }[];
  earliestDate: string;
  latestDate: string;
  initial?: Partial<ParcelRequestInput>;
  initialCities?: { origin: CityOption | null; destination: CityOption | null };
}) {
  const router = useRouter();
  const [values, setValues] = useState(() => initialValues(initial, currencies[0]?.code ?? "USD"));
  const [originCity, setOriginCity] = useState<CityOption | null>(initialCities?.origin ?? null);
  const [destinationCity, setDestinationCity] = useState<CityOption | null>(
    initialCities?.destination ?? null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, start] = useAction(setFormError);

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const setContact = (method: "email" | "messaging", patch: Partial<Values["contacts"]["email"]>) =>
    setValues((v) => ({
      ...v,
      contacts: { ...v.contacts, [method]: { ...v.contacts[method], ...patch } },
    }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    setErrors({});
    const input = {
      ...values,
      originCityId: originCity?.id ?? 0,
      destinationCityId: destinationCity?.id ?? 0,
      weightKg: values.weightKg,
    };
    start(async () => {
      const res =
        mode === "edit" && requestId
          ? await updateParcelRequestAction(requestId, input)
          : await createParcelRequestAction(input);
      if (!res.ok) {
        setFormError(res.formError);
        setErrors(res.fieldErrors ?? {});
        // Take the sender to the first problem.
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>("[aria-invalid='true'], [role='alert']")
            ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        );
        return;
      }
      if (res.data.heldForReview) {
        router.push(`/dashboard/parcels?held=1`);
      } else {
        router.push(`/parcels/${res.data.slug}`);
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {formError && <FormAlert>{formError}</FormAlert>}

      <Section icon={RouteIcon} number={1} title="Where it’s going">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-3">
            <SelectField
              label="From country"
              value={values.originCountry}
              error={errors.originCountry}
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
              label="From city"
              countryCode={values.originCountry}
              value={originCity}
              onChange={setOriginCity}
              error={errors.originCityId}
            />
          </div>
          <div className="space-y-3">
            <SelectField
              label="To country"
              value={values.destinationCountry}
              error={errors.destinationCountry}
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
              label="To city"
              countryCode={values.destinationCountry}
              value={destinationCity}
              onChange={setDestinationCity}
              error={errors.destinationCityId}
            />
          </div>
        </div>
        <FormField
          label="Needed there by"
          type="date"
          min={earliestDate}
          max={latestDate}
          value={values.neededByDate}
          onChange={(e) => set("neededByDate", e.target.value)}
          error={errors.neededByDate}
          hint="The last day it can arrive. Your request ends after this date."
          className="sm:max-w-xs"
        />
      </Section>

      <Section icon={PackageIcon} number={2} title="What you’re sending">
        <FormField
          label="What is it?"
          value={values.itemName}
          maxLength={PARCEL_LIMITS.maxItemNameLength}
          onChange={(e) => set("itemName", e.target.value)}
          error={errors.itemName}
          hint="A short title, e.g. Children’s clothing, or Documents in a clear folder"
        />
        <TextAreaField
          label="Everything that will be in the parcel"
          value={values.contents}
          max={PARCEL_LIMITS.maxContentsLength}
          rows={4}
          onChange={(v) => set("contents", v)}
          error={errors.contents}
          hint="List every item, so a traveller knows exactly what they’d carry. Don’t include contact details here."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Approximate weight (kg)"
            type="number"
            inputMode="decimal"
            min={PARCEL_LIMITS.minWeightKg}
            max={PARCEL_LIMITS.maxWeightKg}
            step={0.1}
            value={values.weightKg}
            onChange={(e) => set("weightKg", e.target.value)}
            error={errors.weightKg}
            hint={`Up to ${PARCEL_LIMITS.maxWeightKg} kg per request`}
          />
        </div>
        <p className="flex items-start gap-2 rounded-xl border border-sky/25 bg-sky-mist px-4 py-3 text-sm leading-6 text-navy">
          <InfoIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <span>
            {PARCEL_LIMITS.maxWeightKg} kg is PassengerParcel’s own limit for one request, not an
            airline allowance. What a traveller can carry depends on their airline and ticket, so
            check with them before you agree.
          </span>
        </p>
      </Section>

      <Section icon={UserRoundIcon} number={3} title="Budget and handover" optional>
        <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
          <FormField
            label="Your budget in total (optional)"
            inputMode="decimal"
            value={values.budget}
            onChange={(e) => set("budget", e.target.value)}
            error={errors.budget}
            hint="Leave it empty to hear offers. You agree the final amount with the traveller."
          />
          <SelectField
            label="Currency"
            value={values.currencyCode}
            error={errors.currencyCode}
            onChange={(v) => set("currencyCode", v)}
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <TextAreaField
          label="Handover notes (optional)"
          value={values.notes}
          max={PARCEL_LIMITS.maxNotesLength}
          onChange={(v) => set("notes", v)}
          error={errors.notes}
          hint="Where you could meet to hand it over, and who will collect it at the other end."
        />
      </Section>

      <Section icon={MessagesSquareIcon} number={4} title="How travellers can reach you">
        {errors.contacts && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errors.contacts}
          </p>
        )}
        <ContactBox icon={MessagesSquareIcon} badge="Most private">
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
              Signed-in members message you on PassengerParcel without seeing your contact details.
            </span>
          </Checkbox>
          {values.contacts.messaging.enabled && (
            <div className="mt-3 pl-7">
              <Checkbox
                checked={values.contacts.messaging.consent}
                onChange={(checked) => setContact("messaging", { consent: checked })}
                error={errors["contacts.messaging.consent"]}
              >
                I agree to receive messages about this request from signed-in members, and to get an
                email when a new message arrives.
              </Checkbox>
            </div>
          )}
        </ContactBox>
        <ContactBox icon={MailIcon}>
          <Checkbox
            checked={values.contacts.email.enabled}
            onChange={(checked) =>
              setContact("email", checked ? { enabled: true } : { enabled: false, consent: false })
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
              />
              <Checkbox
                checked={values.contacts.email.consent}
                onChange={(checked) => setContact("email", { consent: checked })}
                error={errors["contacts.email.consent"]}
              >
                I agree to show my email address on my public request, where anyone viewing it can
                see it.
              </Checkbox>
            </div>
          )}
        </ContactBox>
        <ContactBox icon={PhoneIcon}>
          <FormField
            label="Phone number (optional)"
            type="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(e) => {
              const phone = e.target.value;
              setValues((v) => ({ ...v, phone, showPhone: phone.trim() ? v.showPhone : false }));
            }}
            error={errors.phone}
            hint="With country code, e.g. +44 7911 123456"
          />
          <div className="mt-3">
            <Checkbox
              checked={values.showPhone}
              disabled={!values.phone.trim()}
              onChange={(checked) => set("showPhone", checked)}
            >
              <span className="font-medium text-navy">Display my phone number on this request</span>
              <span className="block text-sm text-muted-foreground">
                {values.showPhone
                  ? "Anyone viewing your request can see it."
                  : "Off: only you can see your number."}
              </span>
            </Checkbox>
          </div>
        </ContactBox>
      </Section>

      <Section icon={ShieldCheckIcon} number={5} title="Your declarations">
        <p className="text-sm text-muted-foreground">
          Travellers rely on these. Tick each one to confirm it’s true.
        </p>
        <div className="space-y-3">
          {DECLARATION_KEYS.map((key) => (
            <Checkbox
              key={key}
              checked={values[key]}
              onChange={(checked) => set(key, checked)}
              error={errors[key]}
            >
              {PARCEL_DECLARATIONS[key]}
            </Checkbox>
          ))}
          <div className="border-t pt-3">
            <Checkbox
              checked={values.acceptTerms}
              onChange={(checked) => set("acceptTerms", checked)}
              error={errors.acceptTerms}
            >
              My request follows the{" "}
              <Link
                href="/legal/prohibited-items"
                className="font-medium text-sky-ink underline"
                target="_blank"
              >
                prohibited items and content rules
              </Link>{" "}
              and the{" "}
              <Link
                href="/legal/terms"
                className="font-medium text-sky-ink underline"
                target="_blank"
              >
                Terms of Service
              </Link>
              .
            </Checkbox>
          </div>
        </div>
      </Section>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/dashboard/parcels"
          className="text-center text-sm font-medium text-muted-foreground hover:text-navy"
        >
          Cancel
        </Link>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <Button type="submit" size="lg" className="h-12 rounded-xl px-8" disabled={pending}>
            {pending && <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />}
            {mode === "edit" ? "Save changes" : "Post request, free"}
          </Button>
          {mode === "create" && (
            <p className="text-xs text-muted-foreground">
              Most requests go live straight away. Some are checked by our team first.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

function Section({
  icon: Icon,
  number,
  title,
  optional,
  children,
}: {
  icon: typeof PackageIcon;
  number: number;
  title: string;
  optional?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="group/section rounded-3xl border bg-white p-5 shadow-sm transition-[border-color,box-shadow] duration-300 focus-within:border-amber-300 focus-within:shadow-[0_0_0_4px_rgba(252,211,77,0.18)] sm:p-7"
    >
      <h2 id={id} className="font-display flex items-center gap-3 text-lg font-semibold text-navy">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-100 transition-colors duration-300 group-focus-within/section:bg-amber-300 group-focus-within/section:text-navy group-focus-within/section:ring-amber-400">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span>
          <span className="sr-only">Step {number}: </span>
          {title}
        </span>
        {optional && <span className="text-sm font-normal text-muted-foreground">Optional</span>}
      </h2>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function ContactBox({
  icon: Icon,
  badge,
  children,
}: {
  icon: typeof PackageIcon;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative rounded-2xl border bg-muted/30 p-4 pl-14">
      <span className="absolute top-4 left-4 inline-flex size-8 items-center justify-center rounded-full bg-white text-navy ring-1 ring-border">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {badge && (
        <span className="absolute top-4 right-4 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
          {badge}
        </span>
      )}
      {children}
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  error,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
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
  rows = 3,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  rows?: number;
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
        <span className="text-xs text-muted-foreground tabular-nums">
          {value.length}/{max}
        </span>
      </div>
      <textarea
        id={id}
        rows={rows}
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
          className="mt-1 size-4 shrink-0 cursor-pointer accent-navy disabled:cursor-not-allowed"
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
