import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { floridaBooking, floridaListings, tampaSupplier } = await import("@/lib/miami/florida");
const { searchDestination } = await import("@/lib/miami/destinations");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const miami = cars.find((c) => c.id === "ferrari-purosangue-2");
const tampa = { ...miami, supplier: tampaSupplier };
const search = {
  mode: "preview",
  assisted: true,
  live: false,
  sample: false,
  paused: [],
  busy: [],
  scenario: "",
  start: "2027-01-15",
  end: "2027-01-17",
  today: "2026-12-16",
  availability: "idle",
};

test("Florida keeps identical slugs distinct by pickup city and respects city-specific holds", () => {
  const [a, b] = floridaListings([miami], [tampa], search);
  assert.equal(a.city, "Miami");
  assert.equal(b.city, "Tampa");
  const suffix = "/ferrari-purosangue-2/book?start=2027-01-15&end=2027-01-17";
  assert.equal(floridaBooking(a, search), "https://book.exotiq.rent/miami" + suffix);
  assert.equal(floridaBooking(b, search), "https://book.exotiq.rent/exotics-by-the-bay" + suffix);
  assert.equal(
    floridaBooking(b, { ...search, start: "", end: "" }),
    "https://book.exotiq.rent/exotics-by-the-bay/ferrari-purosangue-2/book",
  );
  for (const hold of [{ paused: [miami.slug] }, { busy: [miami.slug] }]) {
    assert.deepEqual(floridaListings([miami], [tampa], { ...search, ...hold }), [b]);
    assert.equal(floridaBooking(a, { ...search, ...hold }), null);
  }
  assert.deepEqual(floridaListings([tampa], [miami], search), []);
  assert.deepEqual(floridaListings([], [{ ...tampa, minDays: 3 }], search), []);
});

test("Florida never reassigns a listing to the other city or forwards an invalid trip", () => {
  const [a, b] = floridaListings([miami], [tampa], search);
  for (const entry of [a, b]) {
    for (const change of [{ sample: true }, { scenario: "timeout" }, { end: "" }, { end: search.start }])
      assert.equal(floridaBooking(entry, { ...search, ...change }), null);
    for (const change of [{ daily: 0 }, { slug: "../../other" }, { slug: "different-car" }])
      assert.equal(floridaBooking({ ...entry, car: { ...entry.car, ...change } }, search), null);
  }
  assert.equal(floridaBooking({ ...a, city: "Tampa" }, search), null);
  assert.equal(floridaBooking({ ...b, city: "Miami" }, search), null);
  assert.equal(floridaBooking(a, { ...search, live: true, assisted: false }), null);
});

test("market holds preserve the chosen city and disable exact links even with stale catalog rows", () => {
  const [a, b] = floridaListings([miami], [tampa], search);
  const { start, end, today } = search;
  const target = (city, holds) => searchDestination(city, holds, start, end, today);
  for (const pausedMarkets of [[], ["miami"], ["tampa"], ["miami", "tampa"]]) {
    const state = { ...search, pausedMarkets };
    const holdMiami = pausedMarkets.includes("miami");
    const holdTampa = pausedMarkets.includes("tampa");
    assert.deepEqual(floridaListings([miami], [tampa], state), [
      ...(holdMiami ? [] : [a]),
      ...(holdTampa ? [] : [b]),
    ]);
    assert.equal(floridaBooking(a, state), holdMiami ? null : floridaBooking(a, search));
    assert.equal(floridaBooking(b, state), holdTampa ? null : floridaBooking(b, search));
    assert.deepEqual(target("miami", pausedMarkets), {
      path: holdMiami ? "/miami/concierge" : "/miami",
      paused: holdMiami,
    });
    assert.deepEqual(target("tampa", pausedMarkets), {
      path: holdTampa
        ? "/request-city?city=tampa"
        : "https://book.exotiq.rent/exotics-by-the-bay?start=2027-01-15&end=2027-01-17",
      paused: holdTampa,
    });
    assert.deepEqual(target("florida", pausedMarkets), {
      path: holdMiami && holdTampa ? "/request-city" : "/florida",
      paused: holdMiami && holdTampa,
    });
    assert.deepEqual(target("other", pausedMarkets), { path: "/request-city", paused: false });
  }
});
