import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
import { beforeEach, test } from "node:test";

const settings = {
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_FORM_MODE: "live",
  NEXT_PUBLIC_SUPABASE_URL: "https://database.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "fake-service-role",
  RESEND_API_KEY: "fake-mail-key",
  FROM_EMAIL: "sender@example.com",
  MIAMI_ALERT_EMAIL: "alerts@example.com",
  MIAMI_REPLY_TO_EMAIL: "inbox@example.com",
  MIAMI_DESK_PASSWORD: "test-only-desk-password",
  ADMIN_PASSWORD: "other-test-only-password",
  MIAMI_MODE: "assisted",
};
Object.assign(process.env, settings);
delete process.env.PREVIEW_TEST_PROVIDER_MOCK;
register("./preview-loader.mjs", import.meta.url);
const route = await import("../app/api/admin/miami/route.ts");
const id = randomUUID();
const row = { id, revision: 3, status: "new", unanswered: true };
const edit = {
  id,
  revision: 3,
  status: "checking",
  assigned_owner: "Test concierge",
  resolution: "Private staff note",
  markReplied: true,
};

// Only intercept the HTTP boundary. The route, auth and PostgREST query builder
// are real. Assert on recorded calls outside the route's error handling.
let calls, respond;
beforeEach((t) => {
  Object.assign(process.env, settings);
  calls = [];
  respond = () => Response.json([]);
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const call = {
      url,
      table: url.pathname.split("/").at(-1),
      query: Object.fromEntries(url.searchParams),
      method: request.method,
      headers: request.headers,
      body: request.body ? await request.json() : undefined,
    };
    calls.push(call);
    return respond(call);
  });
  t.after(() => {
    for (const { url, query, headers } of calls) {
      assert.equal(url.origin, settings.NEXT_PUBLIC_SUPABASE_URL);
      assert.match(url.pathname, /^\/rest\/v1\/de_miami_(queue|requests)$/);
      assert.equal(query.kind, "eq.inquiry");
      assert.equal(headers.get("apikey"), settings.SUPABASE_SERVICE_ROLE_KEY);
    }
  });
});

async function api(expected, { method = "GET", query = "", body, headers = {} } = {}) {
  const request = new Request("https://drive.invalid/api/admin/miami" + query, {
    method,
    headers: {
      authorization: "Bearer " + settings.MIAMI_DESK_PASSWORD,
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const response = await route[method](request);
  assert.equal(response.status, expected);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.equal(response.headers.get("vary"), "Authorization");
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  return response.json();
}

test("preview, disabled credentials, non-desk passwords and cross-site callers cannot access the inbox", async () => {
  process.env.NEXT_PUBLIC_SITE_MODE = "preview";
  await api(404);
  process.env.NEXT_PUBLIC_SITE_MODE = "production";
  process.env.MIAMI_DESK_PASSWORD = "short";
  await api(404);
  delete process.env.MIAMI_DESK_PASSWORD;
  await api(404);
  process.env.MIAMI_DESK_PASSWORD = settings.MIAMI_DESK_PASSWORD;
  for (const method of ["GET", "POST", "PATCH"]) {
    for (const authorization of ["", "Bearer " + settings.ADMIN_PASSWORD, settings.MIAMI_DESK_PASSWORD]) {
      await api(401, { method, headers: { authorization } });
    }
    await api(401, { method, headers: { "sec-fetch-site": "cross-site" } });
  }
  assert.equal(calls.length, 0);
});

test("the queue remains available during a pause, listing 30 inquiries at a time without guest fields", async () => {
  process.env.MIAMI_MODE = "off";
  respond = () => Response.json([row], { headers: { "Content-Range": "30-30/31" } });
  const result = await api(200, { query: "?offset=30" });
  assert.deepEqual(result, { items: [row], total: 31 });
  assert.equal(calls.length, 1);
  const { query, table, headers } = calls[0];
  assert.equal(table, "de_miami_queue");
  assert.equal(query.limit, "30");
  assert.equal(query.offset, "30");
  assert.equal(query.order, "unanswered.desc,created_at.desc,id.asc");
  assert.match(headers.get("prefer"), /count=exact/);
  assert.doesNotMatch(query.select, /\*|payload|resolution|email|phone|garage_key/);
  await api(409, { method: "POST", body: { id } });
  assert.equal(calls.length, 1);
});

test("city leads are marked in the queue and expose the city only in approved staff detail", async () => {
  const cityRow = { ...row, source: "city-request", listing_slug: null };
  const payload = {
    source: "city-request",
    requestedCity: "Orlando, FL",
    channel: "email",
    email: "private@example.com",
    phone: "+13055550123",
    preference: "Lamborghini",
    pickup: "Local pickup",
    listedPickup: { city: "Miami", state: "FL" },
  };
  respond = ({ table }) =>
    Response.json(table === "de_miami_queue" ? [cityRow] : [{ payload, revision: cityRow.revision }]);
  const { items } = await api(200);
  assert.equal(items[0].source, "city-request");
  assert.match(calls[0].query.select, /\bsource\b/);
  assert.doesNotMatch(calls[0].query.select, /payload|requestedCity|phone|email/);
  const { item } = await api(200, { query: "?request=" + id });
  assert.equal(item.payload.requestedCity, "Orlando, FL");
  assert.equal(item.payload.preference, "Lamborghini");
  assert.equal(item.payload.phone, undefined);
  assert.equal(item.payload.vehicle, undefined);
  assert.equal(item.payload.listedPickup, undefined);
});

test("staff views replace historical intake labels and preserve explicit reassignments", async () => {
  const initial = { ...row, revision: 0, assigned_owner: "Previous team" };
  const reassigned = { ...row, id: randomUUID(), assigned_owner: "Backup" };
  respond = () => Response.json([initial, reassigned]);
  const { items } = await api(200);
  assert.equal(items[0].assigned_owner, "Drive Exotiq");
  assert.equal(items[1].assigned_owner, "Backup");
  for (const entry of [initial, reassigned]) {
    respond = ({ table }) =>
      Response.json(table === "de_miami_queue" ? [entry] : [{ revision: entry.revision, payload: {} }]);
    const { item } = await api(200, { query: "?request=" + entry.id });
    assert.equal(item.assigned_owner, entry === initial ? "Drive Exotiq" : "Backup");
  }
});

test("detail requires matching revisions and returns only the preferred contact and approved trip fields", async () => {
  const query = "?request=" + id;
  const trip = {
    name: "Test Guest",
    pickup: "Brickell",
    flexible: false,
    notes: "Sample",
    preference: "Convertible",
  };
  const email = "guest@example.com",
    phone = "+13055550123";
  const payload = {
    ...trip,
    email,
    phone,
    channel: "email",
    analytics: { campaign: "private" },
    consent: true,
  };
  const privateRow = { payload, resolution: "Staff note", revision: 3 };
  let rows = [row],
    details = [privateRow];
  respond = ({ table }) => Response.json(table === "de_miami_queue" ? rows : details);
  for (const channel of ["email", "sms", "phone"]) {
    payload.channel = channel;
    const { item } = await api(200, { query });
    assert.deepEqual(item, {
      ...row,
      resolution: privateRow.resolution,
      payload: { ...trip, channel, ...(channel === "email" ? { email } : { phone }) },
    });
  }
  const { photoBase } = await import("@/lib/miami/server/catalog");
  const vehicle = { name: "Ferrari Purosangue", details: "Cherry Purple", image: photoBase + "sample.jpg" };
  rows = [{ ...row, listing_slug: "ferrari-purosangue-2" }];
  payload.vehicle = { ...vehicle, daily: 700, extra: "private" };
  const pickup = { city: "Aventura", state: "FL" };
  payload.listedPickup = { ...pickup, address: "private" };
  const result = (await api(200, { query })).item.payload;
  assert.deepEqual(result.vehicle, vehicle);
  assert.deepEqual(result.listedPickup, pickup);
  assert.equal(result.pickup, "Brickell");
  payload.listedPickup.city = "123 Private Drive";
  assert.equal((await api(200, { query })).item.payload.listedPickup, undefined);
  payload.vehicle.image = "https://external.example.test/photo.jpg";
  assert.equal((await api(200, { query })).item.payload.vehicle, undefined);
  privateRow.revision++;
  await api(409, { query });
  details = [];
  await api(404, { query });
  details = [privateRow];
  rows = [];
  await api(404, { query });
  for (const call of calls) {
    assert.equal(call.query.id, "eq." + id);
    if (call.table === "de_miami_requests") assert.equal(call.query.select, "payload,resolution,revision");
  }
});

test("invalid IDs, page offsets, unsupported writes and invalid owner details never reach the database", async () => {
  for (const query of ["?request=not-a-uuid", "?offset=-1", "?offset=2.5"]) await api(400, { query });
  for (const patch of [
    { revision: -1 },
    { status: "booked" },
    { assigned_owner: " " },
    { resolution: "x".repeat(501) },
    { payload: {} },
  ]) {
    await api(400, { method: "PATCH", body: { ...edit, ...patch } });
  }
  await api(400, { method: "PATCH", body: edit, headers: { "content-type": "text/plain" } });
  await api(400, { method: "POST", body: { id, target: "guest" } });
  assert.equal(calls.length, 0);
});

test("the first personal response is stamped once, with revision checks and no staff text in query URLs", async () => {
  respond = () => Response.json({ id });
  const before = Date.now();
  assert.deepEqual(await api(200, { method: "PATCH", body: edit }), { success: true });
  const first = calls[0];
  assert.equal(first.method, "PATCH");
  assert.equal(first.table, "de_miami_requests");
  assert.deepEqual(first.query, {
    kind: "eq.inquiry",
    id: "eq." + id,
    revision: "eq.3",
    first_response_at: "is.null",
    select: "id",
  });
  const { first_response_at, ...change } = first.body;
  const stamp = Date.parse(first_response_at);
  assert.ok(stamp >= before && stamp <= Date.now());
  assert.deepEqual(change, {
    assigned_owner: edit.assigned_owner,
    status: edit.status,
    resolution: edit.resolution,
    revision: 4,
  });
  await api(200, { method: "PATCH", body: { ...edit, revision: 4, markReplied: false, resolution: "  " } });
  assert.equal(calls[1].query.revision, "eq.4");
  assert.equal(calls[1].body.revision, 5);
  assert.equal(calls[1].body.resolution, null);
  assert.ok(!("first_response_at" in calls[1].body));
  assert.ok(!("first_response_at" in calls[1].query));

  // PostgREST responds with PGRST116 when a stale write matches no rows.
  respond = () => Response.json({ code: "PGRST116", details: "The result contains 0 rows" }, { status: 406 });
  await api(409, { method: "PATCH", body: edit });
  assert.equal(calls.length, 3);
});

test("expired or missing inquiries cannot trigger retries or contact a mail provider", async () => {
  const before = Date.now() - 23 * 3600000;
  await api(409, { method: "POST", body: { id } });
  assert.equal(calls.length, 1);
  const read = calls[0];
  assert.equal(read.table, "de_miami_requests");
  assert.equal(read.method, "GET");
  assert.equal(read.query.id, "eq." + id);
  assert.equal(read.query.select, "id");
  assert.match(read.query.created_at, /^gt\./);
  const cutoff = Date.parse(read.query.created_at.slice(3));
  assert.ok(cutoff >= before && cutoff <= Date.now() - 23 * 3600000);
});

test("database errors do not expose raw messages, credentials or contact details", async () => {
  respond = () => Response.json({ message: "private data guest@example.com" }, { status: 400 });
  for (const options of [{}, { method: "PATCH", body: edit }, { method: "POST", body: { id } }]) {
    const error = await api(503, options);
    assert.doesNotMatch(
      JSON.stringify(error),
      /guest@example|private data|fake-service-role|Private staff note/,
    );
  }
});
