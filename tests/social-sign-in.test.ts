import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DbConnection } from "@/db/create-db";
import { account, user } from "@/db/schema";
import { parseEnv } from "@/env";
import { createAuth, type Auth } from "@/server/auth/create-auth";
import type { EmailMessage } from "@/server/email/templates";
import { socialDisplayName, socialErrorMessage } from "@/lib/social-sign-in";

/**
 * Runs the real Better Auth OAuth flow (start → provider → callback) with
 * Google's and Facebook's servers replaced by a stub, so we can check who
 * gets signed in, created or linked, without real credentials.
 */

const BASE = "http://localhost:3000";
const GOOGLE = { clientId: "google-client", clientSecret: "google-secret" };
const FACEBOOK = { clientId: "fb-client", clientSecret: "fb-secret" };

let conn: DbConnection;
let auth: Auth;
const sent: EmailMessage[] = [];

type GoogleProfile = {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  given_name?: string;
  picture?: string;
};
type FacebookProfile = { id: string; email?: string; name: string; first_name?: string };

/** What the fake provider says about the person signing in. */
let googleProfile: GoogleProfile;
let facebookProfile: FacebookProfile;

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

function fakeProviders(input: RequestInfo | URL): Response {
  const url = new URL(typeof input === "string" ? input : "url" in input ? input.url : input);
  if (url.href.startsWith("https://oauth2.googleapis.com/token")) {
    const idToken = `${b64url({ alg: "RS256" })}.${b64url({
      iss: "https://accounts.google.com",
      aud: GOOGLE.clientId,
      ...googleProfile,
    })}.signature`;
    return json({
      access_token: "google-access",
      id_token: idToken,
      token_type: "Bearer",
      expires_in: 3600,
    });
  }
  if (url.pathname.endsWith("/oauth/access_token")) {
    return json({ access_token: "fb-access", token_type: "bearer", expires_in: 3600 });
  }
  if (url.pathname === "/debug_token") {
    return json({
      data: { is_valid: true, app_id: FACEBOOK.clientId, user_id: facebookProfile.id },
    });
  }
  if (url.pathname === "/me") {
    return json({ ...facebookProfile, picture: { data: { url: "https://example.test/p.jpg" } } });
  }
  throw new Error(`Unexpected outbound request in test: ${url.href}`);
}

/** Minimal cookie jar so the OAuth state and session cookies carry between requests. */
class Browser {
  cookies = new Map<string, string>();
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  store(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (/max-age=0/i.test(line) || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  async request(path: string, init: { method?: string; body?: unknown } = {}) {
    const res = await auth.handler(
      new Request(`${BASE}/api/auth${path}`, {
        method: init.method ?? "GET",
        headers: {
          origin: BASE,
          "content-type": "application/json",
          cookie: this.header(),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
    );
    this.store(res);
    return res;
  }
  get signedIn() {
    return [...this.cookies.keys()].some((k) => k.endsWith("session_token"));
  }
}

/** Starts sign-in (or linking), "approves" at the provider, and follows the callback. */
async function oauth(
  browser: Browser,
  provider: "google" | "facebook",
  mode: "sign-in" | "link" = "sign-in",
) {
  const start =
    mode === "link"
      ? await browser.request("/link-social", {
          method: "POST",
          body: {
            provider,
            callbackURL: "/dashboard/security?linked=1",
            errorCallbackURL: "/dashboard/security",
          },
        })
      : await browser.request("/sign-in/social", {
          method: "POST",
          body: {
            provider,
            callbackURL: "/dashboard",
            newUserCallbackURL: "/dashboard?welcome=1",
            errorCallbackURL: "/sign-in",
          },
        });
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get("state");
  expect(state).toBeTruthy();
  const callback = await browser.request(
    `/callback/${provider}?code=fake-code&state=${encodeURIComponent(state!)}`,
  );
  expect([302, 303]).toContain(callback.status);
  return new URL(callback.headers.get("location")!, BASE);
}

async function findUser(email: string) {
  const [row] = await conn.db.select().from(user).where(eq(user.email, email));
  return row;
}
async function providersOf(userId: string) {
  const rows = await conn.db.select().from(account).where(eq(account.userId, userId));
  return rows.map((r) => r.providerId).sort();
}

async function registerWithPassword(email: string, { verify }: { verify: boolean }) {
  await auth.api.signUpEmail({
    body: { name: "Password Person", email, password: "a-long-password-1" },
  });
  if (verify) {
    const mail = sent.find((m) => m.to === email);
    const link = new URL(mail!.text.match(/https?:\/\/\S+/)![0]);
    await auth.api.verifyEmail({ query: { token: link.searchParams.get("token")! } });
  }
}

beforeAll(async () => {
  conn = createDb({ pgliteDataDir: "memory://" });
  await conn.migrate();
  auth = createAuth({
    db: conn.db,
    baseURL: BASE,
    secret: "test-secret-test-secret-test-secret-00",
    sendEmail: async (m) => {
      sent.unshift(m);
    },
    production: false,
    google: GOOGLE,
    facebook: FACEBOOK,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => fakeProviders(input)),
  );
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await conn.close();
});

beforeEach(() => {
  sent.length = 0;
});

describe("Google sign-in", () => {
  it("creates an account in one step, signed in, with only the first name", async () => {
    googleProfile = {
      sub: "g-1",
      email: "nadia@example.com",
      email_verified: true,
      name: "Nadia Rahman Khan",
      given_name: "Nadia",
      picture: "https://example.test/nadia.jpg",
    };
    const browser = new Browser();
    const landed = await oauth(browser, "google");

    expect(landed.pathname + landed.search).toBe("/dashboard?welcome=1");
    expect(browser.signedIn).toBe(true);
    const created = await findUser("nadia@example.com");
    expect(created.name).toBe("Nadia");
    expect(created.emailVerified).toBe(true);
    expect(created.image).toBeNull();
    expect(await providersOf(created.id)).toEqual(["google"]);
    expect(sent).toHaveLength(0); // Google already confirmed the email
  });

  it("signs the same person in again without creating a second account", async () => {
    const browser = new Browser();
    const landed = await oauth(browser, "google");
    expect(landed.pathname + landed.search).toBe("/dashboard");
    const rows = await conn.db.select().from(user).where(eq(user.email, "nadia@example.com"));
    expect(rows).toHaveLength(1);
  });

  it("stores the provider's tokens encrypted", async () => {
    const created = await findUser("nadia@example.com");
    const [row] = await conn.db.select().from(account).where(eq(account.userId, created.id));
    expect(row.accessToken).toBeTruthy();
    expect(row.accessToken).not.toBe("google-access");
  });

  it("joins an existing password account with the same confirmed email", async () => {
    await registerWithPassword("omar@example.com", { verify: true });
    googleProfile = {
      sub: "g-2",
      email: "omar@example.com",
      email_verified: true,
      name: "Omar Farouk",
      given_name: "Omar",
    };
    const browser = new Browser();
    const landed = await oauth(browser, "google");

    expect(landed.pathname).toBe("/dashboard");
    expect(browser.signedIn).toBe(true);
    const existing = await findUser("omar@example.com");
    expect(existing.name).toBe("Password Person"); // their chosen name is kept
    expect(await providersOf(existing.id)).toEqual(["credential", "google"]);
  });

  it("won't join an account whose email was never confirmed (stops account pre-hijacking)", async () => {
    await registerWithPassword("lena@example.com", { verify: false });
    googleProfile = { sub: "g-3", email: "lena@example.com", email_verified: true, name: "Lena" };
    const browser = new Browser();
    const landed = await oauth(browser, "google");

    expect(landed.pathname).toBe("/sign-in");
    expect(landed.searchParams.get("error")).toBe("account_not_linked");
    expect(browser.signedIn).toBe(false);
    const existing = await findUser("lena@example.com");
    expect(await providersOf(existing.id)).toEqual(["credential"]);
  });

  it("refuses suspended accounts", async () => {
    googleProfile = { sub: "g-4", email: "banned@example.com", email_verified: true, name: "B" };
    await oauth(new Browser(), "google");
    const created = await findUser("banned@example.com");
    await conn.db.update(user).set({ banned: true }).where(eq(user.id, created.id));

    const browser = new Browser();
    const landed = await oauth(browser, "google");
    expect(landed.searchParams.get("error")).toBe("BANNED_USER");
    expect(browser.signedIn).toBe(false);
  });
});

describe("Facebook sign-in", () => {
  it("creates an account, signs in, and emails a link to confirm the address", async () => {
    facebookProfile = {
      id: "fb-1",
      email: "tariq@example.com",
      name: "Tariq Mahmood",
      first_name: "Tariq",
    };
    const browser = new Browser();
    const landed = await oauth(browser, "facebook");

    expect(landed.pathname + landed.search).toBe("/dashboard?welcome=1");
    expect(browser.signedIn).toBe(true);
    const created = await findUser("tariq@example.com");
    expect(created.name).toBe("Tariq");
    expect(created.image).toBeNull();
    expect(created.emailVerified).toBe(false); // Facebook doesn't confirm emails
    expect(sent[0]?.to).toBe("tariq@example.com");
    expect(sent[0]?.subject).toMatch(/Confirm your email/);
  });

  it("never joins an existing account automatically", async () => {
    facebookProfile = { id: "fb-2", email: "omar@example.com", name: "Omar F" };
    const browser = new Browser();
    const landed = await oauth(browser, "facebook");

    expect(landed.searchParams.get("error")).toBe("account_not_linked");
    expect(browser.signedIn).toBe(false);
    const existing = await findUser("omar@example.com");
    expect(await providersOf(existing.id)).toEqual(["credential", "google"]);
  });

  it("reports a missing email instead of creating an account", async () => {
    facebookProfile = { id: "fb-3", name: "No Email" };
    const landed = await oauth(new Browser(), "facebook");
    expect(landed.searchParams.get("error")).toBe("email_not_found");
  });
});

describe("connecting and disconnecting", () => {
  async function signedInWithPassword(email: string) {
    await registerWithPassword(email, { verify: true });
    const browser = new Browser();
    const res = await browser.request("/sign-in/email", {
      method: "POST",
      body: { email, password: "a-long-password-1" },
    });
    expect(res.status).toBe(200);
    return browser;
  }

  it("connects Google to a signed-in account with the same email", async () => {
    const browser = await signedInWithPassword("ines@example.com");
    googleProfile = { sub: "g-5", email: "ines@example.com", email_verified: true, name: "Ines" };
    const landed = await oauth(browser, "google", "link");

    expect(landed.pathname).toBe("/dashboard/security");
    expect(landed.searchParams.get("error")).toBeNull();
    const existing = await findUser("ines@example.com");
    expect(await providersOf(existing.id)).toEqual(["credential", "google"]);
  });

  it("won't connect a Google account that uses a different email", async () => {
    const browser = await signedInWithPassword("kofi@example.com");
    googleProfile = {
      sub: "g-6",
      email: "someone-else@example.com",
      email_verified: true,
      name: "K",
    };
    const landed = await oauth(browser, "google", "link");
    expect(landed.searchParams.get("error")).toBe("email_does_not_match");
  });

  it("keeps the last way to sign in until a password is set", async () => {
    googleProfile = { sub: "g-7", email: "maya@example.com", email_verified: true, name: "Maya" };
    const browser = new Browser();
    await oauth(browser, "google");
    const list = await browser.request("/list-accounts");
    const [only] = (await list.json()) as { id: string; providerId: string }[];

    const refused = await browser.request("/unlink-account", {
      method: "POST",
      body: { accountId: only.id },
    });
    expect(refused.status).toBe(400);

    await auth.api.setPassword({
      body: { newPassword: "another-long-password" },
      headers: new Headers({ cookie: browser.header() }),
    });
    const allowed = await browser.request("/unlink-account", {
      method: "POST",
      body: { accountId: only.id },
    });
    expect(allowed.status).toBe(200);
    const maya = await findUser("maya@example.com");
    expect(await providersOf(maya.id)).toEqual(["credential"]);

    // …and they can now sign in with the password instead.
    const viaPassword = await new Browser().request("/sign-in/email", {
      method: "POST",
      body: { email: "maya@example.com", password: "another-long-password" },
    });
    expect(viaPassword.status).toBe(200);
  });
});

describe("when Google and Facebook aren't set up", () => {
  it("rejects social sign-in", async () => {
    const bare = createAuth({
      db: conn.db,
      baseURL: BASE,
      secret: "test-secret-test-secret-test-secret-00",
      sendEmail: async () => {},
      production: false,
    });
    const res = await bare.handler(
      new Request(`${BASE}/api/auth/sign-in/social`, {
        method: "POST",
        headers: {
          origin: BASE,
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.99", // its own rate-limit bucket
        },
        body: JSON.stringify({ provider: "google", callbackURL: "/dashboard" }),
      }),
    );
    expect(res.status).toBe(404);
  });
});

describe("helpers", () => {
  it("uses the first name as the starting display name", () => {
    expect(socialDisplayName("Nadia", "Nadia Khan")).toBe("Nadia");
    expect(socialDisplayName(undefined, "Nadia Khan")).toBe("Nadia");
    expect(socialDisplayName("J", "J Smith")).toBe("J Smith"); // first name too short
    expect(socialDisplayName(undefined, undefined)).toBe("Traveller");
    expect(socialDisplayName(undefined, "x".repeat(80))).toHaveLength(60);
  });

  it("explains provider errors in plain words", () => {
    expect(socialErrorMessage(null)).toBeNull();
    expect(socialErrorMessage("account_not_linked")).toMatch(
      /already have a PassengerParcel account/,
    );
    expect(socialErrorMessage("access_denied")).toMatch(/cancelled/);
    expect(socialErrorMessage("something_new")).toMatch(/didn’t go through/);
  });

  it("needs both the ID and the secret for each provider", () => {
    expect(() => parseEnv({ GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(() => parseEnv({ FACEBOOK_CLIENT_SECRET: "s" })).toThrow(/FACEBOOK_CLIENT_SECRET/);
    expect(parseEnv({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" }).GOOGLE_CLIENT_ID).toBe(
      "id",
    );
  });
});
