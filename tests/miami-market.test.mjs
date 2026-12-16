import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
register("./preview-loader.mjs", import.meta.url);

const { validTrip, addDays, miamiToday } = await import("@/lib/miami/dates");
const { tampaAvailability } = await import("@/lib/miami/destinations");
const { analyticsPath, safeAnalyticsProps, setMiamiListingIds } = await import("@/lib/analytics-privacy");
const { cleanCampaignTags } = await import("@/lib/analytics-attribution");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { listingFor } = await import("@/lib/miami/catalog");
const { stories } = await import("@/lib/miami/stories");
const { buildLlmsText } = await import("@/lib/llms");
const { all, catalogQuery, matchingCars } = await import("@/lib/miami/browse");

test("Tampa searches open only the operator storefront and carry only valid trip dates", () => {
  const today = "2026-12-16";
  const storefront = "https://book.exotiq.rent/exotics-by-the-bay";
  assert.equal(
    tampaAvailability("2026-12-31", "2027-01-02", today),
    storefront + "?start=2026-12-31&end=2027-01-02",
  );
  for (const [start, end] of [
    ["", ""],
    [today, ""],
    ["", "2027-01-02"],
    ["2026-12-15", today],
    ["2027-01-01", today],
    ["2027-01-01", "2027-01-02&car=private"],
  ])
    assert.equal(tampaAvailability(start, end, today), storefront);
});

test("Miami search combines makes, colors, model variants and provider years without storing free text", () => {
  const find = (query, filters = {}) => matchingCars(cars, { ...all, query, ...filters });
  assert.equal(find("purosangue").length, 2);
  const [purple] = find("   ferrari   PUROSANGUE  purple  ");
  assert.equal(purple.slug, "ferrari-purosangue-2");
  assert.equal(find("purple", { make: "Porsche" }).length, 0);
  assert.equal(find("purple", { make: "Ferrari", body: "SUVs" }).length, 1);
  assert.equal(
    find("G 63").some((car) => car.slug === "mercedes-benz-amg-g63"),
    true,
  );
  assert.equal(
    find("huracán").some((car) => car.slug.includes("huracan")),
    true,
  );
  assert.equal(find("    ").length, cars.length);
  assert.equal(matchingCars([{ ...purple, year: 2025 }], { ...all, query: "2025 cherry" }).length, 1);
  assert.equal(catalogQuery(purple, "   purosangue purple  "), "Purosangue Purple");
  assert.equal(catalogQuery(purple, "Ferrari name@example.com"), "");
  assert.equal(catalogQuery(undefined, "custom request"), "");
});

test("Miami calendar uses Miami midnight and rejects past, partial, impossible and reversed dates", () => {
  const today = "2026-12-15";
  assert.equal(miamiToday(new Date("2026-12-16T04:59:59Z")), today);
  assert.equal(miamiToday(new Date("2026-12-16T05:00:00Z")), "2026-12-16");
  assert.equal(miamiToday(new Date("2027-07-15T04:00:00Z")), "2027-07-15");
  assert.equal(addDays("2027-03-13", 2), "2027-03-15");
  assert.ok(validTrip(today, addDays(today, 1), today));
  assert.ok(validTrip("2026-12-31", "2027-01-02", today));
  for (const [from, to] of [
    ["", today],
    [today, ""],
    [today, today],
    ["2026-12-14", today],
    ["2027-01-03", "2027-01-02"],
    ["2027-02-29", "2027-03-03"],
    [today, addDays(today, 181)],
    [addDays(today, 181), addDays(today, 183)],
  ]) {
    assert.equal(validTrip(from, to, today), false);
  }
});

test("Miami attribution is limited to approved non-contact categories and paths", () => {
  setMiamiListingIds(new Set(cars.map((c) => c.id)));
  assert.equal(analyticsPath("/miami/garage?share=gt#garage=private"), "/miami/garage");
  assert.equal(analyticsPath("/miami/private@example.com"), "/miami/detail");
  assert.deepEqual(
    safeAnalyticsProps({
      action: "car_saved",
      car_id: "mclaren-gt",
      email: "name@example.com",
      token: "secret",
      dated: "yes",
    }),
    { action: "car_saved", car_id: "mclaren-gt", dated: "yes" },
  );
  assert.deepEqual(safeAnalyticsProps({ action: "booking_confirmed", car_id: "guest@example.com" }), {});
  assert.deepEqual(
    safeAnalyticsProps({ outbound_campaign: "miami", outbound_content: "detail", search: "private" }),
    { outbound_campaign: "miami", outbound_content: "detail" },
  );
  assert.deepEqual(
    safeAnalyticsProps({ outbound_campaign: "private", outbound_content: "guest@example.com" }),
    {},
  );
  assert.deepEqual(
    cleanCampaignTags({
      utm_source: "instagram",
      utm_campaign: "miami_pilot",
      utm_content: "brickell",
      email: "a@b.com",
    }),
    { utm_source: "instagram", utm_campaign: "miami_pilot", utm_content: "brickell" },
  );
});

test("Drive uses one listing per public car and known cars for all three stories", () => {
  assert.equal(new Set(cars.map((car) => JSON.stringify(listingFor(car.id, cars)))).size, cars.length);
  assert.equal(listingFor("unmapped", cars), null);
  assert.deepEqual(
    stories.map((s) => [s.slug, s.car]),
    [
      ["miami-beach", "ferrari-488-spider"],
      ["design-district", "bentley-continental-gt"],
      ["brickell", "rolls-royce-cullinan"],
    ],
  );
  for (const story of stories) assert.equal(listingFor(story.car, cars).supplier_key, "miami");
  assert.match(buildLlmsText(true, true, "preview"), /Preview inquiries/);
  assert.doesNotMatch(buildLlmsText(false, false, "assisted"), /upcoming/);
  assert.match(buildLlmsText(false, false, "off"), /upcoming/);
});
