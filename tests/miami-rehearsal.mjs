// Run only against npm run dev:concierge or an equivalent local preview.
// Synthetic data and a real local form submission. No mail or admin clients.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.argv[2] || "http://127.0.0.1:4318";
assert.match(origin, /^http:\/\/127\.0\.0\.1:(4318|4334)$/, "Use the local Drive concierge rehearsal");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(10000);
  const failed = [],
    writes = [];
  let demo = false;
  page.on("pageerror", (error) => failed.push(error.message));
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin || url.pathname.startsWith("/api/admin/")) {
      failed.push("Unexpected external or admin request");
      return route.abort();
    }
    // Exercise the complete grid without asking the image optimizer for every photo.
    if (req.resourceType() === "image")
      return route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="5"/>',
      });
    if (req.method() !== "GET") {
      if (!demo || req.method() !== "POST" || url.pathname !== "/api/miami/inquiries") {
        failed.push("Unexpected write");
        return route.abort();
      }
      writes.push(req.postDataJSON().requestId);
    }
    return route.continue();
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const resize = (width) => page.setViewportSize({ width, height: 850 });
  const expectFrameFit = async (width) => {
    await resize(width);
    await page.waitForFunction(() => {
      const frame = document.querySelector("iframe");
      const body = frame?.contentDocument?.body;
      return (
        body?.innerText.includes("Request reference") &&
        frame.clientHeight >= body.scrollHeight &&
        body.scrollWidth <= frame.clientWidth &&
        document.body.scrollWidth <= innerWidth
      );
    });
  };

  await page.goto(origin + "/miami");
  await page.locator('[data-miami-mode="preview"]').waitFor();
  const notice = page
    .locator(".dx-alert")
    .filter({
      hasText: /Team preview · Booking opens the live Exotiq site|Sample collection · Booking is disabled/,
    });
  await notice.waitFor();
  const sample = (await notice.innerText()).includes("Sample collection");
  const count = Number((await page.getByText(/^12 of \d+ cars$/).innerText()).split(" ")[2]);
  const links = page.locator("#collection-cars article a");
  assert.equal(await links.count(), 12);
  for (let visible = 12; visible < count; visible += 12) {
    await links.nth(visible - 1).evaluate((card) => card.scrollIntoView({ behavior: "instant", block: "end" }));
    await links.nth(Math.min(visible + 12, count) - 1).waitFor({ state: "attached" });
  }
  const ids = await links.evaluateAll((cards) => cards.map((card) => card.pathname));
  assert.equal(ids.length, count);
  assert.equal(new Set(ids).size, count);
  if (sample) assert.equal(await page.locator('a[href*="exotiq.rent"]').count(), 0);
  const car = "ferrari-purosangue-2";
  assert.ok(ids.includes("/miami/" + car));
  console.log(count, "distinct vehicle links");
  // Returning from a deep listing must render the saved rows before scrolling.
  const index = Math.min(28, count - 1);
  await links.nth(index).evaluate((link) => link.scrollIntoView({ behavior: "instant", block: "center" }));
  const offset = await page.evaluate(() => window.scrollY);
  await links.nth(index).click();
  await page.waitForURL(origin + ids[index]);
  await page.goBack();
  await links.nth(count - 1).waitFor({ state: "attached" });
  await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 10, offset);
  assert.equal(await links.nth(index).getAttribute("href"), ids[index]);
  console.log("Browser Back restored the collection and scroll position");
  // A stale or untrusted car link can carry dates, never a substitute listing.
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const dates = "?start=" + day(10) + "&end=" + day(12);
  for (const [query, valid] of [[dates, true], ["?start=" + day(10), false]]) {
    const response = await page.goto(origin + "/miami/retired-listing-qa" + query + "&car=" + car);
    assert.equal(response.status(), 404);
    const recovery = page.getByRole("main");
    await recovery.getByRole("heading", { name: "This car is no longer listed." }).waitFor();
    assert.equal((await recovery.innerText()).includes("Your dates are still selected"), valid);
    assert.deepEqual(await recovery.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href"))), [
      "/miami" + (valid ? dates : ""),
      "/miami/concierge" + (valid ? dates + "&" : "?") + "source=vehicle",
      ...(sample ? [] : ["/florida" + (valid ? dates : "")]),
    ]);
  }
  console.log("Retired links recover valid dates without a substitute booking");
  for (const [channel, label] of [
    ["email", "email"],
    ["sms", "text"],
    ["phone", "call"],
  ]) {
    await resize(channel === "email" ? 1440 : 390);
    await page.goto(origin + "/miami/concierge?car=" + car + "&source=vehicle");
    await page.locator('[data-miami-mode="preview"]').waitFor();
    await button("Fill sample details").click();
    await page.locator('input[value="Avery Morgan"]').waitFor();
    demo = true;
    if (channel !== "email") {
      await page.getByLabel("How should we reply?").selectOption(channel);
      await page.getByLabel("Phone number").fill("+1 305 555 0123");
    }
    await page.getByLabel(/I agree to be contacted/).check();
    await page.getByText(/Sending an inquiry doesn’t request a reservation/).waitFor();
    await button("Preview inquiry").click();
    await page.getByText(/This inquiry is for assistance only/).waitFor();
    await button("See what the team receives").click();
    const mail = page.frameLocator("iframe");
    await mail.getByText("Review request").waitFor();
    for (const width of [1440, 390]) await expectFrameFit(width);
    await button("Guest receipt").click();
    await mail.getByText(/No car has been reserved/).waitFor();
    for (const width of [390, 1440, 390]) await expectFrameFit(width);
    await button("Staff alert").click();
    await mail.getByRole("link", { name: "Review request" }).click();
    await page.getByText("Listing · " + car).waitFor();
    await page.getByText("Request · " + writes.at(-1)).waitFor();
    await button("Preview " + label).click();
    await page.getByText(/Hi Avery, this is the Drive Exotiq team/).waitFor();
    assert.equal(
      await page.getByRole("textbox", { name: "Owner", exact: true }).inputValue(),
      "Drive Exotiq",
    );
    assert.equal(await page.locator('a[href^="mailto:"],a[href^="sms:"],a[href^="tel:"]').count(), 0);
    await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("checking");
    await button("Save changes").click();
    await page
      .getByLabel("Requests", { exact: true })
      .getByText("Needs reply", { exact: true })
      .waitFor({ state: "attached" });
    await page.getByRole("textbox", { name: "Owner", exact: true }).fill("Backup");
    await page.getByLabel("I’ve replied to the guest").check();
    await button("Save changes").click();
    await page.getByText(/Replied in/).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Owner", exact: true }).inputValue(), "Backup");
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    console.log(channel, "local alerts, responsive email, reply and reassignment passed");
  }
  assert.equal(writes.length, 3);
  assert.deepEqual(failed, []);
} finally {
  await browser.close();
}
