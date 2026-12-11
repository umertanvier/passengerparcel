import { CalendarIcon, MapPinIcon, PlaneLandingIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceInput } from "@/components/search/place-input";

/**
 * Primary search panel. A plain GET form: it works without JavaScript and
 * produces a shareable /explore URL. Place boxes suggest cities and countries.
 */
export type HeroSearchDefaults = { from?: string; to?: string; date?: string };

export function HeroSearch({ defaults = {} }: { defaults?: HeroSearchDefaults }) {
  return (
    <form
      action="/explore"
      method="get"
      role="search"
      aria-label="Search listings"
      className="grid gap-2 rounded-2xl bg-white p-2 text-foreground shadow-2xl shadow-navy-deep/40 md:grid-cols-[1fr_1fr_0.8fr_auto]"
    >
      <SearchField
        id="hero-from"
        name="from"
        label="From"
        placeholder="City or country"
        icon={MapPinIcon}
        defaultValue={defaults.from}
      />
      <SearchField
        id="hero-to"
        name="to"
        label="To"
        placeholder="City or country"
        icon={PlaneLandingIcon}
        defaultValue={defaults.to}
      />
      <label
        htmlFor="hero-date"
        className="flex flex-col rounded-xl px-4 py-2.5 transition-colors focus-within:bg-sky-mist hover:bg-muted"
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold text-navy">
          <CalendarIcon className="size-3.5" aria-hidden="true" /> Departing
        </span>
        <input
          id="hero-date"
          name="date"
          type="date"
          defaultValue={defaults.date}
          className="mt-0.5 w-full bg-transparent text-sm text-foreground outline-none"
          aria-describedby="hero-date-hint"
        />
        <span id="hero-date-hint" className="text-[11px] text-muted-foreground">
          Leave empty for any date
        </span>
      </label>
      <Button type="submit" size="lg" className="h-auto min-h-12 gap-2 rounded-xl px-6 text-base">
        <SearchIcon aria-hidden="true" /> Search
      </Button>
    </form>
  );
}

function SearchField({
  name,
  label,
  placeholder,
  icon: Icon,
  defaultValue,
}: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  icon: typeof MapPinIcon;
  defaultValue?: string;
}) {
  return (
    <PlaceInput
      name={name}
      label={label}
      placeholder={placeholder}
      icon={<Icon className="size-3.5" aria-hidden="true" />}
      defaultValue={defaultValue}
      className="flex flex-col rounded-xl px-4 py-2.5 transition-colors focus-within:bg-sky-mist hover:bg-muted"
      labelClassName="flex items-center gap-1.5 text-xs font-semibold text-navy"
      inputClassName="mt-0.5 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
    />
  );
}
