import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
register("./preview-loader.mjs", import.meta.url);

const { all, dailyOrder, matchingCars } = await import("@/lib/miami/browse");
const { editorialPicks, featured, homeInventory, journalCarId } = await import("@/lib/miami/merchandising");
const { toFleet, photoBase } = await import("@/lib/miami/server/catalog");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { stories } = await import("@/lib/miami/stories");
const search = { mode: "preview", scenario: "", paused: [], busy: [], start: "", end: "", cars };
const overlap = ["lamborghini-urus", "mclaren-gt", "mercedes-benz-amg-g63", "mercedes-benz-g550"];

test("daily-rate sorting keeps listings without a published price last in both directions", () => {
  const rows = [895, undefined, 0, 1295, 795.5, -1].map((daily_rate, index) => ({
    daily_rate,
    vehicle_slug: "example-" + index,
    make: "Example",
    model: "Coupe",
    hero_image_url: photoBase + "test.jpg",
  }));
  const byRate = (order) => toFleet(rows).sort((a, b) => dailyOrder(a, b, order)).map((car) => car.daily);
  assert.deepEqual(byRate("lowest"), [795.5, 895, 1295, 0, 0, 0]);
  assert.deepEqual(byRate("highest"), [1295, 895, 795.5, 0, 0, 0]);
});

test("all 215 Miami listings remain searchable without promoting unverified ARK calendars", () => {
  const rows = cars.map((car) => ({
    vehicle_slug: car.id,
    make: car.brand,
    model: car.model,
    hero_image_url: car.image,
  }));
  while (rows.length < 215) {
    rows.push({
      vehicle_slug: "sample-" + rows.length,
      make: "Sample",
      model: "SUV",
      hero_image_url: photoBase + "test.jpg",
    });
  }
  const fleet = toFleet(rows.reverse());
  const { count, picks } = editorialPicks({ ...search, cars: fleet });
  assert.equal(count, 215);
  assert.deepEqual(picks.map((car) => car.id), featured);
  assert.deepEqual(fleet.slice(0, featured.length), picks);
  for (const id of overlap) {
    const { name } = fleet.find((car) => car.id === id);
    assert.ok(matchingCars(fleet, { ...all, query: name }).some((car) => car.id === id));
    assert.ok(!featured.includes(id));
  }
  for (const id of overlap) assert.equal(journalCarId(search, id), undefined);
});

test("the Journal pairs each photo with one eligible car without changing the homepage selection", () => {
  const home = { ...search, ...homeInventory(cars) };
  assert.ok(!featured.includes("mclaren-570s-spider"));
  for (const { car } of stories) {
    assert.equal(journalCarId(home, car), car);
    assert.equal(journalCarId(search, car), car);
    assert.equal(journalCarId({ ...search, cars: [] }, car), undefined);
    assert.equal(journalCarId({ ...search, pausedMarkets: ["miami"] }, car), undefined);
  }
});

test("paused, busy and minimum-stay mismatches never fill editorial slots", () => {
  const [beach, district, brickell] = stories.map((story) => story.car);
  const request = {
    ...search,
    start: "2027-02-11",
    end: "2027-02-12",
    paused: [district],
    busy: [beach],
    cars: cars.map((car) => (car.id === brickell ? { ...car, minDays: 2 } : car)),
  };
  const trip = editorialPicks(request);
  for (const { car } of stories) assert.equal(journalCarId(request, car), undefined);
  assert.equal(trip.count, cars.length - 3);
  assert.ok(trip.picks.length >= 3);
  assert.ok(!trip.picks.some((car) => [beach, district, brickell].includes(car.id)));

  const fallback = editorialPicks({ ...search, paused: featured });
  assert.equal(fallback.count, cars.length - featured.length);
  assert.deepEqual(fallback.picks, []);
});
