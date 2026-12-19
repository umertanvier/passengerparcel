import { expect, signIn, test } from "./helpers";
import { PARCEL_DECLARATIONS } from "../src/lib/validation/parcel-request";

test("anyone can report a request, with wording about requests", async ({ page }) => {
  await signIn(page, "publisher");
  await page.goto("/parcels?to=Nigeria");
  await page.getByRole("link", { name: "Children’s clothing" }).click();
  await page.getByRole("button", { name: "Report this request" }).first().click();
  const form = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Send report" }) })
    .filter({ visible: true });
  await expect(form.getByLabel("This request")).toBeChecked();
  await form.getByLabel("Reason").selectOption({ label: "Fake or misleading request" });
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thanks for telling us. Our team will review it.")).toBeVisible();

  await signIn(page, "admin");
  await page.goto("/admin/moderation#reports");
  await expect(page.getByRole("heading", { name: "Open reports (1)" })).toBeVisible();
});

test("an edit that needs a check is held, and staff see it as a parcel request", async ({
  browser,
}) => {
  const member = await browser.newPage();
  await signIn(member, "member");
  await member.goto("/dashboard/parcels");
  const row = member.getByRole("listitem").filter({ hasText: "Books for a school" });
  await row.getByRole("link", { name: "Edit" }).click();
  await expect(member).toHaveURL(/\/dashboard\/parcels\/[^/]+\/edit$/);
  await expect(member.getByLabel("What is it?")).toHaveValue("Books for a school");

  // A risk word in the new text sends the live request back for review.
  await member.getByLabel("What is it?").fill("Books and a gold watch");
  for (const text of Object.values(PARCEL_DECLARATIONS)) await member.getByLabel(text).check();
  const rules = member.getByLabel(/My request follows the/);
  if (!(await rules.isChecked())) await rules.check();
  await member.getByRole("button", { name: "Save changes" }).click();
  await expect(member).toHaveURL(/\/dashboard\/parcels\?held=1$/);
  await expect(
    member.getByRole("listitem").filter({ hasText: "Books and a gold watch" }),
  ).toBeVisible();
  await member.close();

  // Not public while held.
  const visitor = await browser.newPage();
  await visitor.goto("/parcels");
  await expect(visitor.getByText("Books and a gold watch")).toHaveCount(0);
  await visitor.close();

  const admin = await browser.newPage();
  await signIn(admin, "admin");
  await admin.goto("/admin/moderation");
  await expect(
    admin.getByText(/Parcel request: Books and a gold watch · GB → GH · needed by/),
  ).toBeVisible();

  // Staff can find it by what it is.
  await admin.goto("/admin/listings?q=gold%20watch");
  const staffRow = admin.getByRole("listitem").filter({ hasText: /Parcel request · Manchester/ });
  await expect(staffRow).toHaveCount(1);
  // Held, so it points to the review queue rather than a public page.
  await expect(staffRow.getByText("In review")).toBeVisible();
  await expect(staffRow.locator('a[href="/admin/moderation"]')).toHaveCount(1);
  await expect(staffRow.locator('a[href^="/parcels/"]')).toHaveCount(0);
  await admin.close();
});

test("travellers can get email alerts for new requests on their route", async ({ page }) => {
  await signIn(page, "publisher");
  await page.goto("/parcels?to=Nigeria");
  await page.getByRole("button", { name: "Save search & get alerts" }).click();
  await expect(page.getByText(/when a new parcel request matches/)).toBeVisible();
  await page.getByRole("button", { name: "Save search", exact: true }).click();
  await expect(page.getByText(/new matching parcel requests/)).toBeVisible();

  await page.goto("/dashboard/alerts");
  const card = page
    .getByRole("listitem")
    .filter({ hasText: "Parcel requests · From anywhere · To Nigeria" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", { name: "See requests" })).toHaveAttribute(
    "href",
    /^\/parcels\?to=Nigeria/,
  );
});

test("route pages show parcel requests on the route, with a way to post one", async ({ page }) => {
  await page.goto("/routes/united-kingdom-to-nigeria");
  const section = page.locator("#requests");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(
    "Things people need carried from the United Kingdom to Nigeria",
  );
  await expect(section.getByRole("heading", { name: "Children’s clothing" })).toBeVisible();
  await expect(section.getByRole("link", { name: /Post a parcel request/ })).toHaveAttribute(
    "href",
    "/dashboard/parcels/new",
  );
  await expect(section.getByRole("button", { name: "Save search & get alerts" })).toBeVisible();
});
