import { expect, runId, signIn, signOut, test } from "./helpers";

/** A real 1×1 PNG: attachments are checked by content, not by name. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("support works end to end: ticket, admin reply, customer reply, resolve, reopen", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const subject = `Fee question ${runId()}`;

  // A member sends a request with an attachment.
  await signIn(page, "member");
  await page.goto("/contact?topic=payment");
  await page.getByLabel("Subject").fill(subject);
  await page.locator("#support-message").fill("Please can you explain how the fee is worked out?");
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({
    name: "not-a-picture.png",
    mimeType: "image/png",
    buffer: Buffer.from("<script>alert(1)</script>"),
  });
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Remove not-a-picture.png" }).click();
  await picker.setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL(/\/dashboard\/support\/[^/?]+/);
  await expect(page.getByText("We’ve got your request")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  const ticketPath = new URL(page.url()).pathname;
  const reference = ticketPath.split("/").pop()!;
  const fileHref = (await page.getByRole("link", { name: /receipt\.png/ }).getAttribute("href"))!;
  expect((await page.request.get(fileHref)).status()).toBe(200);

  // Nobody else can open it: not another member, not a visitor.
  await signIn(page, "publisher");
  expect((await page.goto(ticketPath))?.status()).not.toBe(500);
  await expect(page.getByText(subject)).toHaveCount(0);
  expect((await page.request.get(fileHref)).status()).toBe(404);
  await page.goto(`/admin/support/${reference}`);
  await expect(page.getByText(subject)).toHaveCount(0);
  await signOut(page);
  await page.goto(ticketPath);
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/admin/support");
  await expect(page.getByText(subject)).toHaveCount(0);

  // The admin finds it by its ID, adds a private note and replies.
  await signIn(page, "admin");
  await page.goto("/admin/support");
  await page.getByLabel("Search tickets").fill(reference);
  await page.getByLabel("Search tickets").press("Enter");
  await page.getByRole("link", { name: subject }).first().click();
  await page.waitForURL(new RegExp(`/admin/support/${reference}`));
  await page.getByRole("button", { name: "Internal note" }).click();
  await page.getByRole("textbox", { name: "Internal note" }).fill("Private: check the fee rules");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Private: check the fee rules").first()).toBeVisible();
  await page.getByRole("button", { name: "Reply to customer" }).click();
  await page.getByRole("textbox", { name: "Reply to customer" }).fill("It is 2% of the value.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("It is 2% of the value.").first()).toBeVisible();

  // The customer reads the reply, never the note, and it survives a refresh.
  await signIn(page, "member");
  await page.goto("/dashboard/support");
  await page
    .getByRole("link", { name: new RegExp(subject) })
    .first()
    .click();
  await page.waitForURL(ticketPath);
  await page.reload();
  await expect(page.getByText("It is 2% of the value.")).toBeVisible();
  await expect(page.getByText("Please can you explain how the fee is worked out?")).toBeVisible();
  await expect(page.getByText(/Private: check/)).toHaveCount(0);
  await expect(page.getByText("Awaiting Customer Response", { exact: true })).toBeVisible();
  await page.getByLabel("Add a message").fill("Thank you, that helps.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Thank you, that helps.")).toBeVisible();

  // More sign-ins than one visitor may make in a minute: carry on from another address.
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": "198.51.100.9" });

  // Resolve, then the customer's reply opens it again.
  await signIn(page, "admin");
  await page.goto(`/admin/support/${reference}`);
  await expect(page.getByText("Thank you, that helps.")).toBeVisible();
  await page.getByRole("button", { name: "Mark as resolved" }).click();
  await expect(page.getByRole("button", { name: "Reopen ticket" })).toBeVisible();
  await page.getByRole("button", { name: "Reopen ticket" }).click();
  await expect(page.getByRole("button", { name: "Mark as resolved" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as resolved" }).click();
  await expect(page.getByRole("button", { name: "Reopen ticket" })).toBeVisible();
  await signIn(page, "member");
  await page.goto(ticketPath);
  await page.getByLabel(/Reply to reopen this/).fill("One more question.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByLabel("Add a message")).toBeVisible();
});

test("someone without an account gets a private link to their request", async ({
  page,
  browser,
}) => {
  const subject = `No account ${runId()}`;
  await page.goto("/contact?topic=account");
  await page.getByLabel("Your name").fill("Gale Guest");
  await page.getByLabel("Your email").fill("gale@example.test");
  await page.getByLabel("Subject").fill(subject);
  await page.locator("#support-message").fill("I can’t sign in to my account any more.");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL(/\/contact\/ticket\/[^/?]+/);
  await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  const link = page.url().split("?")[0];

  // The link works on another device; a changed link doesn't.
  const other = await browser.newPage();
  await other.goto(link);
  await expect(other.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  await other.goto(`${link.slice(0, -4)}AAAA`);
  await expect(other.getByText(subject)).toHaveCount(0);
  await other.close();
});
