import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
import test from "node:test";

register("./preview-loader.mjs", import.meta.url);
Object.assign(process.env, {
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_FORM_MODE: "live",
  NEXT_PUBLIC_SUPABASE_URL: "https://drive.invalid",
  MIAMI_MODE: "assisted",
  MIAMI_ALERT_EMAIL: "local@example.test",
  MIAMI_DESK_PASSWORD: randomUUID(),
  MIAMI_PUBLISHABLE_KEY: randomUUID(),
  SUPABASE_SERVICE_ROLE_KEY: randomUUID(),
  RESEND_API_KEY: randomUUID(),
  MIAMI_PAUSED_CARS: "paused-1",
  MIAMI_PAUSED_MARKETS: "",
});
const { collectionMetadata } = await import("@/lib/miami/discovery");
const { GET } = await import("../app/llms.txt/route.ts");
const { default: sitemap } = await import("../app/sitemap.ts");
const { photoBase } = await import("@/lib/miami/server/catalog");
const { buildLlmsText } = await import("@/lib/llms");

test("collection link previews describe the selected page and suppress paused markets", () => {
  for (const area of ["miami", "florida"]) {
    const meta = collectionMetadata(area, []);
    assert.equal(meta.alternates.canonical, "/" + area);
    assert.equal(meta.openGraph.url, "/" + area);
    assert.match(meta.openGraph.title, new RegExp(area, "i"));
    assert.equal(meta.twitter.description, meta.description);
    assert.match(meta.openGraph.description, /daily rates/);
  }
  assert.doesNotMatch(collectionMetadata("florida", ["tampa"]).title, /Tampa/);
  assert.doesNotMatch(collectionMetadata("florida", ["miami"]).description, /Miami/);
  assert.equal(collectionMetadata("miami", ["miami"]).robots.index, false);
  assert.equal(collectionMetadata("florida", ["miami", "tampa"]).robots.index, false);
});

test("active collections and public cars agree across the sitemap and rental guide", async (t) => {
  const request = t.mock.method(globalThis, "fetch", () =>
    Response.json(["active-2", "paused-1"].map((vehicle_slug) => ({
      vehicle_slug, make: "Test", model: "Coupe", hero_image_url: photoBase + "local.jpg",
    }))),
  );
  for (const paused of ["", "miami", "tampa", "miami,tampa"]) {
    process.env.MIAMI_PAUSED_MARKETS = paused;
    const paths = (await sitemap()).map(({ url }) => new URL(url).pathname);
    const text = await GET().text();
    const miamiOpen = !paused.includes("miami");
    const tampaOpen = !paused.includes("tampa");
    assert.equal(paths.includes("/miami"), miamiOpen);
    assert.equal(paths.includes("/miami/active-2"), miamiOpen);
    assert.equal(paths.includes("/florida"), miamiOpen || tampaOpen);
    assert.ok(!paths.some((path) => /paused-1|marketplace|concierge|request-city|garage/.test(path)));
    assert.equal(text.includes("driveexotiq.com/miami)"), miamiOpen);
    assert.equal(text.includes("driveexotiq.com/florida)"), miamiOpen || tampaOpen);
    assert.equal(text.includes("Tampa"), tampaOpen);
    assert.equal(text.includes("book.exotiq.rent"), miamiOpen || tampaOpen);
    assert.doesNotMatch(text, /Rentals are not available|upcoming/);
  }
  assert.equal(request.mock.callCount(), 2);
});

test("off and sample modes never direct retrieval agents to a live Florida booking", () => {
  const off = buildLlmsText(false, false, "off");
  assert.match(off, /Rentals are not available/);
  assert.match(off, /\/marketplace/);
  const sample = buildLlmsText(true, true, "preview");
  assert.match(sample, /Preview inquiries are simulated/);
  assert.doesNotMatch(off + sample, /\/florida|book\.exotiq\.rent/);
});
