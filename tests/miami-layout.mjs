// Run against the local sample preview, e.g. node tests/miami-layout.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { register } from "node:module";
register("./preview-loader.mjs", import.meta.url);
const { miamiToday, addDays } = await import("@/lib/miami/dates");
const { cars } = await import("@/lib/miami/server/preview-fleet");

const base = new URL(process.argv[2] || "http://127.0.0.1:4317");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chromium" });

async function open(width, height, mobile = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "no-preference",
  });
  page.setDefaultTimeout(10000);
  await page.goto(base.href, { waitUntil: "domcontentloaded" });
  await page.locator('[data-miami-mode="preview"] .dx-city select:enabled').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.getByRole("search").count(), 1);
  return page;
}

async function checkConsentLayout(page) {
  const film = page.locator(".dx-hero video");
  const frame = await film.boundingBox();
  const headline = await page.locator(".dx-hero h1").boundingBox();
  await page.evaluate(() => {
    const notice = document.createElement("div");
    notice.dataset.filmConsent = "test";
    notice.style.cssText = "position:fixed;inset:auto 0 0;height:70px;max-width:648px;margin:auto;z-index:9999";
    document.body.append(notice);
  });
  assert.deepEqual(await film.boundingBox(), frame);
  assert.deepEqual(await page.locator(".dx-hero h1").boundingBox(), headline);
  // Even a trial click auto-scrolls for the consent bar's extra scroll padding.
  // Check the actual hit target in the opening viewport before any interaction.
  assert.ok(await page.locator(".home-hero-control").evaluate((button) => {
    const { x, y, width, height } = button.getBoundingClientRect();
    return !button.disabled && button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }));
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.locator('[data-film-consent="test"]').evaluate((el) => el.remove());
}

async function checkJournalPhoto(page, name, asset) {
  const art = page.getByRole("img", { name });
  assert.ok(await art.evaluate(async (img, stem) => {
    await img.decode();
    return img.currentSrc.includes(stem) && img.naturalWidth > 0;
  }, asset), "Journal artwork should load for " + asset);
}

async function swipe(session, x, y, dx, dy) {
  for (let step = 0; step <= 10; step++) {
    await session.send("Input.dispatchTouchEvent", {
      type: step ? "touchMove" : "touchStart",
      touchPoints: [{ x: x + dx * step / 10, y: y + dy * step / 10 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

try {
  const desktop = await open(1440, 900);
  const film = desktop.locator(".home-hero-video");
  await desktop.waitForFunction(() => document.querySelector("video").currentTime > 0);
  assert.match(await film.getAttribute("src"), /v4\/hero-landscape-1080\.mp4$/);
  // Force a notice to wrap on a new line in addition to the existing preview notice.
  await desktop.locator(".dx-alerts").evaluate((node) => {
    const bar = document.createElement("div");
    bar.style.height = "40px";
    node.append(bar);
  });
  for (const [width, height] of [
    [1920, 1080], [1440, 900], [1366, 650], [1280, 611], [1280, 560],
    [1024, 500], [1024, 440], [820, 680], [768, 1024],
  ]) {
    await desktop.setViewportSize({ width, height });
    await desktop.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const clearance = await desktop.locator(".dx-find").evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const bottom = document.querySelector("[data-film-consent]")?.getBoundingClientRect().top ?? innerHeight - 64;
      return bottom - rect.bottom;
    });
    assert.ok(clearance >= 8, width + "×" + height + " search clearance " + clearance);
    await desktop.locator(".dx-find").click({ trial: true, timeout: 2000 });
    assert.equal(await desktop.evaluate(() => scrollY), 0);
  }
  await desktop.setViewportSize({ width: 768, height: 610 });
  await checkConsentLayout(desktop);
  await desktop.close();

  for (const width of [412, 360]) {
    const height = width === 412 ? 923 : 640;
    const page = await open(width, height, true);
    await page.waitForFunction(() => document.querySelector("video").currentTime > 0);
    const video = page.locator(".home-hero-video");
    assert.match(await video.getAttribute("src"), /v4\/hero-square-(720|1080)\.mp4$/);
    assert.deepEqual(
      await video.evaluate((v) => [v.duration, v.loop, v.muted, v.playsInline]),
      [18, true, true, true],
    );
    await checkConsentLayout(page);
    const control = page.locator(".home-hero-control");
    await control.tap();
    await page.waitForFunction(() => document.querySelector("video").paused);
    await control.tap();
    await video.evaluate((v) => { v.currentTime = v.duration - 0.3; });
    await page.waitForFunction(() => document.querySelector("video").currentTime < 1);
    assert.ok((await page.locator("#featured").boundingBox()).y >= height - 1);
    await page.locator(".dx-cue").tap();
    await page.waitForFunction(() => Math.abs(document.querySelector("#featured").getBoundingClientRect().top) < 2);
    assert.ok((await page.locator(".dx-find").boundingBox()).y < height - 110);
    await page.locator(".dx-hero-dates button").first().tap();
    const calendar = page.locator("dialog.dx-calendar[open]");
    await calendar.waitFor();
    assert.ok(await calendar.evaluate((el) => el.scrollHeight <= el.clientHeight + 1));
    await page.keyboard.press("Escape");

    // Exercise a month boundary by keyboard and make sure touch can edit and clear the return.
    const pickupDay = new Date(miamiToday() + "T00:00:00Z");
    pickupDay.setUTCMonth(pickupDay.getUTCMonth() + 1, 0);
    const first = pickupDay.toISOString().slice(0, 10);
    const last = addDays(first, 1);
    await page.locator(".dx-hero-dates button").first().tap();
    const pickupDayButton = calendar.locator('[data-day="' + first + '"]');
    await pickupDayButton.tap();
    assert.equal(await calendar.locator(".dx-primary").isDisabled(), true);
    await pickupDayButton.focus();
    await page.keyboard.press("ArrowRight");
    await calendar.locator('[data-day="' + last + '"]:focus').waitFor();
    await page.keyboard.press("Enter");
    await calendar.locator(".dx-primary").tap();
    await page.locator('.dx-find[href="/miami?start=' + first + '&end=' + last + '"]').waitFor();
    const browse = page.locator(".dx-featured").getByRole("link", { name: /^View all \d+ cars in Miami$/ });
    const oneDayCount = cars.filter((car) => car.minDays <= 1).length;
    assert.equal((await browse.innerText()).trim(), `View all ${oneDayCount} cars in Miami`);
    assert.equal(await browse.getAttribute("href"), `/miami?start=${first}&end=${last}`);
    await page.locator(".dx-hero-dates button").last().tap();
    assert.equal(await calendar.locator(".dx-range button").last().getAttribute("aria-pressed"), "true");
    await calendar.getByRole("button", { name: "Clear dates" }).tap();
    await page.locator(".dx-city select").selectOption("other");
    await page.locator('.dx-find[href*="/request-city"]').waitFor();
    await page.locator(".dx-city select").selectOption("miami");
    await page.locator('.dx-find[href="/miami"]').waitFor();
    assert.equal(await browse.getAttribute("href"), "/miami");
    assert.equal((await browse.innerText()).trim(), `View all ${cars.length} cars in Miami`);

    const today = miamiToday();
    const dates = "?start=" + addDays(today, 10) + "&end=" + addDays(today, 13);
    // Remove one listing in the preview so a fixed fleet total cannot pass.
    const filtered = dates + "&scenario=removed";
    const tripCount = cars.filter((car) => car.id !== "mclaren-765lt" && car.minDays <= 3).length;
    await page.goto(base.origin + "/" + filtered, { waitUntil: "domcontentloaded" });
    assert.equal((await browse.innerText()).trim(), `View all ${tripCount} cars in Miami`);
    await browse.tap();
    await page.waitForURL(base.origin + "/miami" + filtered);
    await page.getByRole("status").filter({ hasText: `${tripCount} cars · 3 days` }).waitFor();
    await page.goto(base.origin + "/" + dates + "#journal", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Math.abs(document.querySelector("#journal").getBoundingClientRect().top) < 2);
    for (const card of await page.locator("#journal a").all()) {
      const photo = await card.locator("img").boundingBox();
      const time = await card.getByText(/^[0-9]+:00 [AP]M$/).boundingBox();
      assert.ok(time.y >= photo.y + photo.height, "Journal time should sit below the photo");
    }
    const session = await page.context().newCDPSession(page);
    await swipe(session, width - 70, 240, -width * 0.65, 0);
    await page.waitForFunction(() => document.querySelector("#journal a").parentElement.scrollLeft > 100);
    await page.locator('#journal a[href*="design-district"]').tap();
    await page.waitForURL("**/miami/journal/design-district*");
    await page.locator('nav[aria-label="Journal"]').waitFor();
    await checkJournalPhoto(page, /white Rolls-Royce Dawn/i, "district-dawn");
    const dawn = page.locator('article a[href*="/miami/rolls-royce-dawn"]');
    const pickup = await dawn.getByText("Pickup in Miami Beach, FL").boundingBox();
    const photo = await dawn.locator("img").boundingBox();
    assert.ok(pickup.y >= photo.y + photo.height, "Pickup must leave the car unobstructed");
    await swipe(session, width - 70, 270, -width * 0.58, 0);
    await page.waitForURL("**/miami/journal/brickell*");
    assert.equal(new URL(page.url()).search, dates);
    await checkJournalPhoto(page, /black Rolls-Royce Cullinan/i, "brickell-cullinan");
    await page.locator('article a[href*="/miami/rolls-royce-cullinan"]').waitFor();
    await page.getByRole("link", { name: "Previous story, Design District" }).waitFor();
    await swipe(session, 64, 270, width * 0.58, 0);
    await page.waitForURL("**/miami/journal/design-district*");
    await page.getByRole("link", { name: "Previous story, Miami Beach" }).waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.waitForURL("**/miami/journal/miami-beach*");
    assert.equal(new URL(page.url()).search, dates);
    await page.locator('article a[href*="/miami/mclaren-570s-spider"]').waitFor();
    await checkJournalPhoto(page, /black McLaren 570S Spider/i, "beach-570s");
    await page.getByRole("link", { name: "Previous story, Brickell" }).waitFor();
    await swipe(session, width / 2, height * 0.65, 0, -height * 0.34);
    await page.waitForFunction(() => scrollY > 80);
    assert.equal(new URL(page.url()).pathname, "/miami/journal/miami-beach");
    await page.goto(base.origin + "/miami/concierge?car=mclaren-765lt&source=vehicle");
    const preference = page.getByLabel("Preferred car", { exact: true });
    // Finish scrolling before measuring whether editing shifts the field.
    await preference.evaluate((field) => field.scrollIntoView({ block: "center", behavior: "instant" }));
    await preference.focus();
    const position = await preference.boundingBox();
    await preference.fill("McLaren 765LT or similar");
    assert.equal((await preference.boundingBox()).y, position.y);
    await preference.blur();
    const addDates = page.getByRole("button", { name: "Add trip dates" });
    await addDates.focus();
    await page.keyboard.press("Enter");
    await calendar.locator('[aria-current="date"]').focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    await calendar.locator('[data-day="' + addDays(today, 1) + '"]:focus').waitFor();
    await page.keyboard.press("Enter");
    await calendar.locator(".dx-primary").click();
    await page.locator('form button[type="submit"]:focus').waitFor();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(base.href, { waitUntil: "domcontentloaded" });
    await page.locator(".dx-city select:enabled").waitFor();
    assert.equal(await video.getAttribute("src"), null);
    assert.ok(await page.locator(".home-hero-image").evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
    await page.close();
  }
  console.log("Desktop search, mobile playback, collection, journal and reduced motion checks passed.");
} finally {
  await browser.close();
}
