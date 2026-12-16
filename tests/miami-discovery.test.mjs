import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
import test from "node:test";
import { resolveSitemap } from "next/dist/build/webpack/loaders/metadata/resolve-route-data.js";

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
const { listingReference, collectionMetadata, collectionGraph, collectionPage, rentalGraph, rentalPage, storyGraph, storyPage, site } =
  await import("@/lib/miami/discovery");
const { relatedRentals } = await import("@/lib/miami/related-rentals");
const { RentalSchema, CollectionGuide } = await import("@/components/miami/RentalDiscovery");
const { stories } = await import("@/lib/miami/stories");
const { toFleet, toTampaFleet } = await import("@/lib/miami/server/catalog");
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
  t.after(() => { process.env.MIAMI_PAUSED_MARKETS = ""; });
  const request = t.mock.method(globalThis, "fetch", (_url, { body }) => {
    const tampa = JSON.parse(body)._team_slug === "exotics-by-the-bay";
    return Response.json((tampa ? ["bay-1"] : ["active-2", "paused-1"]).map((vehicle_slug) => ({
      vehicle_slug, make: "Test", model: "Coupe", hero_image_url: photoBase + vehicle_slug + " & side.jpg",
    })));
  });
  for (const paused of ["", "miami", "tampa", "miami,tampa"]) {
    process.env.MIAMI_PAUSED_MARKETS = paused;
    const entries = await sitemap();
    const paths = entries.map(({ url }) => new URL(url).pathname);
    const xml = resolveSitemap(entries);
    const text = await GET().text();
    const miamiOpen = !paused.includes("miami");
    const tampaOpen = !paused.includes("tampa");
    assert.equal(paths.includes("/miami"), miamiOpen);
    assert.equal(paths.includes("/miami/active-2"), miamiOpen);
    assert.equal(paths.includes("/florida"), miamiOpen || tampaOpen);
    assert.match(xml, /xmlns:image="http:\/\/www.google.com\/schemas\/sitemap-image\/1.1"/);
    assert.equal(xml.includes("active-2%20&amp;%20side.jpg</image:loc>"), miamiOpen);
    assert.equal(xml.includes("bay-1%20&amp;%20side.jpg</image:loc>"), tampaOpen);
    assert.doesNotMatch(xml, /paused-1|book\.exotiq\.rent|<loc>[^<]*bay-1|&amp;amp;/);
    assert.match(text, /driveexotiq\.com\/sitemap\.xml/);
    assert.equal(text.includes("USD per day before taxes and fees"), miamiOpen || tampaOpen);
    for (const story of stories) {
      const { url, image } = storyPage(story);
      assert.ok(text.includes(site + url));
      assert.ok(entries.find((entry) => entry.url === site + url)?.images.includes(site + image));
    }
    assert.ok(!paths.some((path) => /paused-1|marketplace|concierge|request-city|garage/.test(path)));
    assert.equal(text.includes("driveexotiq.com/miami)"), miamiOpen);
    assert.equal(text.includes("driveexotiq.com/florida)"), miamiOpen || tampaOpen);
    assert.equal(text.includes("Tampa"), tampaOpen);
    assert.equal(text.includes("book.exotiq.rent"), miamiOpen || tampaOpen);
    assert.doesNotMatch(text, /Rentals are not available|upcoming/);
  }
  // One scoped public feed read for each open market, none when paused.
  assert.equal(request.mock.callCount(), 4);
});

test("off and sample modes never direct retrieval agents to a live Florida booking", () => {
  const off = buildLlmsText(false, false, "off");
  assert.match(off, /Rentals are not available/);
  assert.match(off, /\/marketplace/);
  const sample = buildLlmsText(true, true, "preview");
  assert.match(sample, /Preview inquiries are simulated/);
  assert.doesNotMatch(off + sample, /\/florida|book\.exotiq\.rent/);
});

function listings(count) {
  return Array.from({ length: count }, (_, index) => ({
    make: "Make " + (index % 8),
    model: "Coupe " + index,
    year: 2025,
    daily_rate: 500 + index,
    vehicle_slug: "coupe-" + index,
    pickup_city: "Miami",
    pickup_state: "FL",
    hero_image_url: photoBase + index + ".jpg",
  }));
}

test("only visible, undated Miami results are declared in the collection", async (t) => {
  const rows = listings(215);
  const paused = { ...rows[0], vehicle_slug: "paused-1" };
  const request = t.mock.method(globalThis, "fetch", () => Response.json([paused, ...rows]));
  const guide = await CollectionGuide({ area: "miami" });
  const graph = guide.props.children[0].props.data;
  assert.deepEqual(graph, collectionGraph(collectionPage("miami", []), toFleet(rows.slice(0, 12))));
  assert.equal(graph.mainEntity.itemListElement[11].position, 12);
  assert.equal(graph.mainEntity.itemListElement[11].url, site + "/miami/coupe-11");
  const dated = await CollectionGuide({ area: "miami", dated: true });
  assert.equal(dated.props.children[0].props.data.mainEntity, undefined);
  assert.equal(request.mock.callCount(), 1);
});

test("Florida lists both fleets without turning a Tampa card into a Miami link", async (t) => {
  const rows = listings(15);
  t.mock.method(globalThis, "fetch", () => Response.json(rows));
  const tampa = toTampaFleet(rows.map((row) => ({ ...row, make: "Tampa" })));
  const guide = await CollectionGuide({ area: "florida", tampa });
  const items = guide.props.children[0].props.data.mainEntity.itemListElement;
  assert.equal(items.length, 12);
  assert.equal(items[0].url, site + "/miami/coupe-0");
  assert.equal(items[1].url, undefined);
  assert.equal(items[1].item.name, tampa[0].name);
  assert.equal(items[11].item.name, tampa[5].name);
});

test("a rental has a public identity, an explicit USD starting day rate and only verified pickup data", () => {
  const car = toFleet(listings(3))[2];
  const photos = [car.image];
  const pickup = { city: "Coral Gables", state: "FL" };
  const graph = rentalGraph(car, photos, pickup, false);
  const { offers } = graph.mainEntity;
  assert.equal(graph.isPartOf["@id"], site + "/#website");
  assert.equal(graph.publisher["@id"], site + "/#organization");
  assert.deepEqual(graph.breadcrumb.itemListElement.map(({ item }) => item), [
    site + "/", site + "/miami", site + "/miami/coupe-2",
  ]);
  assert.equal(graph.mainEntity["@type"], "Car");
  assert.equal(graph.mainEntity["@id"], site + "/miami/coupe-2#car");
  assert.equal(offers.businessFunction["@id"], "http://purl.org/goodrelations/v1#LeaseOut");
  assert.equal(offers.availableAtOrFrom.address.addressLocality, pickup.city);
  assert.equal(offers.priceSpecification.minPrice, 502);
  assert.equal(offers.priceSpecification.priceCurrency, "USD");
  assert.equal(offers.priceSpecification.referenceQuantity.unitCode, "DAY");
  assert.equal(offers.availability, undefined);
  assert.equal(offers.price, undefined);
  assert.match(rentalPage(car, pickup).description, /Pickup in Coral Gables, FL\. From \$502\/day/);
  assert.equal(rentalGraph(car, photos, null, false).mainEntity.offers.availableAtOrFrom, undefined);
  assert.equal(rentalGraph(car, photos, pickup, true).mainEntity.offers, undefined);
  assert.equal(rentalGraph({ ...car, daily: 0 }, photos, pickup, false).mainEntity.offers, undefined);
  assert.match(rentalPage({ ...car, daily: 0 }, null).description, /Ask for pricing/);
});

test("schema protects the script boundary and connects journal stories to the same publisher", () => {
  const data = { name: "</script><script>alert('injected')</script>" };
  const html = RentalSchema({ data }).props.dangerouslySetInnerHTML.__html;
  assert.doesNotMatch(html, /</);
  assert.deepEqual(JSON.parse(html), data);
  for (const story of stories) {
    const { mainEntity, url } = storyGraph(story);
    assert.equal(mainEntity["@type"], "Article");
    assert.equal(mainEntity.publisher["@id"], site + "/#organization");
    assert.equal(url, site + storyPage(story).url);
    assert.equal(mainEntity.image, site + storyPage(story).image);
  }
});

test("the entire public fleet is reachable by local links without scroll or private dates", () => {
  const cars = toFleet(listings(215));
  const search = {
    cars, start: "", end: "", paused: [cars[8].id], mode: "assisted", busy: [], scenario: "",
  };
  const seen = new Set([cars[0]]);
  for (const current of seen) {
    const neighbors = relatedRentals(current, search);
    assert.ok(neighbors.length <= 3);
    assert.equal(new Set(neighbors).size, neighbors.length);
    assert.ok(!neighbors.includes(current));
    for (const car of neighbors) seen.add(car);
  }
  assert.equal(seen.size, 214);
  assert.equal(seen.has(cars[8]), false);
  assert.deepEqual(relatedRentals(cars[0], { ...search, pausedMarkets: ["miami"] }), []);
  const dated = {
    ...search, start: "2030-01-01", end: "2030-01-02", cars: cars.slice(0, 3), busy: [cars[2].id],
  };
  dated.cars[1].minDays = 2;
  assert.deepEqual(relatedRentals(cars[0], dated), []);
});

test("public variants distinguish duplicate cars without treating model numbers as listing references", () => {
  const example = toFleet(listings(3))[2];
  const car = { ...example, name: "Mercedes-Benz GLS 600", id: "mercedes-benz-gls-600", color: "Black" };
  const variant = { ...car, id: car.id + "-2" };
  const fleet = [car, variant];
  assert.equal(listingReference(car, fleet), "");
  assert.equal(listingReference(variant, fleet), "Listing 2");
  assert.equal(listingReference(variant, [variant]), "");
  const page = rentalPage(variant, { city: "Miami Beach", state: "FL" }, listingReference(variant, fleet));
  assert.match(page.title, /Black 2025 Mercedes-Benz GLS 600 rental in Miami Beach · Listing 2/);
  assert.match(page.description, /Listing 2/);
  assert.equal(page.url, "/miami/" + variant.id);
});
