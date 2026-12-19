import { chooseCity, expect, isoDaysAhead, signIn, test } from "./helpers";
import { PARCEL_DECLARATIONS } from "../src/lib/validation/parcel-request";

test("travellers can browse, filter and open parcel requests, apart from luggage space", async ({
  page,
}) => {
  await page.goto("/parcels");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Parcel requests on your route");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/parcels$/);
  expect(await page.locator('meta[name="robots"]').count()).toBe(0);
  await expect(page.getByRole("heading", { name: "Children’s clothing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Books for a school" })).toBeVisible();

  // Route search: only requests going to Ghana, and the filtered page isn't indexed.
  await page.getByRole("combobox").nth(1).fill("Ghana");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/parcels\?to=Ghana$/);
  await expect(page.getByRole("heading", { name: /^1 parcel request to Ghana/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Children’s clothing" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // The request page.
  await page.getByRole("link", { name: "Books for a school" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Books for a school");
  await expect(page).toHaveTitle(/Parcel request: Books for a school, Manchester to Accra/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/parcels\/parcel-manchester-to-accra-/,
  );
  await expect(page.getByRole("complementary").getByText("Open to offers")).toBeVisible();
  await expect(page.getByText(PARCEL_DECLARATIONS.unsealed)).toBeVisible();
  await expect(page.getByText("The sender can be contacted by Email.")).toBeVisible();
  await page.getByRole("button", { name: "Show contact details" }).click();
  await expect(page.getByText("Agree everything directly with the sender.")).toBeVisible();

  // Luggage space search is unchanged and never lists parcel requests.
  await page.goto("/explore");
  await expect(page.getByRole("heading", { name: /^\d+ listings?$/ })).toBeVisible();
  await expect(page.getByText("Parcel request", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Children’s clothing" })).toHaveCount(0);
});

test("a member posts a free parcel request, then pauses it", async ({ page }) => {
  await signIn(page, "publisher");
  await page.goto("/dashboard/parcels/new");
  await expect(page.getByText(/32 kg is PassengerParcel’s own limit/)).toBeVisible();

  await page.getByLabel("From country").selectOption({ label: "United Kingdom" });
  await chooseCity(page, "From city", "London");
  await page.getByLabel("To country").selectOption({ label: "Nigeria" });
  await chooseCity(page, "To city", "Lagos");
  await page.getByLabel("Needed there by").fill(isoDaysAhead(21));
  await page.getByLabel("What is it?").fill("Spare phone cables");
  await page
    .getByLabel("Everything that will be in the parcel", { exact: true })
    .fill("Three USB-C cables and one charger, in an open box for inspection.");
  await page.getByLabel("Approximate weight (kg)").fill("40");
  await page.getByLabel(/I agree to receive messages about this request/).check();

  // Too heavy, and nothing declared yet.
  await page.getByRole("button", { name: "Post request, free" }).click();
  await expect(page.getByText(/requests can be up to 32 kg/)).toBeVisible();
  await expect(page.getByText("Confirm you will hand it over unsealed")).toBeVisible();

  await page.getByLabel("Approximate weight (kg)").fill("1.5");
  for (const text of Object.values(PARCEL_DECLARATIONS)) await page.getByLabel(text).check();
  await page.getByLabel(/My request follows the/).check();
  await page.getByRole("button", { name: "Post request, free" }).click();

  // Live straight away, with no payment step.
  await expect(page).toHaveURL(/\/parcels\/parcel-london-to-lagos-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Spare phone cables");
  await expect(page.getByText(/PayPal|Pay & publish/)).toHaveCount(0);

  await page.goto("/dashboard/parcels");
  const row = page.getByRole("listitem").filter({ hasText: "Spare phone cables" });
  await expect(row.getByText("Live")).toBeVisible();
  await row.getByRole("button", { name: "Pause" }).click();
  await expect(row.getByText("Paused")).toBeVisible();
  await page.goto("/parcels");
  await expect(page.getByRole("heading", { name: "Spare phone cables" })).toHaveCount(0);
});

test("a traveller saves a request and messages the sender privately", async ({ page }) => {
  await signIn(page, "publisher");
  await page.goto("/parcels?to=Nigeria");
  await page.getByRole("link", { name: "Children’s clothing" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Children’s clothing");

  await page.getByRole("button", { name: "Save this request" }).click();
  await expect(
    page.getByRole("button", { name: /Saved\. Remove from saved requests/ }),
  ).toBeVisible();

  await page
    .getByRole("textbox", { name: "Your message" })
    .fill("Hello, I fly London to Lagos soon and could carry this.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page).toHaveURL(/\/dashboard\/messages\//);
  const about = page.getByRole("link", { name: /Parcel request: Children’s clothing/ });
  await expect(about).toHaveAttribute("href", /^\/parcels\/parcel-london-to-lagos-/);

  await page.goto("/dashboard/saved");
  const saved = page.getByRole("region", { name: "Saved parcel requests" });
  await expect(saved.getByRole("heading", { name: "Children’s clothing" })).toBeVisible();
});
