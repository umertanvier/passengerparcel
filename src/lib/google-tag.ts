/**
 * Loads Google's tag and sends page views. Call only after consent.
 *
 * Google's tag reads the real address, title and referrer by itself, and its
 * "Enhanced measurement" (switched on in the GA4 property, outside this code)
 * reports page changes, scrolling, clicks and forms, even with
 * send_page_view: false. So the tag is kept switched off with Google's own
 * ga-disable flag, and switched on only for the instant our own cleaned page
 * view is handed over. The tag handles that call synchronously once loaded.
 */
import { CONSENT_DAYS, type PageView } from "@/lib/analytics";

const TAG_URL = "https://www.googletagmanager.com/gtag/js";

type TagWindow = Window & {
  dataLayer?: unknown[];
  [flag: `ga-disable-${string}`]: boolean | undefined;
};

let status: "idle" | "loading" | "ready" = "idle";
let waiting: PageView[] = [];

const win = () => window as unknown as TagWindow;

// Google's tag only accepts `arguments` objects here, not arrays.
function gtag(..._args: unknown[]): void;
function gtag() {
  // eslint-disable-next-line prefer-rest-params
  win().dataLayer!.push(arguments);
}

function send(id: string, view: PageView) {
  const page = {
    page_location: view.location,
    page_title: view.title,
    page_referrer: view.referrer,
  };
  gtag("set", page);
  win()[`ga-disable-${id}`] = false;
  try {
    gtag("event", "page_view", { send_to: id, ...page });
  } finally {
    win()[`ga-disable-${id}`] = true;
  }
}

/**
 * The tag starts a moment after its script has loaded, and loses anything sent
 * before that. It announces the start by adding "gtm.dom" to the data layer.
 */
function whenStarted(then: () => void, triesLeft = 100) {
  const started = win().dataLayer?.some(
    (entry) => (entry as { event?: unknown } | undefined)?.event === "gtm.dom",
  );
  if (started || triesLeft === 0) setTimeout(then, 0);
  else setTimeout(() => whenStarted(then, triesLeft - 1), 50);
}

function load(id: string, first: PageView) {
  status = "loading";
  win()[`ga-disable-${id}`] = true;
  win().dataLayer = [];
  gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  gtag("js", new Date());
  // The tag ignores these two in "config", but follows them in "set".
  gtag("set", { cookie_expires: CONSENT_DAYS * 86_400, cookie_flags: "SameSite=Lax;Secure" });
  gtag("config", id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: first.location,
    page_title: first.title,
    page_referrer: first.referrer,
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `${TAG_URL}?id=${encodeURIComponent(id)}`;
  script.onload = () =>
    whenStarted(() => {
      status = "ready";
      for (const view of waiting.splice(0)) send(id, view);
    });
  script.onerror = () => {
    // Blocked or offline: the site works the same. The next page view retries.
    status = "idle";
    waiting = [];
    script.remove();
  };
  document.head.append(script);
}

export function sendPageView(id: string, view: PageView) {
  if (status === "ready") return send(id, view);
  waiting.push(view);
  if (status === "idle") load(id, view);
}

/** Consent refused or withdrawn: drop anything unsent and delete Google's cookies. */
export function stopAnalytics(id: string) {
  waiting = [];
  win()[`ga-disable-${id}`] = true;
  const names = document.cookie
    .split("; ")
    .map((c) => c.split("=")[0])
    .filter((n) => n === "_ga" || n.startsWith("_ga_"));
  const labels = location.hostname.split(".");
  const domains = ["", ...labels.map((_, i) => `; domain=${labels.slice(i).join(".")}`)];
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}
