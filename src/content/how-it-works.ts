import { BellRingIcon, MessageCircleIcon, PlaneTakeoffIcon, SearchIcon } from "lucide-react";

/** Shared by the homepage and the How It Works page so they never disagree. */
export const travellerSteps = [
  {
    icon: PlaneTakeoffIcon,
    title: "Publish your journey",
    body: "Add your route, departure date, available capacity in kg, your asking price per kg and when you'll stop taking enquiries.",
  },
  {
    icon: MessageCircleIcon,
    title: "Choose how people reach you",
    body: "Pick website messaging or email, and add a phone number if you like. Only what you choose to show is shown.",
  },
  {
    icon: SearchIcon,
    title: "Get discovered",
    body: "Your listing appears in route and date searches until your enquiry deadline or departure, then expires automatically.",
  },
] as const;

export const searcherSteps = [
  {
    icon: SearchIcon,
    title: "Search by route and date",
    body: "Filter by origin, destination, dates, price per kg and capacity, and sort the results however suits you.",
  },
  {
    icon: MessageCircleIcon,
    title: "Contact the traveller directly",
    body: "Use the contact options the traveller chose. Any arrangement is made directly between you, off the platform.",
  },
  {
    icon: BellRingIcon,
    title: "Save searches and get alerts",
    body: "Nothing on your route yet? Save the search and we'll email you when a matching listing is published.",
  },
] as const;
