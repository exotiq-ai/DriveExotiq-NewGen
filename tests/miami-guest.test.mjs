import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./preview-loader.mjs", import.meta.url);
const guest = await import("../components/miami/guest.ts");
const { cars } = await import("@/lib/miami/server/preview-fleet");
const { shortlistLimit } = await import("@/lib/miami/catalog");

test("Miami submissions carry only consented campaign labels, never GA4 or guest identifiers", () => {
  const context = {
    consent: true,
    clientId: "123.456",
    sessionId: "789",
    campaign: {
      utm_campaign: "miami_pilot",
      utm_content: "guest@example.com",
      clientId: "private",
    },
  };
  assert.deepEqual(guest.submissionCampaign(context), {
    consent: true,
    campaign: { utm_campaign: "miami_pilot" },
  });
  assert.equal(guest.submissionCampaign({ ...context, consent: false }), undefined);
  assert.equal(guest.submissionCampaign({ ...context, campaign: { unknown: "private" } }), undefined);
  assert.equal(guest.submissionCampaign(undefined), undefined);
});

test("a selected Miami listing wins over another car of the same model", () => {
  const blue = { ...cars[0], id: "ferrari-488-spider", name: "Ferrari 488 Spider", color: "Blue" };
  const red = { ...blue, id: "ferrari-488-spider-2", color: "Red" };
  const lone = { ...cars[0], id: "mclaren-gt", name: "McLaren GT" };
  const fleet = [blue, red, lone];
  assert.equal(guest.requestedCar(fleet, "Ferrari 488 Spider", red.id), red);
  assert.equal(guest.requestedCar(fleet, "Ferrari 488 Spider"), undefined);
  assert.equal(guest.requestedCar(fleet, "Ferrari 488 Spider", lone.id), undefined);
  assert.equal(guest.requestedCar([blue], "Ferrari 488 Spider", red.id), undefined);
  assert.equal(guest.requestedCar(fleet, " mclaren gt ", red.id), lone);
  assert.equal(guest.requestedCar(fleet, "any convertible", red.id), undefined);
});

test("a larger Garage keeps every listing in order and shares one page at a time", () => {
  const fleet = Array.from({ length: shortlistLimit + 2 }, (_, i) => ({ id: "miami-car-" + i }));
  const ids = fleet.map((car) => car.id).reverse();
  const first = guest.garagePage(fleet, ["retired-car", ...ids, ids[0]], 0);
  const last = guest.garagePage(fleet, ids, 1);
  assert.equal(first.pages, 2);
  assert.equal(first.count, fleet.length);
  assert.equal(first.list.length, shortlistLimit);
  assert.deepEqual(
    [...first.list, ...last.list].map((car) => car.id),
    ids,
  );
  const link = new URL(guest.shareLink("https://preview.example", fleet, ids, "", ""));
  assert.deepEqual(link.searchParams.get("share").split(","), ids.slice(0, shortlistLimit));
  assert.equal(guest.garagePage(fleet, ids.slice(0, 5), 1).page, 0);
});

test("a public shortlist starts from a clean URL and allowlists cars and dates", () => {
  const link = guest.shareLink(
    "https://preview.example/miami/garage?email=guest@example.com&scenario=changed#garage=private",
    cars,
    ["mclaren-gt", "ferrari-purosangue-2", "mclaren-gt", "guest@example.com", "private"],
    "2027-01-15",
    "2027-01-17",
  );
  assert.equal(
    link,
    "https://preview.example/miami/garage?share=mclaren-gt%2Cferrari-purosangue-2&start=2027-01-15&end=2027-01-17",
  );
  assert.equal(
    guest.shareLink("https://preview.example", cars, ["mclaren-gt"], "2027-01-15", "guest@example.com"),
    "https://preview.example/miami/garage?share=mclaren-gt",
  );
});

test("return links only open the same-origin garage and strip unrelated fields", () => {
  globalThis.window = { location: { origin: "https://preview.example" } };
  try {
    assert.equal(
      guest.privateReturn("/miami/garage?email=guest@example.com#garage=demo.12_3.ab-c"),
      "/miami/garage#garage=demo.12_3.ab-c",
    );
    assert.equal(guest.privateReturn("//external.example/miami/garage#garage=demo.12_3.ab-c"), undefined);
    assert.equal(guest.privateReturn("/miami#garage=demo.12_3.ab-c"), undefined);
    assert.equal(guest.privateReturn("/miami/garage#garage=demo.12_3.ab-c&other=x"), undefined);
  } finally {
    delete globalThis.window;
  }
});

test("retries survive a page reload and never persist guest fields or analytics", async () => {
  const storage = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  try {
    const payload = { email: "guest@example.com", preference: "convertible", notes: "sample" };
    const first = await guest.requestKey("inquiries", payload);
    assert.equal(await guest.requestKey("inquiries", payload), first);
    const [key] = storage.keys();
    const existing = crypto.randomUUID();
    storage.set(key, existing);
    assert.equal(await guest.requestKey("inquiries", payload), existing);
    assert.notEqual(await guest.requestKey("inquiries", { ...payload, notes: "revised" }), first);
    assert.notEqual(await guest.requestKey("garage", payload), first);
    assert.ok(!JSON.stringify([...storage]).match(/email|example|convertible|sample|revised/));
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("double clicks and unknown outcomes reuse the key until a matching receipt arrives", async () => {
  const storage = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  try {
    const send = () => guest.requestKey("garage", { email: "guest@example.com", carIds: ["mclaren-gt"] });
    const [first, duplicate] = await Promise.all([send(), send()]);
    assert.equal(first, duplicate);
    assert.equal(await send(), first);
    guest.confirmRequest(first);
    assert.equal(storage.size, 0);
    const repeat = await send();
    assert.notEqual(repeat, first);
    guest.confirmRequest(first);
    assert.equal(await send(), repeat);
    guest.confirmRequest(repeat);
  } finally {
    delete globalThis.sessionStorage;
  }
});
