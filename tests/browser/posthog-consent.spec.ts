import { test, expect, type Page, type BrowserContext } from "playwright/test";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

// Opt in only against a separately built production-mode LOCAL server. The
// browser sees the production origin, but this harness never fetches that host.
const localURL = process.env.POSTHOG_E2E_LOCAL_URL;
const productionOrigin = "https://driveexotiq.com";
const consentKey = "driveexotiq_cookie_consent";
type Event = { event: string; properties: Record<string, unknown> };
type Harness = { events: Event[]; requests: string[]; configLoads: string[]; failures: string[]; tokenFingerprints: string[] };

test.describe("PostHog consent lifecycle with isolated real SDK", () => {
  test.skip(!localURL, "Set POSTHOG_E2E_LOCAL_URL to a local production-mode build with a PostHog test key.");
  test.setTimeout(45000);
  test.use({ serviceWorkers: "block", contextOptions: { reducedMotion: "reduce" } });

  async function isolate(context: BrowserContext, options: {
    origin?: string; consent?: boolean; signal?: "gpc" | "dnt";
  } = {}): Promise<Harness> {
    const upstream = new URL(localURL!);
    expect(["127.0.0.1", "localhost", "[::1]"]).toContain(upstream.hostname);
    const origin = options.origin || productionOrigin;
    const result: Harness = { events: [], requests: [], configLoads: [], failures: [], tokenFingerprints: [] };
    await context.addInitScript(({ key, consent, signal }) => {
      // The real SDK intentionally drops all automated-browser events. Treat
      // this isolated context as a visitor so consent delivery is exercised;
      // the network firewall below still prevents any real analytics traffic.
      Object.defineProperty(navigator, "webdriver", { configurable: true, get: () => false });
      Object.defineProperty(navigator, "userAgentData", { configurable: true, get: () => undefined });
      if (signal === "gpc") Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, get: () => true });
      if (signal === "dnt") Object.defineProperty(navigator, "doNotTrack", { configurable: true, get: () => "1" });
      if (consent) localStorage.setItem(key, JSON.stringify({ functional: false, analytics: true, marketing: false, timestamp: new Date().toISOString() }));
      else localStorage.removeItem(key);
    }, { key: consentKey, consent: options.consent, signal: options.signal });
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (/(^|\.)posthog\.com$/.test(url.hostname)) {
        if (request.method() === "OPTIONS") {
          await route.fulfill({ status: 204, headers: {
            "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "POST, GET", "Access-Control-Allow-Headers": "Content-Type",
          } });
          return;
        }
        const safePath = url.pathname.replace(/phc_[A-Za-z0-9_-]+/g, "[public-project-key]");
        result.requests.push(safePath);
        if (/\/array\/[^/]+\/config(?:\.js)?$/.test(url.pathname)) {
          result.configLoads.push(safePath);
          const token = decodeURIComponent(url.pathname.split("/")[2]);
          const config = { supportedCompression: [] };
          if (url.pathname.endsWith(".js")) {
            await route.fulfill({ contentType: "application/javascript", body: `window._POSTHOG_REMOTE_CONFIG=window._POSTHOG_REMOTE_CONFIG||{};window._POSTHOG_REMOTE_CONFIG[${JSON.stringify(token)}]={config:${JSON.stringify(config)}};` });
          } else await route.fulfill({ json: config });
          return;
        }
        if (/\/(?:e|i\/v\d+\/e)\/?$/.test(url.pathname)) {
          try {
            let body = request.postDataBuffer();
            let value: unknown;
            if (body?.[0] === 0x1f && body[1] === 0x8b) body = gunzipSync(body);
            const raw = body?.toString("utf8") || "";
            if (/^\s*[\[{]/.test(raw)) value = JSON.parse(raw);
            else {
              const encoded = new URLSearchParams(raw).get("data") || url.searchParams.get("data");
              if (!encoded) throw new Error("No event payload");
              value = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
            }
            const events = Array.isArray(value) ? value
              : value && typeof value === "object" && "batch" in value && Array.isArray(value.batch) ? value.batch
              : [value];
            for (const event of events) {
              if (!event || typeof event !== "object" || typeof event.event !== "string") throw new Error(`Malformed event payload: ${JSON.stringify(event && typeof event === "object" ? Object.keys(event) : typeof event)}`);
              result.events.push(event as Event);
              if (typeof event.properties?.token === "string") {
                const fingerprint = createHash("sha256").update(event.properties.token).digest("hex").slice(0, 12);
                if (!result.tokenFingerprints.includes(fingerprint)) result.tokenFingerprints.push(fingerprint);
              }
            }
          } catch (error) { result.failures.push(`Could not inspect ${url.pathname}: ${String(error)}`); }
          await route.fulfill({ headers: { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" }, json: { status: 1 } });
          return;
        }
        // Unexpected replay/extension/ingestion endpoints fail the assertion;
        // they are never allowed to reach PostHog.
        result.failures.push(`Unexpected PostHog request: ${safePath}`);
        await route.abort("blockedbyclient");
        return;
      }
      if (url.origin === origin) {
        if (url.pathname === "/_next/image") return route.abort("blockedbyclient");
        if (url.pathname === "/api/miami/pickup" && request.method() === "GET") {
          return route.fulfill({ json: { pickup: null, missing: false } });
        }
        if (!["GET", "HEAD"].includes(request.method()) || url.pathname.startsWith("/api/")) {
          result.failures.push(`Blocked application side effect: ${request.method()} ${url.pathname}`);
          await route.fulfill({ status: 503, json: { error: "Test harness forbids provider and form requests" } });
          return;
        }
        const target = new URL(url.pathname + url.search, upstream);
        if (target.origin !== upstream.origin) return route.abort("blockedbyclient");
        // No redirect may escape this localhost fetch. Browser redirects are
        // intercepted again by this handler before any network operation.
        const response = await route.fetch({ url: target.href, headers: { ...request.headers(), host: upstream.host }, maxRedirects: 0 });
        await route.fulfill({ response });
        return;
      }
      // Block GA, Meta, Cloudflare beacons, remote media and all other external
      // origins. This includes accidental links to the real production host.
      await route.abort("blockedbyclient");
    });
    return result;
  }

  async function consentAnalytics(page: Page, enabled = true) {
    const dialog = page.getByRole("dialog", { name: "Cookie consent" });
    if (await dialog.isVisible()) await dialog.getByRole("button", { name: /^Manage( cookies)?$/ }).click();
    else await page.getByRole("button", { name: "Cookie Settings", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Cookie settings" });
    const toggle = panel.getByRole("button", { name: "Analytics cookies", exact: true });
    if ((await toggle.getAttribute("aria-pressed") === "true") !== enabled) await toggle.click();
    await panel.getByRole("button", { name: "Save preferences", exact: true }).click();
    await expect(panel).not.toBeVisible();
    await expect(dialog).not.toBeVisible();
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).analytics, consentKey)).toBe(enabled);
  }

  function views(result: Harness) { return result.events.filter(event => event.event === "$pageview"); }
  async function settle(page: Page) {
    // Negative assertions must span the application's load/idle gate and the
    // SDK's normal ~3s batching window, rather than pass before timers fire.
    await page.waitForLoadState("load");
    await page.waitForTimeout(4000);
  }
  function assertSafe(result: Harness) {
    expect(result.failures).toEqual([]);
    const allowed = new Set(["$pageview", "$pageleave", "CTA", "Signup", "Form Start", "Validation Error", "Submission Failure", "Garage Selection", "Page Depth", "Film Depth", "Video Play", "Video Progress", "Video Complete", "Video Replay", "Video Failure"]);
    for (const name of ["Miami Marketplace", "Florida Marketplace", "Tampa Marketplace", "City Request"]) allowed.add(name);
    expect(result.events.filter(event => !allowed.has(event.event)).map(event => event.event)).toEqual([]);
    if (result.events.length > 0) {
      expect(result.tokenFingerprints).toHaveLength(1);
      if (process.env.POSTHOG_E2E_KEY_FINGERPRINT) expect(result.tokenFingerprints[0]).toBe(process.env.POSTHOG_E2E_KEY_FINGERPRINT);
      console.log(`Captured PostHog project fingerprint: ${result.tokenFingerprints[0]}`);
    }
    for (const event of result.events) {
      expect(JSON.stringify(event)).not.toContain("private-fixture");
      expect(event.properties.$set).toBeUndefined();
      expect(event.properties.$set_once).toBeUndefined();
      expect(event.properties.$snapshot_data).toBeUndefined();
      expect(event.properties.$heatmap_data).toBeUndefined();
      expect(String(event.properties.$current_url)).not.toContain("private-fixture");
    }
  }

  test("the cookie panel discards unsaved edits and remembers a one-tap refusal", async ({ page, context }) => {
    const result = await isolate(context);
    await page.goto(productionOrigin + "/blog");
    const bar = page.getByRole("dialog", { name: "Cookie consent" });
    const panel = page.getByRole("dialog", { name: "Cookie settings" });
    const manage = bar.getByRole("button", { name: /^Manage( cookies)?$/ });
    await manage.click();
    const ads = panel.getByRole("button", { name: "Marketing cookies" });
    await expect(ads).toHaveAttribute("aria-pressed", "false");
    await expect(panel.getByRole("button", { name: "Analytics cookies" })).toHaveAttribute("aria-pressed", "false");
    await ads.click();
    await expect(ads).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(panel).not.toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), consentKey)).toBeNull();
    await manage.click();
    await expect(ads).toHaveAttribute("aria-pressed", "false");
    await panel.getByRole("button", { name: "Close without saving" }).click();
    await bar.getByRole("button", { name: "Reject all" }).click();
    await expect(bar).not.toBeVisible();
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), consentKey);
    expect(saved).toMatchObject({ analytics: false, marketing: false });
    await page.getByRole("button", { name: "Cookie Settings", exact: true }).click();
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { pressed: true })).toHaveCount(0);
    expect(result.requests).toEqual([]);
  });

  test("an undecided guest can reach the expanded Florida booking action above consent", async ({ page, context }) => {
    test.skip(process.env.POSTHOG_E2E_FLEET !== "1", "Requires a local assisted build with both catalogs.");
    const result = await isolate(context, {});
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto(productionOrigin + "/florida");
    const notice = page.getByRole("dialog", { name: "Cookie consent" });
    await expect(notice.getByRole("button", { name: "Reject all" })).toBeVisible();
    await expect(notice.getByRole("button", { name: "Accept all" })).toBeVisible();
    await expect(notice.getByRole("button", { name: /^Manage( cookies)?$/ })).toBeVisible();
    await page.getByRole("button", { name: /^Tampa / }).first().click();
    await page.locator("#florida-cars article button").first().click();
    const action = page.locator("#selected-car a[href*='/book']");
    await expect(action).toBeVisible();
    await expect.poll(async () => {
      const banner = await notice.boundingBox();
      const button = await action.boundingBox();
      return banner && button ? banner.y - (button.y + button.height) : -1;
    }).toBeGreaterThanOrEqual(8);
    await action.click({ trial: true });
    expect(result.requests).toEqual([]);
    expect(result.failures).toEqual([]);
  });

  for (const market of ["miami", "tampa"] as const) {
    test(`marketplace ${market} car view and outbound click match the same verified listing`, async ({ page, context }) => {
      test.skip(process.env.POSTHOG_E2E_FLEET !== "1", "Requires a local assisted build with both catalogs.");
      const miami = market === "miami";
      const eventName = miami ? "Miami Marketplace" : "Florida Marketplace";
      const placement = miami ? "miami-detail" : "florida-card";
      const result = await isolate(context, { consent: !miami });
      const matching = (action: string) => result.events.filter(e => e.event === eventName && e.properties.action === action);
      const outbound: string[] = [];
      await page.route("https://book.exotiq.rent/**", route => {
        outbound.push(route.request().url());
        return route.fulfill({ status: 204 });
      });
      let path = "/florida";
      if (miami) {
        await page.goto(productionOrigin + "/miami");
        path = await page.locator("#collection-cars article a").first().getAttribute("href") || "";
        expect(path).toMatch(/^\/miami\/[a-z0-9-]+$/);
      }
      await page.goto(productionOrigin + path + "?utm_source=instagram&utm_medium=paid_social&utm_campaign=miami_launch&email=private-fixture");
      if (miami) {
        await expect(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
        expect(result.requests).toEqual([]);
        await consentAnalytics(page);
      } else {
        await expect.poll(() => views(result).length, { timeout: 15000 }).toBe(1);
        await page.getByRole("button", { name: /^Tampa / }).first().click();
        await page.locator('#florida-cars article button:has([data-market="Tampa"])').first().click();
      }
      const link = page.locator('a[href^="https://book.exotiq.rent/"][href$="/book"]').first();
      await expect(link).toBeVisible();
      const listing = new URL((await link.getAttribute("href"))!);
      expect(listing.pathname.split("/")[1]).toBe(miami ? "miami" : "exotics-by-the-bay");
      await expect.poll(() => matching("car_view").length, { timeout: 15000 }).toBe(1);
      expect(matching("booking_handoff")).toHaveLength(0);
      await link.click();
      await expect.poll(() => matching("booking_handoff").length).toBe(1);
      expect(outbound).toHaveLength(1);
      expect(new URL(outbound[0]).pathname).toBe(listing.pathname);
      expect(new URL(outbound[0]).searchParams.get("utm_source")).toBe("driveexotiq");
      for (const action of ["car_view", "booking_handoff"]) {
        expect(matching(action)).toHaveLength(1);
        const props = matching(action)[0].properties;
        expect([props.market, props.placement, props.car_id]).toEqual([market, placement, listing.pathname.split("/")[2]]);
        expect([props.acquisition_channel, props.utm_source]).toEqual(["paid", "instagram"]);
      }
      expect(views(result).map(e => e.properties.is_entry)).toEqual(["yes"]);
      assertSafe(result);
    });
  }

  test("no SDK traffic before consent, including form focus and public navigation", async ({ page, context }) => {
    const result = await isolate(context);
    await page.goto(`${productionOrigin}/apply`);
    await expect(page.getByRole("dialog", { name: "Cookie consent" })).toBeVisible();
    await page.locator('input[name="email"]').focus();
    await page.locator('footer a[href="/sponsor"]').click();
    await expect(page).toHaveURL(`${productionOrigin}/sponsor`);
    await settle(page);
    expect(result.requests).toEqual([]);
    assertSafe(result);
  });

  test("consent starts one SDK lifecycle, preserves named events and deduplicates pageviews", async ({ page, context }) => {
    const result = await isolate(context);
    await page.goto(`${productionOrigin}/apply?email=private-fixture#private-fixture`);
    await consentAnalytics(page);
    await expect.poll(() => views(result).length, { timeout: 15000 }).toBe(1);
    await page.locator('input[name="email"]').fill("private-fixture@example.com");
    await page.locator('footer a[href="/sponsor"]').click();
    await expect(page).toHaveURL(`${productionOrigin}/sponsor`);
    await expect.poll(() => views(result).length, { timeout: 15000 }).toBe(2);
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent("cookie-consent-changed"));
      window.dispatchEvent(new Event("storage"));
    });
    await settle(page);
    expect(views(result).map(event => event.properties.$pathname)).toEqual(["/apply", "/sponsor"]);
    expect(new Set(views(result).map(event => event.properties.distinct_id)).size).toBe(1);
    expect(typeof views(result)[0].properties.distinct_id).toBe("string");
    expect(result.configLoads).toHaveLength(1);
    expect(result.events.some(event => event.event === "Form Start" && event.properties.form === "apply")).toBe(true);
    expect(result.events.some(event => event.event === "CTA" && event.properties.href === "/sponsor")).toBe(true);
    expect(JSON.stringify(result.events)).not.toContain("private-fixture");
    const storage = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    expect(storage.filter(key => /^(ph_|posthog)/i.test(key))).toEqual([]);
    expect((await context.cookies()).filter(cookie => /^(ph_|posthog)/i.test(cookie.name))).toEqual([]);
    assertSafe(result);
  });

  test("revocation stops collection and a later grant resumes without reinitializing", async ({ page, context }) => {
    const result = await isolate(context);
    await page.goto(`${productionOrigin}/apply`);
    await consentAnalytics(page);
    await expect.poll(() => views(result).length, { timeout: 15000 }).toBe(1);
    await consentAnalytics(page, false);
    const count = result.events.length;
    await page.locator('footer a[href="/sponsor"]').click();
    await expect(page).toHaveURL(`${productionOrigin}/sponsor`);
    await page.locator('input[name="email"]').focus();
    await settle(page);
    expect(result.events.length).toBe(count);
    await consentAnalytics(page);
    await expect.poll(() => views(result).length, { timeout: 15000 }).toBe(2);
    expect(views(result)[1].properties.$pathname).toBe("/sponsor");
    expect(result.configLoads).toHaveLength(1);
    assertSafe(result);
  });

  for (const signal of ["gpc", "dnt"] as const) {
    test(`${signal.toUpperCase()} overrides stored and newly granted analytics consent`, async ({ page, context }) => {
      const result = await isolate(context, { consent: true, signal });
      await page.goto(`${productionOrigin}/apply`);
      await consentAnalytics(page, false);
      await consentAnalytics(page, true);
      await page.locator('input[name="email"]').focus();
      await settle(page);
      expect(result.requests).toEqual([]);
      assertSafe(result);
    });
  }

  test("production config refuses a nonproduction origin even with consent", async ({ page, context }) => {
    const origin = "https://not-production.invalid";
    const result = await isolate(context, { origin, consent: true });
    await page.goto(`${origin}/apply`);
    await page.locator('input[name="email"]').focus();
    await settle(page);
    expect(result.requests).toEqual([]);
    assertSafe(result);
  });
});
