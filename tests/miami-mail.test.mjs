import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { randomUUID } from "node:crypto";
import scheduled, { config } from "../netlify/functions/miami-mail.mjs";
import { routing } from "../lib/miami/server/routing.mjs";

const production = {
  site: { id: "a9dc6785-ca82-407f-8899-edc4ebf23fd0" },
  deploy: { context: "production", published: true },
};
beforeEach(() => {
  Object.assign(process.env, {
    MIAMI_MODE: "assisted",
    MIAMI_INQUIRY_OWNER: "Starr",
    MIAMI_DESK_PASSWORD: "synthetic-desk-password",
    NEXT_PUBLIC_SITE_MODE: "production",
    NEXT_PUBLIC_FORM_MODE: "live",
    NEXT_PUBLIC_SUPABASE_URL: "https://database.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    RESEND_API_KEY: "re_test",
    RESEND_BASE_URL: "https://mail.invalid",
    MIAMI_ALERT_EMAIL: "staff@example.test",
  });
  for (const key of ["MIAMI_REPLY_TO_EMAIL", "REPLY_TO_EMAIL", "FROM_EMAIL", "ADMIN_EMAIL"])
    delete process.env[key];
});

test("dedicated Miami routing supports one monitored inbox and rejects unsafe headers", () => {
  assert.equal(routing().valid, true);
  assert.equal(routing().replyTo, "staff@example.test");
  process.env.MIAMI_REPLY_TO_EMAIL = "guest-help@example.test";
  assert.equal(routing().replyTo, "guest-help@example.test");
  process.env.MIAMI_ALERT_EMAIL = "invalid";
  assert.equal(routing().valid, false);
  process.env.MIAMI_ALERT_EMAIL = "ops@example.test";
  process.env.FROM_EMAIL = "Team <hello@example.test>\r\nCC: unexpected@example.test";
  assert.equal(routing().valid, false);
});

test("automatic mail recovery only runs for the published Drive production site with live intake", async (t) => {
  assert.equal(config.schedule, "*/5 * * * *");
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected request");
  });
  for (const context of [
    undefined,
    {},
    { ...production, site: { id: "preview" } },
    { ...production, deploy: { ...production.deploy, published: false } },
    { ...production, deploy: { ...production.deploy, context: "deploy-preview" } },
  ])
    await scheduled(undefined, context);
  for (const key of ["MIAMI_MODE", "NEXT_PUBLIC_SITE_MODE", "NEXT_PUBLIC_FORM_MODE"]) {
    const original = process.env[key];
    process.env[key] = "preview";
    await scheduled(undefined, production);
    process.env[key] = original;
  }
  for (const key of ["RESEND_API_KEY", "MIAMI_INQUIRY_OWNER", "MIAMI_DESK_PASSWORD", "MIAMI_ALERT_EMAIL"]) {
    const original = process.env[key];
    delete process.env[key];
    await assert.rejects(scheduled(undefined, production), /incomplete/);
    process.env[key] = original;
  }
  process.env.MIAMI_MODE = "connected";
  delete process.env.MIAMI_PUBLISHABLE_KEY;
  await assert.rejects(scheduled(undefined, production), /incomplete/);
  assert.equal(network.mock.callCount(), 0);
});

test("scheduled worker claims each eligible request once and retries only the staff alert", async (t) => {
  const id = randomUUID();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    const method = init?.method || "GET";
    const params = Object.fromEntries(url.searchParams);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const result = (data) => Response.json(data);
    calls.push({ url, method, params, body, headers: new Headers(init.headers) });
    if (url.host === "mail.invalid") return result({ id: "new-provider-id" });
    if (method === "PATCH")
      return body.state === "sending" ? result([{ target: "staff" }]) : new Response(null, { status: 204 });
    if (url.pathname.endsWith("de_miami_requests"))
      return result({
        id,
        kind: "inquiry",
        listing_slug: "mclaren-gt",
        payload: { channel: "email", email: "guest@example.test", start: "2027-01-15", end: "2027-01-17" },
      });
    if (params.select === "target") return result([]);
    return result([{ request_id: id }, { request_id: id }]);
  });
  await scheduled(undefined, production);
  const [read, claim, detail, send, update, check] = calls;
  assert.equal(calls.length, 6);
  assert.equal(read.params.state, "neq.sent");
  assert.equal(read.params.attempts, "lt.4");
  assert.equal(read.params.limit, "10");
  const [lower, upper] = read.url.searchParams.getAll("de_miami_requests.created_at");
  assert.equal(lower.slice(0, 3), "gt.");
  assert.equal(upper.slice(0, 3), "lt.");
  const age = (bound) => Date.now() - Date.parse(bound.slice(3));
  assert.ok(Math.abs(age(lower) - 23 * 3600000) < 30000);
  assert.ok(Math.abs(age(upper) - 5 * 60000) < 30000);
  assert.equal(claim.params.request_id, "eq." + id);
  assert.equal(claim.params.state, "neq.sent");
  assert.equal(claim.params.attempts, "lt.4");
  assert.match(claim.params.or, /claimed_at\.is\.null,claimed_at\.lt\./);
  assert.match(detail.params.select, /listing_slug/);
  assert.equal(send.headers.get("idempotency-key"), "miami/" + id + "/staff");
  assert.equal(send.body.reply_to, "staff@example.test");
  assert.equal(String(send.body.to), "staff@example.test");
  assert.ok(!send.body.html.includes("guest@example.test"));
  assert.deepEqual(update.body, { state: "sent", provider_id: "new-provider-id" });
  assert.equal(update.params.claimed_at, "eq." + claim.body.claimed_at);
  assert.equal(check.params.state, "neq.sent");
});

test("a lost provider response replays the guest receipt unchanged without duplicating the staff alert", async (t) => {
  const id = randomUUID();
  const guest = "guest@example.test";
  const states = { guest: "queued", staff: "queued" };
  const attempts = [];
  const accepted = new Map();
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (url.host === "mail.invalid") {
      const key = new Headers(init.headers).get("idempotency-key");
      attempts.push({ key, body });
      if (!accepted.has(key)) {
        accepted.set(key, randomUUID());
        if (String(body.to) === guest) throw Error("Response lost after provider acceptance");
      }
      return Response.json({ id: accepted.get(key) });
    }
    if (url.pathname.endsWith("de_miami_requests"))
      return Response.json({
        id,
        kind: "inquiry",
        payload: { channel: "email", email: guest, start: "2027-01-15", end: "2027-01-17" },
      });
    // Each invocation represents a later scheduled run, after the retry delay.
    const pending = Object.keys(states).filter((target) => states[target] !== "sent");
    if (init.method === "PATCH" && body.state !== "sending") {
      states[url.searchParams.get("target").slice(3)] = body.state;
      return new Response(null, { status: 204 });
    }
    return Response.json(pending.map((target) => ({ request_id: id, target })));
  });

  await assert.rejects(scheduled(undefined, production), /still pending/);
  assert.deepEqual(states, { guest: "failed", staff: "sent" });
  await scheduled(undefined, production);
  assert.deepEqual(states, { guest: "sent", staff: "sent" });
  assert.equal(accepted.size, 2);
  assert.equal(attempts.length, 3);
  const receipts = attempts.filter(({ key }) => key === `miami/${id}/guest`);
  const alerts = attempts.filter(({ key }) => key === `miami/${id}/staff`);
  assert.equal(receipts.length, 2);
  assert.deepEqual(receipts[0].body, receipts[1].body);
  assert.equal(String(receipts[0].body.to), guest);
  assert.equal(alerts.length, 1);
  assert.equal(String(alerts[0].body.to), "staff@example.test");
});
