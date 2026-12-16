import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { cars } = await import("@/lib/miami/server/preview-fleet");
const { bookingUrl, quoteFor, startingRate, tripDays } = await import("@/lib/miami/quotes");
const { toFleet, photoBase } = await import("@/lib/miami/server/catalog");
const { GET } = await import("../app/api/miami/trip/route.ts");
const trip = {
  start: "2027-01-15",
  end: "2027-01-17",
  today: "2026-12-16",
  mode: "preview",
  paused: [],
  scenario: "",
  live: true,
  availability: "ready",
  busy: [],
};
const mc = cars.find((c) => c.id === "mclaren-765lt");
const price = { cents: 715336 };

test("published rates and exact Exotiq links work without a Drive quote or calendar read", async (t) => {
  const { miamiExperience } = await import("@/lib/miami/config");
  const original = { ...process.env };
  t.after(() => {
    for (const key of [
      "MIAMI_PREVIEW_ASSISTED",
      "MIAMI_PUBLISHABLE_KEY",
      "MIAMI_MODE",
      "NEXT_PUBLIC_SITE_MODE",
    ])
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
  });
  Object.assign(process.env, {
    MIAMI_PREVIEW_ASSISTED: "1",
    MIAMI_PUBLISHABLE_KEY: "test-key",
    MIAMI_MODE: "preview",
    NEXT_PUBLIC_SITE_MODE: "preview",
  });
  const network = t.mock.method(global, "fetch", () => {
    throw Error("unexpected network access");
  });
  const assisted = miamiExperience("preview");
  assert.deepEqual(assisted, { assisted: true, live: false, sample: false });
  assert.equal(miamiExperience("connected").live, true);
  assert.equal(miamiExperience("assisted").live, false);
  assert.equal(miamiExperience("off").live, false);
  for (const dates of [{}, { start: "", end: "" }]) {
    const state = { ...trip, ...dates, ...assisted };
    const daily = quoteFor(mc, state, price);
    assert.equal(daily.state, "daily");
    assert.equal(daily.cents, undefined);
    assert.equal(startingRate(mc), "From " + daily.amount + "/day");
    const expected =
      "https://book.exotiq.rent/miami/mclaren-765lt/book" +
      (state.start ? "?start=2027-01-15&end=2027-01-17" : "");
    assert.equal(bookingUrl(mc, state, daily, true), expected);
    assert.equal(bookingUrl(mc, { ...state, mode: "assisted" }, daily), expected);
    assert.equal(bookingUrl(mc, state, quoteFor(mc, trip, price), true), null);
    for (const changes of [
      { sample: true },
      { sample: undefined },
      { paused: [mc.id] },
      { busy: [mc.id] },
      { scenario: "timeout" },
      { end: "2026-12-01" },
      { start: "2025-12-01", end: "" },
    ])
      assert.equal(bookingUrl(mc, { ...state, ...changes }, daily), null);
    for (const rate of [0, 0.001, -2, NaN, Infinity]) {
      const invalid = { ...mc, daily: rate };
      assert.equal(startingRate(invalid), "");
      assert.equal(quoteFor(invalid, state).label, "Price on request");
      assert.equal(bookingUrl(invalid, state, daily), null);
    }
  }
  assert.equal(quoteFor({ ...mc, minDays: 3 }, { ...trip, mode: "assisted" }).state, "unavailable");
  const response = await GET(new Request("http://localhost/api/miami/trip?start=2027-01-15&end=2027-01-17"));
  assert.equal(response.status, 404);
  assert.equal(network.mock.callCount(), 0);
});

test("only opted-in connected trips add fixed campaign labels, preserving the exact listing", () => {
  const car = cars.find((c) => c.id === "ferrari-purosangue-2");
  for (const dates of [{}, { start: "", end: "" }]) {
    const state = {
      ...trip,
      ...dates,
      mode: "connected",
      utm_content: "private@example.test",
      token: "secret",
    };
    const quote = quoteFor(car, state, price);
    const clean = bookingUrl(car, state, quote);
    assert.equal(bookingUrl(car, { ...state, mode: "preview" }, quote, true), clean);
    assert.doesNotMatch(clean, /utm_|secret|private/);
    const tagged = new URL(bookingUrl(car, state, quote, true));
    assert.equal(tagged.pathname, "/miami/ferrari-purosangue-2/book");
    assert.deepEqual(Object.fromEntries(tagged.searchParams), {
      ...(state.start && { start: trip.start, end: trip.end }),
      utm_source: "driveexotiq",
      utm_medium: "referral",
      utm_campaign: "miami",
      utm_content: "detail",
    });
  }
});

test("only authoritative amounts enable a connected dated handoff, without forwarding private URL parameters", () => {
  const result = quoteFor(mc, trip, price);
  assert.equal(result.amount, "$7,153.36");
  assert.equal(
    bookingUrl(mc, { ...trip, token: "secret" }, result),
    "https://book.exotiq.rent/miami/mclaren-765lt/book?start=2027-01-15&end=2027-01-17",
  );
  assert.equal(quoteFor(mc, trip).state, "loading");
  assert.equal(tripDays({ start: "2027-03-13", end: "2027-03-15" }), 2);
  const duplicate = cars.find((item) => item.id === "ferrari-purosangue-2");
  const open = { ...trip, start: "", end: "" };
  assert.equal(
    bookingUrl(duplicate, open, quoteFor(duplicate, open)),
    "https://book.exotiq.rent/miami/ferrari-purosangue-2/book",
  );
  assert.equal(
    bookingUrl(duplicate, trip, quoteFor(duplicate, trip, price)),
    "https://book.exotiq.rent/miami/ferrari-purosangue-2/book?start=2027-01-15&end=2027-01-17",
  );
  assert.equal(bookingUrl({ ...mc, slug: "../../other" }, trip, result), null);
  assert.equal(bookingUrl({ ...mc, supplier: { key: "ark" } }, trip, result), null);
  assert.equal(bookingUrl(mc, { ...trip, today: "2027-01-16" }, result), null);
});

test("paused, busy, interrupted, offline and assisted states have no total or booking link", () => {
  for (const change of [
    { paused: [mc.id] },
    { busy: [mc.id] },
    { availability: "error" },
    { availability: "loading" },
    { mode: "assisted" },
    { scenario: "timeout" },
    { scenario: "unavailable" },
    { scenario: "removed" },
    { live: false },
  ]) {
    const state = { ...trip, ...change };
    const result = quoteFor(mc, state, price);
    assert.equal(result.cents, undefined);
    assert.equal(bookingUrl(mc, state, result), null);
  }
  assert.equal(quoteFor(mc, trip, "error").state, "timeout");
  assert.equal(quoteFor(mc, trip, "unavailable").state, "unavailable");
  assert.equal(quoteFor({ ...mc, minDays: 3 }, trip, price).state, "unavailable");
  assert.equal(quoteFor({ ...mc, daily: 0 }, trip, price).amount, "");
});

const row = {
  vehicle_slug: mc.slug,
  make: mc.brand,
  model: mc.model,
  hero_image_url: photoBase + "car.jpg",
  daily_rate: 2995,
};
test("only a valid model year from the catalog distinguishes an otherwise identical listing", async () => {
  const { listingDetails } = await import("@/lib/miami/catalog");
  const details = (year) => listingDetails(toFleet([{ ...row, color: "Ivory", year }])[0]);
  assert.equal(details(2024), "Ivory · 2024");
  for (const year of ["2024", null, 3, 2022.5, 9000]) assert.equal(details(year), "Ivory");
});
test("fleet rejects foreign images, absent covers, untrusted slugs and duplicate keys", () => {
  const invalid = [
    { hero_image_url: null },
    { hero_image_url: "https://example.org/pic" },
    { vehicle_slug: "x?start=y" },
    { vehicle_slug: "garage" },
    { hero_image_url: photoBase + "../not-a-car.jpg" },
  ];
  assert.deepEqual(toFleet(invalid.map((bad) => ({ ...row, ...bad }))), []);
  assert.throws(() => toFleet([row, row]));
  assert.equal(toFleet([{ ...row, daily_rate: -1 }])[0].daily, 0);
});

test("trip API scopes all public reads to Miami, includes the return day and rejects stale or mismatched totals", async (t) => {
  Object.assign(process.env, {
    MIAMI_MODE: "preview",
    NEXT_PUBLIC_SITE_MODE: "preview",
    MIAMI_PUBLISHABLE_KEY: "test-key",
  });
  const { addDays, miamiToday } = await import("@/lib/miami/dates");
  const start = addDays(miamiToday(), 5),
    end = addDays(start, 2);
  const url = "http://localhost/api/miami/trip?start=" + start + "&end=" + end;
  const car = "&car=" + mc.id;
  const req = (extra = "") => GET(new Request(url + extra));
  let calendar = [];
  let fields = {};
  const calls = [];
  t.mock.method(global, "fetch", async (target, opts) => {
    const name = target.split("/").at(-1);
    const body = JSON.parse(opts.body);
    calls.push({ name, body, cache: opts.cache });
    if (name === "public_team_fleet") return Response.json([row]);
    if (name === "public_fleet_busy") return Response.json(calendar);
    if (name === "public_vehicle_quote")
      return Response.json([
        { currency: "USD", rental_days: 2, grand_total_cents: 715336, protection_total_cents: 0, ...fields },
      ]);
    throw Error("unexpected read");
  });
  assert.equal((await req("&car=../ark")).status, 400);
  assert.equal(calls.length, 0);
  const ok = await req(car + "&recheck=1");
  assert.deepEqual(await ok.json(), price);
  assert.match(ok.headers.get("cache-control"), /no-store/);
  assert.deepEqual(calls[1], {
    name: "public_fleet_busy",
    cache: "no-store",
    body: { _team_slug: "miami", _range_start: start, _range_end: end },
  });
  assert.deepEqual(calls[2], {
    name: "public_vehicle_quote",
    cache: "no-store",
    body: {
      _team_slug: "miami",
      _vehicle_slug: mc.slug,
      _start_date: start,
      _end_date: end,
      _options: { protection: "decline" },
    },
  });
  calendar = [{ team_slug: "miami", vehicle_slug: mc.slug }];
  assert.deepEqual(await (await req()).json(), { busy: [mc.id] });
  assert.equal((await req(car + "&recheck=1")).status, 409);
  assert.equal((await req("&car=other")).status, 404);
  for (fields of [
    { currency: "EUR" },
    { grand_total_cents: 0 },
    { grand_total_cents: -1 },
    { protection_total_cents: 100 },
    { rental_days: 4 },
  ])
    assert.equal((await req(car)).status, 503);
  assert.ok(calls.every((c) => c.body._team_slug === "miami"));
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  assert.equal((await req(car)).status, 404);
});

test("a configured outage never substitutes sample cars and a missing cover stays hidden", async (t) => {
  const { getMiamiFleet } = await import("@/lib/miami/server/fleet");
  Object.assign(process.env, {
    MIAMI_MODE: "preview",
    NEXT_PUBLIC_SITE_MODE: "preview",
    MIAMI_PUBLISHABLE_KEY: "test-key",
  });
  let down = false;
  t.mock.method(global, "fetch", async (_url, opts) => {
    if (down) throw Error("offline");
    return Response.json([row, { ...row, vehicle_slug: "missing-cover", hero_image_url: null }]);
  });
  assert.deepEqual(
    (await getMiamiFleet()).map((car) => car.slug),
    [mc.slug],
  );
  down = true;
  assert.deepEqual(await getMiamiFleet(), []);
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  assert.equal((await getMiamiFleet()).length, cars.length);
  process.env.MIAMI_MODE = "off";
  assert.deepEqual(await getMiamiFleet(), []);
});
