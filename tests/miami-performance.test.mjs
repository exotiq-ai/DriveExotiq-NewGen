import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
import { gzipSync } from "node:zlib";

register("./preview-loader.mjs", import.meta.url);

const { editorialPicks, featured, homeInventory } = await import("@/lib/miami/merchandising");
const { cars: samples } = await import("@/lib/miami/server/preview-fleet");

const cars = [...samples];
while (cars.length < 215) {
  const id = "extra-car-" + cars.length;
  cars.push({ ...samples[0], id, slug: id, image: `https://example.test/${id}.jpg`, minDays: cars.length % 3 + 1 });
}

test("the homepage sends full data only for editorial candidates but keeps every Garage ID", () => {
  const home = homeInventory(cars);
  assert.deepEqual(home.inventory, cars.map(({ id, minDays }) => ({ id, minDays })));
  assert.deepEqual(home.cars, cars.filter((car) => featured.includes(car.id)));
  const payload = JSON.stringify(home);
  const full = JSON.stringify({ cars });
  assert.ok(payload.length < full.length / 3);
  assert.ok(gzipSync(payload).length < gzipSync(full).length / 2);
});

test("compact homepage preserves the full fleet's trip counts and editorial order", () => {
  const base = { mode: "assisted", scenario: "", paused: [], busy: [], start: "", end: "" };
  const dates = { start: "2027-03-13", end: "2027-03-14" };
  for (const changes of [
    {},
    dates,
    { ...dates, mode: "connected", busy: [cars[0].id, cars[199].id], paused: [cars[2].id, cars[190].id] },
    { mode: "preview", scenario: "removed" },
    { paused: featured },
    { pausedMarkets: ["miami"] },
  ]) {
    const search = { ...base, ...changes };
    assert.deepEqual(editorialPicks({ ...search, ...homeInventory(cars) }), editorialPicks({ ...search, cars }));
  }
  assert.deepEqual(editorialPicks({ ...base, ...homeInventory([]) }), { days: 0, picks: [], count: 0 });
});
