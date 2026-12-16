import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register("./preview-loader.mjs", import.meta.url);

const { GET } = await import("../app/api/miami/pickup/route.ts");
const { validPickup } = await import("@/lib/miami/pickup");
const { getVehicleDetail, getVehiclePickup } = await import("@/lib/miami/server/fleet");
const { photoBase, toFleet } = await import("@/lib/miami/server/catalog");

const car = {
  vehicle_slug: "mclaren-artura-2",
  make: "McLaren",
  model: "Artura",
  hero_image_url: photoBase + "cover.jpg",
  daily_rate: 900,
};
const [miami] = toFleet([car]);
const tampa = "exotics-by-the-bay";
const detail = {
  ...car,
  team_slug: "miami",
  pickup_city: "Aventura",
  pickup_state: "FL",
  city: "Miami Beach",
  address: "private",
  photos: [{ url: car.hero_image_url }, { url: photoBase + "side.jpg" }, { url: "https://example.com/car" }],
};
const found = { pickup: { city: "Aventura", state: "FL" }, missing: false };
const missing = { pickup: null, missing: true };
const unknown = { pickup: null, missing: false };

function setup(t) {
  const env = {
    NEXT_PUBLIC_SITE_MODE: "preview",
    MIAMI_MODE: "preview",
    MIAMI_PREVIEW_ASSISTED: "1",
    MIAMI_PAUSED_CARS: "",
    MIAMI_PUBLISHABLE_KEY: "synthetic",
  };
  const original = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
  Object.assign(process.env, env);
  const data = { fleet: [car], rows: [detail], calls: [] };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const name = url.split("/").at(-1);
    data.calls.push([name, JSON.parse(options.body), options.cache]);
    if (name === "public_team_fleet") return Response.json(data.fleet);
    if (name !== "public_vehicle_by_slug" || data.offline) throw Error("Unexpected or unavailable read");
    return Response.json(data.rows);
  });
  return data;
}

const query = (city) => "city=" + city + "&car=" + car.vehicle_slug;
async function check(params, status, expected) {
  const response = await GET(new Request("http://localhost/api/miami/pickup?" + params));
  assert.equal(response.status, status);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), expected);
}

test("Miami detail resolves gallery and car pickup in one read, never the operator default", async (t) => {
  const data = setup(t);
  assert.deepEqual(await getVehicleDetail(miami), {
    photos: [miami.image, photoBase + "side.jpg"],
    ...found,
  });
  assert.deepEqual(data.calls, [
    ["public_vehicle_by_slug", { _team_slug: "miami", _vehicle_slug: car.vehicle_slug }, "no-store"],
  ]);
  data.rows = [{ ...detail, photos: null }];
  assert.deepEqual(await getVehicleDetail(miami), { photos: [miami.image], ...found });
  data.rows = [{ ...detail, pickup_city: null }];
  assert.deepEqual(await getVehicleDetail(miami), {
    photos: [miami.image, photoBase + "side.jpg"],
    ...unknown,
  });
});

test("Florida checks the exact listing in its own catalog and returns only city and state", async (t) => {
  const data = setup(t);
  await check(query("miami"), 200, found);
  process.env.MIAMI_PAUSED_CARS = car.vehicle_slug;
  data.rows = [{ ...detail, team_slug: tampa, pickup_city: "Tampa", pickup_state: "fl" }];
  await check(query("tampa"), 200, { pickup: { city: "Tampa", state: "FL" }, missing: false });
  assert.deepEqual(
    data.calls.map(([name, body]) => [name, body]),
    [
      ["public_team_fleet", { _team_slug: "miami" }],
      ["public_vehicle_by_slug", { _team_slug: "miami", _vehicle_slug: car.vehicle_slug }],
      ["public_team_fleet", { _team_slug: tampa }],
      ["public_vehicle_by_slug", { _team_slug: tampa, _vehicle_slug: car.vehicle_slug }],
    ],
  );
  const captured = await getVehiclePickup("tampa", car.vehicle_slug);
  assert.deepEqual(captured, { pickup: { city: "Tampa", state: "FL" }, missing: false });
});

test("removed or mismatched details fail closed without disclosing photos or pickup", async (t) => {
  const data = setup(t);
  for (const rows of [
    [],
    [detail, detail],
    [{ ...detail, team_slug: tampa }],
    [{ ...detail, vehicle_slug: "mclaren-artura" }],
  ]) {
    data.rows = rows;
    await check(query("miami"), 404, missing);
    assert.deepEqual(await getVehicleDetail(miami), { photos: [miami.image], ...missing });
  }
  data.rows = [detail];
  await check(query("tampa"), 404, missing);
  data.calls.length = 0;
  await check("city=miami&car=unknown", 404, missing);
  assert.equal(data.calls.length, 1);
  assert.equal(data.calls[0][0], "public_team_fleet");
});

test("off, sample, paused and malformed requests never read a vehicle", async (t) => {
  const data = setup(t);
  for (const params of [
    "",
    "car=artura",
    query("ark"),
    "city=miami&car=../miami",
    query("miami") + "&car=x",
    query("miami") + "&city=tampa",
    query("miami") + "&_team_slug=ark",
  ]) {
    await check(params, 400, missing);
  }
  process.env.MIAMI_PAUSED_CARS = car.vehicle_slug;
  await check(query("miami"), 404, missing);
  assert.deepEqual(await getVehiclePickup("miami", car.vehicle_slug), missing);
  assert.deepEqual(await getVehiclePickup("ark", car.vehicle_slug), missing);
  assert.deepEqual(await getVehiclePickup("miami", "../ark"), missing);
  process.env.MIAMI_MODE = "off";
  await check(query("tampa"), 404, missing);
  process.env.MIAMI_MODE = "preview";
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  await check(query("tampa"), 404, missing);
  assert.equal(data.calls.length, 0);
});

test("bad pickup data and outages leave location unknown without declaring removal", async (t) => {
  const data = setup(t);
  assert.equal(validPickup(found.pickup), true);
  for (const value of [
    null,
    "Miami",
    { city: "Seattle", state: "WA" },
    { city: "1 Main St", state: "FL" },
    { city: "Miami\nTampa", state: "FL" },
    { city: "Aventura", state: "" },
  ]) {
    assert.equal(validPickup(value), false);
  }
  data.rows = [{ ...detail, pickup_city: "1 Main St" }];
  await check(query("miami"), 200, unknown);
  data.offline = true;
  await check(query("miami"), 503, unknown);
  assert.deepEqual(await getVehicleDetail(miami), { photos: [miami.image], ...unknown });
  data.fleet = [];
  await check(query("tampa"), 503, unknown);
});
