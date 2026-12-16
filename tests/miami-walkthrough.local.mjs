import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
import { test } from "node:test";

const host = "127.0.0.1:4318";
const local = {
  NEXT_PUBLIC_SITE_MODE: "preview",
  NEXT_PUBLIC_FORM_MODE: "preview",
  NEXT_PUBLIC_SITE_URL: "http://" + host,
  MIAMI_MODE: "preview",
  MIAMI_LOCAL_WALKTHROUGH: "1",
  MIAMI_PREVIEW_ASSISTED: "1",
  PREVIEW_TEST_PROVIDER_MOCK: "1",
};
Object.assign(process.env, local);
delete process.env.NETLIFY;
delete process.env.MIAMI_PAUSED_CARS;
delete process.env.MIAMI_PAUSED_MARKETS;
delete process.env.MIAMI_PUBLISHABLE_KEY;
register("./preview-loader.mjs", import.meta.url);
const { localDeskEnabled } = await import("@/lib/miami/config");
const { handleMiami } = await import("@/lib/miami/server/intake");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { addDays, miamiToday } = await import("@/lib/miami/dates");
const start = addDays(miamiToday(), 2);
const sample = {
  requestId: randomUUID(),
  start,
  end: addDays(start, 2),
  name: "Avery Morgan",
  email: "avery@example.test",
  channel: "email",
  carId: "ferrari-purosangue-2",
  flexible: false,
  consent: true,
  pickup: "Hotel delivery request",
  notes: "At the private entrance",
  vehicle: { name: "Substitute", image: "https://other.example.test" },
};

async function submit(requestHost, data = sample, status = 201) {
  const request = new Request(local.NEXT_PUBLIC_SITE_URL + "/api/miami/inquiries", {
    method: "POST",
    headers: { "content-type": "application/json", host: requestHost },
    body: JSON.stringify(data),
  });
  let external = 0;
  const forbidden = () => {
    external++;
    throw new Error("Unexpected provider call");
  };
  const response = await handleMiami(request, "inquiry", forbidden, forbidden, async () => cars);
  assert.equal(external, 0);
  assert.equal(response.status, status);
  return response.json();
}

test("the demo requires the exact loopback host and every preview flag", () => {
  assert.equal(localDeskEnabled(host), true);
  for (const other of [null, "127.0.0.1:4317", "driveexotiq.com", "localhost.example.com"]) {
    assert.equal(localDeskEnabled(other), false);
  }
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SITE_MODE: "production",
    NEXT_PUBLIC_FORM_MODE: "live",
    MIAMI_MODE: "assisted",
    MIAMI_LOCAL_WALKTHROUGH: "0",
    MIAMI_PREVIEW_ASSISTED: "0",
    NEXT_PUBLIC_SITE_URL: "https://driveexotiq.com",
    NETLIFY: "true",
  })) {
    process.env[key] = value;
    try {
      assert.equal(localDeskEnabled(host), false, key);
    } finally {
      if (key in local) process.env[key] = local[key];
      else delete process.env[key];
    }
  }
});

test("a single local inquiry captures the matching emails and exact staff record without sending", async () => {
  const {
    preview,
    walkthrough: { guest, staff, item },
  } = await submit(host);
  assert.equal(preview, true);
  assert.equal(item.id, sample.requestId);
  assert.equal(item.listing_slug, sample.carId);
  assert.equal(item.payload.vehicle.details, "Cherry Purple");
  assert.equal(item.payload.notes, sample.notes);
  assert.equal(item.assigned_owner, "Drive Exotiq");
  assert.equal(item.first_response_at, null);
  for (const { html } of [guest, staff]) {
    assert.ok(html.includes(sample.requestId));
    assert.match(html, /Ferrari Purosangue · #2/);
    assert.doesNotMatch(html, /Avery Morgan|avery@|private entrance|Hotel delivery|Substitute|https?:\/\//);
  }
  assert.doesNotMatch(guest.html, /href=/);
  assert.match(staff.html, /href="#desk"/);
});

test("a local city inquiry shows the actual requested city on both notices and in the staff record", async () => {
  const {
    walkthrough: { guest, staff, item },
  } = await submit(host, {
    ...sample,
    source: "city-request",
    requestedCity: "Orlando, FL",
    carId: undefined,
    preference: "Ferrari Purosangue",
  });
  assert.equal(item.listing_slug, null);
  assert.equal(item.source, "city-request");
  assert.equal(item.payload.requestedCity, "Orlando, FL");
  assert.equal(item.payload.vehicle, undefined);
  assert.equal(item.payload.preference, "Ferrari Purosangue");
  for (const { html } of [guest, staff]) {
    assert.match(html, /Orlando, FL/);
    assert.doesNotMatch(html, /Miami|MIAMI|Ferrari|private entrance|Hotel delivery|avery@/);
  }
});

test("the local walkthrough separates requested delivery from the public listing pickup", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json([{ team_slug: "miami", vehicle_slug: sample.carId, pickup_city: "Aventura", pickup_state: "FL" }]),
  );
  process.env.MIAMI_PUBLISHABLE_KEY = "mock-read-only";
  t.after(() => delete process.env.MIAMI_PUBLISHABLE_KEY);
  const { walkthrough: { item } } = await submit(host);
  assert.deepEqual(item.payload.listedPickup, { city: "Aventura", state: "FL" });
  assert.equal(item.payload.pickup, "Hotel delivery request");
});

test("ordinary previews, invalid selections and missing consent cannot open a staff record", async () => {
  assert.deepEqual(await submit("driveexotiq.com"), {
    success: true,
    preview: true,
    requestId: sample.requestId,
  });
  for (const invalid of [{ consent: false }, { carId: "removed-car" }]) {
    assert.equal((await submit(host, { ...sample, ...invalid }, 400)).walkthrough, undefined);
  }
});
