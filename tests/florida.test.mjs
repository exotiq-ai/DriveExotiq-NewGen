import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { floridaBooking, floridaListings, tampaSupplier } = await import("@/lib/miami/florida");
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
