import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
import { beforeEach, test } from "node:test";

const providers = {
  NEXT_PUBLIC_SUPABASE_URL: "https://mock.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "test-db-only",
  RESEND_API_KEY: "test-mail-only",
  MIAMI_ALERT_EMAIL: "staff@example.com",
  MIAMI_DESK_PASSWORD: "example-only-inbox-password",
};
const assisted = {
  ...providers,
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_FORM_MODE: "live",
  MIAMI_MODE: "assisted",
};
Object.assign(process.env, assisted);
beforeEach(() => {
  Object.assign(process.env, assisted);
  delete process.env.MIAMI_PAUSED_CARS;
  delete process.env.MIAMI_PAUSED_MARKETS;
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  process.env.ADMIN_EMAIL = "other-team@example.com";
  delete process.env.MIAMI_REPLY_TO_EMAIL;
});
delete process.env.MIAMI_PAUSED_CARS;
process.env.PREVIEW_TEST_PROVIDER_MOCK = "1";
register("./preview-loader.mjs", import.meta.url);
const { handleMiami: handle } = await import("../lib/miami/server/intake.ts");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { shortlistLimit } = await import("@/lib/miami/catalog");
const handleMiami = (req, kind, database, notify) => handle(req, kind, database, notify, async () => cars);
const { getMiamiMode } = await import("../lib/miami/config.ts");
const { miamiToday, addDays } = await import("../lib/miami/dates.ts");
const start = addDays(miamiToday(), 2),
  end = addDays(start, 2);
const trip = {
  requestId: randomUUID(),
  name: "Guest",
  email: "GUEST@example.com",
  start,
  end,
  channel: "email",
  consent: true,
  flexible: false,
  pickup: "Brickell",
  carId: "ferrari-purosangue-2",
  source: "vehicle",
};
const garage = {
  requestId: randomUUID(),
  email: trip.email,
  carIds: ["mclaren-gt", trip.carId],
  start,
  end,
};
const request = (data) =>
  new Request("https://example.com", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  });

test("assisted mode requires all release flags, database and mail settings", async () => {
  assert.equal(getMiamiMode(), "assisted");
  for (const [name, value] of Object.entries(assisted)) {
    delete process.env[name];
    assert.equal(getMiamiMode(), "off", name);
    process.env[name] = "  ";
    assert.equal(getMiamiMode(), "off", name);
    process.env[name] = value;
  }
  delete process.env.MIAMI_ALERT_EMAIL;
  for (const [kind, data] of [
    ["inquiry", trip],
    ["garage", garage],
  ]) {
    assert.equal((await handleMiami(request(data), kind)).status, 404);
  }
});

test("connected intake requires a configured feed and writes the exact Miami listing", async (t) => {
  process.env.MIAMI_MODE = "connected";
  assert.equal(getMiamiMode(), "off");
  process.env.MIAMI_PUBLISHABLE_KEY = "mock-read-only";
  assert.equal(getMiamiMode(), "connected");
  const saved = [];
  const database = () => ({
    from: () => ({
      insert: (row) => {
        saved.push(row);
        return {};
      },
      select: () => ({ eq: () => ({ maybeSingle: () => ({ data: null }) }) }),
    }),
  });
  const post = (data) => handleMiami(request(data), "inquiry", database, async () => false);
  const exact = { ...trip, carId: "ferrari-488-spider-2", preference: "Ferrari 488 Spider" };
  const detail = t.mock.method(globalThis, "fetch", async () =>
    Response.json([{ team_slug: "miami", vehicle_slug: exact.carId, pickup_city: "Miami", pickup_state: "FL" }]),
  );
  assert.equal((await post(exact)).status, 201);
  assert.equal(saved[0].supplier_key, "miami");
  assert.equal(saved[0].assigned_owner, "Drive Exotiq");
  assert.equal(saved[0].listing_slug, exact.carId);
  assert.deepEqual(saved[0].payload.listedPickup, { city: "Miami", state: "FL" });
  assert.equal((await post({ ...exact, requestId: randomUUID(), carId: undefined })).status, 201);
  assert.equal(saved[1].listing_slug, undefined);
  assert.equal(saved[1].payload.preference, exact.preference);
  process.env.MIAMI_PAUSED_CARS = exact.carId;
  assert.equal((await post({ ...exact, requestId: randomUUID() })).status, 409);
  assert.equal(saved.length, 2);
  assert.equal(detail.mock.callCount(), 1);
});

test("disabled, invalid and preview traffic stays isolated even with live forms", async () => {
  let calls = 0;
  const post = (data, kind = "inquiry") =>
    handleMiami(request(data), kind, () => {
      calls++;
      throw Error();
    });
  process.env.MIAMI_MODE = "off";
  assert.equal((await post(trip)).status, 404);
  process.env.NEXT_PUBLIC_SITE_MODE = "preview";
  process.env.MIAMI_MODE = "preview";
  for (const key of Object.keys(providers)) delete process.env[key];
  assert.equal(getMiamiMode(), "preview");
  for (const patch of [
    { end: start },
    { consent: false },
    { channel: "sms" },
    { carId: "wrong" },
    { requestId: "x" },
  ]) {
    assert.equal((await post({ ...trip, ...patch })).status, 400);
  }
  assert.equal((await (await post(trip)).json()).preview, true);
  const demo = await (await post(garage, "garage")).json();
  const token = demo.previewLink.split("#garage=")[1];
  assert.deepEqual(await (await post({ token }, "garage")).json(), { carIds: garage.carIds, start, end });
  Object.assign(process.env, assisted);
  assert.equal((await post({ token }, "garage")).status, 404);
  assert.equal(calls, 0);
});

test("Garage preview accepts the full page of long vehicle IDs, but rejects unknown and oversized lists", async () => {
  process.env.MIAMI_MODE = "preview";
  process.env.NEXT_PUBLIC_SITE_MODE = "preview";
  const fleet = Array.from({ length: shortlistLimit + 1 }, (_, i) => ({
    ...cars[0],
    id: "car-" + String(i).padStart(76, "0"),
  }));
  const ids = fleet.map((car) => car.id);
  const carIds = ids.slice(0, shortlistLimit);
  const post = (data) => handle(request(data), "garage", undefined, undefined, async () => fleet);
  assert.equal((await post({ ...garage, carIds: ids })).status, 400);
  assert.equal((await post(garage)).status, 400);
  const preview = await (await post({ ...garage, carIds })).json();
  const token = preview.previewLink.split("#garage=")[1];
  assert.deepEqual(await (await post({ token })).json(), { carIds, start, end });
  process.env.MIAMI_PAUSED_CARS = carIds[0];
  assert.equal((await post({ ...garage, carIds })).status, 409);
});

test("custom sourcing stays open when an unavailable fleet prevents exact listing validation", async () => {
  process.env.MIAMI_MODE = "preview";
  process.env.NEXT_PUBLIC_SITE_MODE = "preview";
  const offline = async () => {
    throw Error("offline");
  };
  const post = (data) => handle(request(data), "inquiry", undefined, undefined, offline);
  assert.equal((await post(trip)).status, 503);
  assert.equal((await post({ ...trip, carId: undefined, preference: "A convertible" })).status, 201);
});

function requestStore({ pending = false, rateLimited = false } = {}) {
  const rows = new Map();
  const calls = { writes: 0, statusReads: 0, receiptReads: 0 };
  const database = () => ({
    from(table) {
      let row, target;
      return {
        insert(data) {
          calls.writes++;
          if (rateLimited) return { error: { code: "P0429" } };
          if (rows.has(data.id)) return { error: { code: "23505" } };
          rows.set(data.id, data);
          return {};
        },
        select(columns) {
          if (columns === "kind,payload") calls.receiptReads++;
          return this;
        },
        eq(key, value) {
          if (key === "target") target = value;
          row = [...rows.values()].find((r) => r[key] === value);
          return this;
        },
        gt() {
          return this;
        },
        maybeSingle() {
          return { data: row };
        },
        neq() {
          assert.equal(table, "de_miami_mail");
          assert.equal(target, "guest");
          calls.statusReads++;
          return { data: pending ? [{ target }] : [] };
        },
      };
    },
  });
  return { database, rows, calls };
}

test("exact inquiries refresh the listing, preserve separate pickup preferences and replay once", async (t) => {
  const { database, rows } = requestStore();
  const { carId, requestId } = trip;
  const listedPickup = { city: "Aventura", state: "FL" };
  const selected = {
    ...trip,
    pickup: "Miami Beach",
    listedPickup: { city: "Orlando", state: "FL" },
  };
  let sends = 0;
  const post = (data) =>
    handleMiami(request(data), "inquiry", database, async () => {
      sends++;
      return false;
    });
  let fresh = [{ team_slug: "miami", vehicle_slug: carId, pickup_city: "Aventura", pickup_state: "FL" }];
  const detail = t.mock.method(globalThis, "fetch", async () => Response.json(fresh));
  process.env.MIAMI_PUBLISHABLE_KEY = "mock-read-only";
  const first = await post(selected);
  assert.equal(first.status, 201);
  const receipt = await first.json();
  assert.equal(detail.mock.callCount(), 1);
  const [url, init] = detail.mock.calls[0].arguments;
  assert.match(url, /\/public_vehicle_by_slug$/);
  assert.equal(init.cache, "no-store");
  assert.deepEqual(JSON.parse(init.body), { _team_slug: "miami", _vehicle_slug: carId });
  assert.equal(rows.get(requestId).payload.pickup, "Miami Beach");
  assert.deepEqual(rows.get(requestId).payload.listedPickup, listedPickup);
  assert.equal(receipt.listedPickup, undefined);

  // A move or removal after submission cannot rewrite the first snapshot or
  // prevent a guest from recovering their original receipt.
  fresh[0].pickup_city = "Miami";
  assert.deepEqual(await (await post(selected)).json(), receipt);
  fresh = [];
  assert.deepEqual(await (await post(selected)).json(), receipt);
  assert.deepEqual(rows.get(requestId).payload.listedPickup, listedPickup);
  assert.equal((await post({ ...selected, requestId: randomUUID() })).status, 400);
  assert.equal((await post({ ...selected, pickup: "Miami" })).status, 400);
  fresh = [{ team_slug: "exotics-by-the-bay", vehicle_slug: carId, pickup_city: "Tampa", pickup_state: "FL" }];
  assert.equal((await post({ ...selected, requestId: randomUUID() })).status, 400);
  assert.equal(rows.size, 1);
  assert.equal(sends, 1);
});

test("unverified exact pickups remain for staff to confirm and other requests skip detail reads", async (t) => {
  const { database, rows } = requestStore();
  const detail = t.mock.method(globalThis, "fetch", async () => {
    throw Error("detail timeout");
  });
  process.env.MIAMI_PUBLISHABLE_KEY = "mock-read-only";
  const post = (data, kind = "inquiry") => {
    const forged = { ...data, listedPickup: { city: "Miami", state: "FL" } };
    return handleMiami(request(forged), kind, database, async () => false);
  };
  assert.equal((await post(trip)).status, 201);
  assert.equal((await post(garage, "garage")).status, 201);
  const custom = { ...trip, requestId: randomUUID(), carId: undefined, preference: "SUV" };
  assert.equal((await post(custom)).status, 201);
  const city = {
    ...custom,
    requestId: randomUUID(),
    source: "city-request",
    pickup: "Local pickup",
    requestedCity: "Orlando, FL",
  };
  assert.equal((await post(city)).status, 201);
  assert.equal(detail.mock.callCount(), 1);
  assert.equal(rows.size, 4);
  for (const row of rows.values()) assert.equal(row.payload.listedPickup, undefined);
});

test("a Miami hold blocks new exact work but preserves receipt recovery and general inquiries", async () => {
  const { database, rows } = requestStore();
  let sends = 0;
  const post = (form, kind = "inquiry") =>
    handleMiami(request(form), kind, database, async () => {
      sends++;
      return false;
    });
  process.env.MIAMI_PAUSED_MARKETS = "tampa";
  const first = await (await post(trip)).json();
  const saved = await (await post(garage, "garage")).json();
  process.env.MIAMI_PAUSED_MARKETS = "miami";
  assert.equal((await post({ ...trip, requestId: randomUUID() })).status, 409);
  assert.equal((await post({ ...garage, requestId: randomUUID() }, "garage")).status, 409);
  assert.deepEqual(await (await post(trip)).json(), first);
  assert.deepEqual(await (await post(garage, "garage")).json(), saved);
  const general = { ...trip, requestId: randomUUID(), carId: undefined, preference: "SUV" };
  assert.equal((await post(general)).status, 201);
  assert.equal(rows.get(general.requestId).listing_slug, undefined);
  assert.equal(rows.size, 3);
  assert.equal(sends, 3);
});

test("city inquiries are independent leads even when the requested model is in Miami", async () => {
  const { database, rows } = requestStore();
  let fleetReads = 0,
    notices = 0;
  const post = (data) =>
    handle(
      request(data),
      "inquiry",
      database,
      async () => {
        notices++;
        return false;
      },
      async () => {
        fleetReads++;
        return cars;
      },
    );
  const lead = {
    ...trip,
    source: "city-request",
    requestedCity: "  Orlando, FL  ",
    pickup: "Local pickup",
    carId: undefined,
    preference: "Ferrari Purosangue",
    listing_slug: trip.carId,
    supplier_key: "miami",
    marketingConsent: true,
  };
  for (const changes of [
    { requestedCity: undefined },
    { requestedCity: " " },
    { requestedCity: "M" },
    { requestedCity: "A".repeat(81) },
    { requestedCity: "12345" },
    { requestedCity: "Orlando\nMiami" },
    { requestedCity: "guest@example.com" },
    { requestedCity: "Visit phishing.example" },
    { requestedCity: "x.co" },
    { requestedCity: "Miami <img>" },
    { carId: trip.carId },
    { source: "vehicle" },
    { source: undefined },
    { pickup: "Miami Beach" },
    { preference: " " },
    { end: start },
    { consent: false },
  ])
    assert.equal((await post({ ...lead, ...changes })).status, 400, JSON.stringify(changes));
  assert.equal(rows.size, 0);
  assert.equal((await post(lead)).status, 201);
  const saved = rows.get(lead.requestId);
  assert.equal(saved.assigned_owner, "Drive Exotiq");
  assert.equal(saved.payload.source, "city-request");
  assert.equal(saved.payload.requestedCity, "Orlando, FL");
  assert.equal(saved.payload.preference, lead.preference);
  assert.equal(saved.payload.marketingConsent, undefined);
  assert.equal(saved.payload.vehicle, undefined);
  assert.equal(saved.listing_slug, undefined);
  assert.equal(saved.supplier_key, undefined);
  assert.equal((await post({ ...lead, requestedCity: "Orlando, FL" })).status, 201);
  assert.equal((await post({ ...lead, requestedCity: "Naples, FL" })).status, 409);
  assert.equal(notices, 1);
  assert.equal(rows.size, 1);
  assert.equal(fleetReads, 0);
});

test("requested cities accept international names and common punctuation", async () => {
  const { validRequestedCity } = await import("@/lib/miami/city-request");
  for (const city of [
    "São Paulo, BR",
    "St. John’s, NL",
    "Aix-en-Provence",
    "L'Hôpital",
    "Washington, D.C.",
    "東京",
    "مكة",
  ])
    assert.ok(validRequestedCity(city), city);
});

test("assisted saves once per request, retries safely and keeps only consented tags", async () => {
  const { database, rows } = requestStore();
  let notices = 0;
  const post = (data, kind = "inquiry") =>
    handleMiami(request(data), kind, database, async () => {
      notices++;
      throw Error("provider unavailable");
    });
  const analytics = {
    consent: true,
    clientId: "private",
    campaign: { utm_source: "google", raw: "private" },
  };
  const first = await (
    await post({
      ...trip,
      analytics,
      supplier_key: "external",
      assigned_owner: "Guest supplied owner",
      listing_slug: "wrong",
      vehicle: { name: "forged" },
    })
  ).json();
  assert.equal(first.pending, true);
  assert.equal((await post(trip)).status, 201);
  assert.equal((await post({ ...trip, start: end, end: addDays(end, 1) })).status, 409);
  assert.equal(notices, 1);
  assert.equal(rows.get(trip.requestId).assigned_owner, "Drive Exotiq");
  assert.equal(rows.get(trip.requestId).supplier_key, "miami");
  assert.equal(rows.get(trip.requestId).listing_slug, trip.carId);
  const { vehicle } = rows.get(trip.requestId).payload;
  assert.equal(vehicle.name, "Ferrari Purosangue");
  assert.equal(vehicle.details, "Cherry Purple");
  assert.deepEqual(Object.keys(vehicle).sort(), ["details", "image", "name"]);
  assert.deepEqual(rows.get(trip.requestId).payload.analytics, { utm_source: "google" });
  const another = randomUUID();
  await post({ ...trip, requestId: another, analytics: { ...analytics, consent: false } });
  assert.deepEqual(rows.get(another).payload.analytics, {});
  const receipt = await (await post(garage, "garage")).json();
  assert.equal(receipt.previewLink, undefined);
  const saved = rows.get(garage.requestId);
  assert.equal(saved.assigned_owner, null);
  assert.equal(saved.payload.marketingConsent, false);
  assert.equal(saved.garage_key.length, 43);
  assert.deepEqual(await (await post({ token: saved.garage_key }, "garage")).json(), {
    carIds: garage.carIds,
    start,
    end,
  });
  assert.equal(rows.size, 3);
});

test("a lost receipt survives a changed fleet without resending mail or disclosing a stored request", async () => {
  for (const [kind, form] of [
    ["inquiry", trip],
    ["garage", garage],
  ]) {
    const { database, calls } = requestStore({ pending: true });
    let sends = 0;
    const post = (input, fleet, route = kind) =>
      handle(
        request(input),
        route,
        database,
        async () => {
          sends++;
          return true;
        },
        fleet,
      );
    delete process.env.MIAMI_PAUSED_CARS;
    const original = await post(form, async () => cars);
    assert.equal(original.status, 201);
    const expected = { success: true, preview: false, requestId: form.requestId, pending: true };
    assert.deepEqual(await original.json(), expected);
    for (const [paused, fleet, rejection] of [
      [trip.carId, async () => cars, 409],
      ["", async () => cars.filter((car) => car.id !== trip.carId), 400],
      ["", async () => [], 503],
      [
        "",
        async () => {
          throw Error("offline");
        },
        503,
      ],
    ]) {
      process.env.MIAMI_PAUSED_CARS = paused;
      const receipt = await post(
        {
          ...form,
          email: form.email.toLowerCase(),
          analytics: { consent: true, campaign: { utm_source: "google" } },
        },
        fleet,
      );
      assert.equal(receipt.status, 201);
      assert.deepEqual(await receipt.json(), expected);
      const unknown = await post({ ...form, requestId: randomUUID() }, fleet);
      const mismatch = await post({ ...form, email: "another@example.com" }, fleet);
      const swapped = await post(
        { ...(kind === "garage" ? trip : garage), requestId: form.requestId },
        fleet,
        kind === "garage" ? "inquiry" : "garage",
      );
      assert.equal(unknown.status, rejection);
      const error = await unknown.json();
      for (const refused of [mismatch, swapped]) {
        assert.equal(refused.status, rejection);
        assert.deepEqual(await refused.json(), error);
      }
    }
    assert.equal(calls.statusReads, 4);
    assert.equal(calls.writes, 1);
    assert.equal(sends, 1);
  }
});

test("a rate-limited insert never replays a receipt or notifies a guest", async () => {
  const { database, calls } = requestStore({ rateLimited: true });
  let notices = 0;
  const reply = await handleMiami(request(trip), "inquiry", database, async () => notices++);
  assert.equal(reply.status, 429);
  assert.deepEqual(calls, { writes: 1, statusReads: 0, receiptReads: 0 });
  assert.equal(notices, 0);
});

test("mail retry isolates failed notices and uses the original provider key", async () => {
  const { deliver } = await import("../lib/miami/server/notifications.mjs");
  const states = { staff: "queued", guest: "queued" };
  const db = {
    from() {
      let update, target;
      return {
        select(column) {
          if (column !== "target" || !update) return this;
          const claims = Object.keys(states).filter((key) => ["queued", "failed"].includes(states[key]));
          claims.forEach((key) => {
            states[key] = update.state;
          });
          return { data: claims.map((target) => ({ target })) };
        },
        or() {
          return this;
        },
        update(data) {
          update = data;
          return this;
        },
        eq(key, value) {
          if (key === "target") target = value;
          if (key === "claimed_at") states[target] = update.state;
          return this;
        },
        single() {
          return { data: { id: trip.requestId, kind: "inquiry", payload: trip } };
        },
        neq() {
          return { data: Object.values(states).filter((state) => state !== "sent") };
        },
      };
    },
  };
  const sent = [];
  const mail = {
    emails: {
      async send(message, { idempotencyKey }) {
        sent.push({ to: message.to, key: idempotencyKey });
        assert.ok(!message.html.includes(trip.email));
        if (message.to === "staff@example.com" && sent.length === 1) throw Error("offline");
        return { data: { id: "provider-id" } };
      },
    },
  };
  assert.equal(await deliver(db, trip.requestId, mail), true);
  assert.deepEqual(states, { staff: "failed", guest: "sent" });
  assert.equal(await deliver(db, trip.requestId, mail), false);
  assert.equal(sent.length, 3);
  assert.deepEqual(sent[0], sent[2]);
});
