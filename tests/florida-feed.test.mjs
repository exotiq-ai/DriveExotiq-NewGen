import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { photoBase, toFleet, toTampaFleet } = await import("@/lib/miami/server/catalog");
const { getMiamiFleet, getTampaFleet } = await import("@/lib/miami/server/fleet");

const tampa = "exotics-by-the-bay";
const row = {
  vehicle_slug: "2021-lamborghini-urus-2",
  make: "Lamborghini",
  model: "Urus",
  year: 2021,
  color: "White",
  daily_rate: "1000",
  min_rental_days: 2,
  hero_image_url: photoBase + "urus.jpg",
};

test("fleet cards use the listing city and state only, regardless of the team's default or matching slugs", () => {
  const base = { ...row, city: "Miami Beach", state: "FL", address: "Private pickup instructions" };
  const [south] = toFleet([{ ...base, pickup_city: " Aventura ", pickup_state: "fl" }]);
  const [bay] = toTampaFleet([{ ...base, pickup_city: "Tampa", pickup_state: "FL" }]);
  assert.deepEqual(south.pickup, { city: "Aventura", state: "FL" });
  assert.deepEqual(bay.pickup, { city: "Tampa", state: "FL" });
  assert.doesNotMatch(JSON.stringify([south, bay]), /Miami Beach|Private pickup/);
  for (const fields of [
    {}, { pickup_city: "Tampa" }, { pickup_city: "Seattle", pickup_state: "WA" },
    { pickup_city: "1 Main St", pickup_state: "FL" }, { pickup_city: null, pickup_state: "FL" },
  ]) {
    const [fallback] = toFleet([{ ...base, ...fields }]);
    assert.equal(fallback.pickup, undefined);
    assert.equal(fallback.id, row.vehicle_slug);
  }
});

function preview(t, respond) {
  const settings = {
    NEXT_PUBLIC_SITE_MODE: "preview",
    MIAMI_MODE: "preview",
    MIAMI_PUBLISHABLE_KEY: "synthetic",
  };
  const before = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(settings)) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  });
  Object.assign(process.env, settings);
  return t.mock.method(globalThis, "fetch", respond);
}

test("independent fleet reads preserve matching slugs across cities and apply featured order only to Miami", async (t) => {
  const second = { ...row, vehicle_slug: "mclaren-765lt", make: "McLaren", model: "765LT" };
  const fetch = preview(t, () => Response.json([row, second]));
  const [bay, miami] = await Promise.all([getTampaFleet(), getMiamiFleet()]);
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: [url, options] }) => [
      url.split("/").at(-1),
      JSON.parse(options.body),
    ]),
    [
      ["public_team_fleet", { _team_slug: tampa }],
      ["public_team_fleet", { _team_slug: "miami" }],
    ],
  );
  assert.deepEqual(
    bay.map((car) => car.id),
    [row.vehicle_slug, second.vehicle_slug],
  );
  assert.deepEqual(
    miami.map((car) => car.id),
    [second.vehicle_slug, row.vehicle_slug],
  );
  assert.ok(bay.every((car) => car.supplier.key === tampa));
  assert.ok(miami.every((car) => car.supplier.key === "miami"));
  assert.equal(bay[0].slug, row.vehicle_slug);
  assert.equal(bay[0].daily, 1000);
  assert.equal(bay[0].minDays, 2);
  assert.equal(bay[0].type, "SUVs");
});

test("Tampa rejects conflicting operators, malformed listings and duplicate keys", async (t) => {
  const rows = [
    { team_slug: "miami" },
    { operator_slug: "ark" },
    { supplier_key: "miami" },
    { vehicle_slug: "../miami" },
    { vehicle_slug: "car?start=other" },
    { hero_image_url: "https://example.test/car.jpg" },
    { hero_image_url: null },
    { make: "" },
  ].map((change) => ({ ...row, ...change }));
  preview(t, () => Response.json(rows));
  assert.deepEqual(await getTampaFleet(), []);
  rows.push({ ...row, team_slug: tampa });
  assert.equal((await getTampaFleet()).length, 1);
  rows.push(row);
  assert.deepEqual(await getTampaFleet(), []);
});

test("a Tampa outage, disabled market or missing credential never copies Miami cars or fixtures", async (t) => {
  const fetch = preview(t, (_url, { body }) =>
    JSON.parse(body)._team_slug === tampa ? new Response(null, { status: 503 }) : Response.json([row]),
  );
  assert.deepEqual(await getTampaFleet(), []);
  assert.equal((await getMiamiFleet()).length, 1);
  process.env.MIAMI_MODE = "off";
  assert.deepEqual(await getTampaFleet(), []);
  process.env.MIAMI_MODE = "preview";
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  assert.deepEqual(await getTampaFleet(), []);
  assert.equal(fetch.mock.callCount(), 2);
});
