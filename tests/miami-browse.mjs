// Run with an assisted, live-catalog *local preview*. No external page
// navigation, booking requests, analytics or real form submissions.
import assert from "node:assert/strict";
import { register } from "node:module";
import { chromium, webkit } from "playwright";
import { expect } from "playwright/test";
register("./preview-loader.mjs", import.meta.url);
const { addDays, miamiToday } = await import("@/lib/miami/dates");
const base = new URL(process.argv[2] || "http://127.0.0.1:4317");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const start = addDays(miamiToday(), 21);
const dates = "?start=" + start + "&end=" + addDays(start, 3);
const rent = "https://book.exotiq.rent";
const slug = process.env.CHECK_F8_SLUG || "ferrari-f8-spider-2";
assert.match(slug, /^ferrari-f8-spider-\d+$/);

async function run(engine, width, height) {
  const phone = width < 768;
  const browser = await engine.launch(engine === chromium ? { channel: process.env.CHROME_CHANNEL || "chromium" } : {});
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: phone, isMobile: phone,
      locale: "en-US", timezoneId: "America/New_York", reducedMotion: "reduce", serviceWorkers: "block",
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.context().route("**/*", (route) => {
      const req = route.request();
      return new URL(req.url()).origin === base.origin && ["GET", "HEAD"].includes(req.method())
        ? route.continue() : route.abort();
    });
    const activate = (loc) => phone ? loc.tap() : loc.click();
    const search = page.getByRole("searchbox");
    const make = page.getByRole("combobox", { name: "Make", exact: true });
    const submit = page.getByRole("button", { name: "Search", exact: true });
    const go = async (path) => {
      const response = await page.goto(base.origin + path + dates, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200);
      await page.locator('[data-miami-mode="preview"] .dx-alert').filter({ hasText: "Team preview" }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await expect(make).toBeVisible();
      await expect(submit).toBeEnabled();
      await expect(page.locator('main button[aria-haspopup="dialog"]')).toBeVisible();
    };
    const checkLayout = async () => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(new URL(page.url()).search, dates);
    };
    const checkTerms = async (panel) => {
      await expect(panel.locator("dt")).toHaveText(["Mileage"]);
      await expect(panel).not.toContainText(/deposit|ask for the amount|separate from the rate/i);
      await expect(panel.locator('a[href*="topic=deposit"]')).toHaveCount(0);
    };
    await go("/miami");
    await expect(page.getByText("View all Florida")).toHaveCount(0);
    await expect(make.locator('option[value="Ferrari"]')).toHaveCount(1);
    await search.fill("Ferrari 458");
    await search.press("Enter");
    await expect(page.locator("#collection-cars")).toHaveCount(0);
    await activate(page.getByRole("button", { name: "See all Ferraris" }));
    await expect(make).toHaveValue("Ferrari");
    await expect(search).toHaveValue("");
    await expect(page.locator("#collection-cars article").first()).toContainText("Ferrari");
    await activate(page.getByRole("button", { name: /^Filters/ }));
    await page.getByLabel("Sort by").selectOption("lowest");
    await checkLayout();
    await activate(page.getByRole("button", { name: "Clear filters" }));
    await expect(make).toHaveValue("");
    await expect(page.getByLabel("Sort by")).toHaveValue("");
    await search.fill("Ferrari F8");
    await search.press("Enter");
    const row = page.locator('#collection-cars a[href^="/miami/' + slug + '?"]');
    await expect(row).toHaveAttribute("href", "/miami/" + slug + dates);
    await activate(row);
    const details = page.getByRole("region", { name: "Rental details" });
    const link = details.getByRole("link", { name: "Continue to booking" });
    await expect(link).toHaveAttribute("href", rent + "/miami/" + slug + "/book" + dates);
    await checkTerms(details);
    await checkLayout();
    await activate(page.getByRole("link", { name: "Ask about this car", exact: true }));
    await expect(page.getByLabel("Preferred car")).toHaveValue("Ferrari F8 Spider");
    await expect(page.getByLabel(/Anything else/)).toHaveValue("");
    assert.equal(new URL(page.url()).searchParams.get("car"), slug);
    assert.ok(page.url().includes(dates));
    await page.goBack();
    await expect(link).toBeVisible();
    await page.goBack();
    await expect(search).toHaveValue("Ferrari F8");
    await checkLayout();

    // A lookup must belong to the selected market and exact listing. Never
    // reuse a stale response or leave an actionable link through an outage.
    await go("/florida");
    const city = (label) => page.getByRole("group", { name: "Filter by pickup city" })
      .getByRole("button", { name: new RegExp("^" + label + " ") });
    await activate(city("Tampa"));
    await expect(city("Tampa")).toHaveAttribute("aria-pressed", "true");
    await checkLayout();
    await activate(city("Miami"));
    await search.fill("Ferrari F8");
    await search.press("Enter");
    const first = page.locator("#florida-cars article button").first();
    const panel = page.locator("#selected-car");
    const booking = panel.locator('a[href^="https://book.exotiq.rent/"]');
    let reply = "error";
    let requested;
    await page.route("**/api/miami/pickup?**", async (route) => {
      const params = new URL(route.request().url()).searchParams;
      requested = [params.get("city"), params.get("car")];
      if (reply === "error") return route.fulfill({ status: 503, json: { missing: false, pickup: null } });
      if (reply === "retired") return route.fulfill({ status: 404, json: { missing: true, pickup: null } });
      return route.fulfill({ json: {
        missing: false, pickup: reply === "unknown" ? null : { city: "Coral Gables", state: "FL" },
        mileage: reply === "unknown" ? { milesPerDay: 125 } : { milesPerDay: 125, extraMileCents: 825 },
      } });
    });
    await activate(first);
    await expect(panel).toContainText("couldn’t verify");
    await expect(booking).toHaveCount(0);
    reply = "moved";
    await activate(panel.getByRole("button", { name: "Try again" }));
    await expect(first).toContainText("Pickup in Coral Gables, FL");
    await checkTerms(panel);
    await expect(panel).toContainText("125 miles per day");
    await expect(panel).toContainText("$8.25 per extra mile");
    await expect(booking).toContainText("Coral Gables");
    assert.equal(requested[0], "miami");
    assert.match(requested[1], /^ferrari-f8-spider(-\d+)?$/);
    await expect(booking).toHaveAttribute("href", rent + "/miami/" + requested[1] + "/book" + dates);
    await checkLayout();
    await activate(first);
    reply = "retired";
    await activate(first);
    await expect(panel).toContainText("no longer listed");
    await expect(booking).toHaveCount(0);
    await activate(page.getByRole("button", { name: "Clear filters" }));
    await activate(city("Tampa"));
    reply = "unknown";
    await activate(first);
    await expect(panel).toContainText("Confirm the pickup city");
    await checkTerms(panel);
    await expect(panel).toContainText("125 miles per day included");
    assert.equal(requested[0], "tampa");
    await expect(booking).toHaveAttribute("href", rent + "/exotics-by-the-bay/" + requested[1] + "/book" + dates);
    await checkLayout();
    await activate(panel.getByRole("link", { name: "Ask about mileage" }));
    await expect(page.getByLabel("City and state or country")).toHaveValue("Tampa, FL");
    await expect(page.getByLabel("Your question")).toHaveValue(/miles.*extra mile/);
    await expect(page.getByLabel("Preferred car")).not.toHaveValue("");
    assert.equal(new URL(page.url()).searchParams.get("listing"), requested[1]);
    await page.goBack();
    await expect(city("Tampa")).toHaveAttribute("aria-pressed", "true");
    await expect(booking).toBeVisible();

    // React can arrive after the first tap on a slow phone. Hold the scripts,
    // not a timer, so both the native action and the hydrated result are tested.
    const beforeHydration = async (path, act) => {
      const scripts = Promise.withResolvers();
      const hold = async (route) => {
        await scripts.promise;
        await route.fallback();
      };
      await page.route("**/_next/static/chunks/**", hold);
      try {
        await page.goto(base.origin + path + dates, { waitUntil: "domcontentloaded" });
        await expect(submit).toBeDisabled();
        await act();
      } finally {
        scripts.resolve();
        await page.unroute("**/_next/static/chunks/**", hold);
      }
      await expect(submit).toBeEnabled();
    };
    await beforeHydration("/miami", async () => {
      await make.selectOption("Ferrari");
      await search.fill("F8");
      await search.press("Enter");
    });
    await expect(make).toHaveValue("Ferrari");
    await expect(search).toHaveValue("F8");
    await expect(row).toBeVisible();
    await checkLayout();
    await beforeHydration("/florida", async () => {
      await activate(city("Tampa"));
      await expect(city("Tampa")).toHaveAttribute("aria-pressed", "true");
      await activate(first);
      await expect(panel).toContainText("Checking rental details");
      await expect(booking).toHaveCount(0);
    });
    await expect(booking).toBeVisible();
    assert.equal(requested[0], "tampa");
    assert.equal(new URL(page.url()).searchParams.get("listing"), "Tampa/" + requested[1]);
    await expect(booking).toHaveAttribute("href", rent + "/exotics-by-the-bay/" + requested[1] + "/book" + dates);
    assert.deepEqual(errors, []);
    console.log(engine.name(), width, "Miami and Florida browsing passed.");
  } finally {
    await browser.close();
  }
}
for (const [engine, width, height] of [[webkit, 390, 664], [chromium, 320, 568], [chromium, 1280, 720]]) {
  await run(engine, width, height);
}
