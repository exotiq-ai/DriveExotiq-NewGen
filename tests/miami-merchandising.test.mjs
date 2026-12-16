import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
register("./preview-loader.mjs", import.meta.url);

const { all, matchingCars } = await import("@/lib/miami/browse");
const { editorialPicks, featured } = await import("@/lib/miami/merchandising");
const { toFleet, photoBase } = await import("@/lib/miami/server/catalog");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { stories } = await import("@/lib/miami/stories");
const search = { mode: "preview", scenario: "", paused: [], busy: [], start: "", end: "", cars };
const overlap = ["lamborghini-urus", "mclaren-gt", "mercedes-benz-amg-g63", "mercedes-benz-g550"];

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
  for (const story of stories) assert.ok(featured.includes(story.car));
});

test("paused, busy and minimum-stay mismatches never fill editorial slots", () => {
  const [beach, district, brickell] = stories.map((story) => story.car);
  const trip = editorialPicks({
    ...search,
    start: "2027-02-11",
    end: "2027-02-12",
    paused: [district],
    busy: [beach],
    cars: cars.map((car) => (car.id === brickell ? { ...car, minDays: 2 } : car)),
  });
  assert.equal(trip.count, cars.length - 3);
  assert.ok(trip.picks.length >= 3);
  assert.ok(!trip.picks.some((car) => [beach, district, brickell].includes(car.id)));

  const fallback = editorialPicks({ ...search, paused: featured });
  assert.equal(fallback.count, cars.length - featured.length);
  assert.deepEqual(fallback.picks, []);
});
