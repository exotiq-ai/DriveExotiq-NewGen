import assert from "node:assert/strict";
import { register } from "node:module";
import { beforeEach, test } from "node:test";

// Exercise the route, templates and provider clients against in-memory responses.
const live = {
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_FORM_MODE: "live",
  NEXT_PUBLIC_SITE_URL: "https://drive.example.test",
  NEXT_PUBLIC_SUPABASE_URL: "https://database.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "example-only",
  RESEND_API_KEY: "re_test",
  RESEND_BASE_URL: "https://mail.invalid",
  GA4_SERVER_ENABLED: "false",
  ADMIN_EMAIL: "admin@example.test",
  REPLY_TO_EMAIL: "general@example.test",
  FROM_EMAIL: "Drive Exotiq <example@example.test>",
  MIAMI_MODE: "assisted",
  MIAMI_PUBLISHABLE_KEY: "public-catalog-example-only",
  MIAMI_INQUIRY_OWNER: "Starr",
  MIAMI_DESK_PASSWORD: "example-only-desk-password",
  MIAMI_ALERT_EMAIL: "team@example.test",
  MIAMI_REPLY_TO_EMAIL: "team@example.test",
};
Object.assign(process.env, live);
delete process.env.PREVIEW_TEST_PROVIDER_MOCK;
register("./preview-loader.mjs", import.meta.url);
const { POST } = await import("../app/api/waitlist/route.ts");
const signup = { email: "GUEST@example.test", city: "Miami", intent: "miami-updates" };
const submit = (data) =>
  POST(new Request("http://localhost/api/waitlist", { method: "POST", body: JSON.stringify(data) }));

const rows = [],
  emails = [];
beforeEach((t) => {
  Object.assign(process.env, live);
  rows.length = emails.length = 0;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    const data = init.body && JSON.parse(init.body);
    if (url.host === "mail.invalid") {
      emails.push(data);
      return Response.json({ id: "mock-mail" });
    }
    if (url.href.startsWith("https://database.invalid/rest/v1/de_waitlist?")) {
      const row = { id: "mock-id", email: "guest@example.test" };
      if (init.method === "GET") return Response.json([row]);
      if (rows.length) return Response.json({ code: "23505" }, { status: 409 });
      rows.push(...data);
      return Response.json(row, { status: 201 });
    }
    throw new Error("Unrecognized provider request");
  });
});

for (const mode of ["assisted", "connected"]) {
  test(
    mode + " Miami updates use the existing list and notify each recipient only on first signup",
    async () => {
      process.env.MIAMI_MODE = mode;
      assert.equal((await submit(signup)).status, 201);
      assert.equal((await submit({ ...signup, email: signup.email.toLowerCase() })).status, 201);
      assert.deepEqual(rows, [
        {
          email: "guest@example.test",
          city: "Miami",
          desired_car: null,
          source: "marketplace",
          consent_ip: null,
        },
      ]);
      assert.equal(emails.length, 2);
      assert.equal(String(emails[0].to), "guest@example.test");
      assert.equal(emails[0].reply_to, live.MIAMI_REPLY_TO_EMAIL);
      assert.equal(emails[0].subject, "You’re on the Drive Exotiq Miami list");
      assert.match(emails[0].html, /new cars join the Miami collection/);
      assert.match(emails[0].html, /href="https:\/\/drive\.example\.test\/miami"/);
      assert.doesNotMatch(
        emails[0].html,
        /waitlist|opens soon|booking|concierge|payment|reservation|car is reserved/i,
      );
      assert.equal(String(emails[1].to), live.ADMIN_EMAIL);
    },
  );
}

test("city alone never changes the legacy marketplace confirmation", async () => {
  assert.equal((await submit({ email: signup.email, city: "Miami" })).status, 201);
  assert.equal(emails.length, 2);
  assert.equal(emails[0].subject, "You’re on the waitlist. exotiq.rent is coming.");
  assert.equal(emails[0].reply_to, live.REPLY_TO_EMAIL);
  assert.match(emails[0].html, /exotiq\.rent opens soon/);
});

test("Miami signup stays simulated even on a preview that enables live legacy forms", async () => {
  process.env.NEXT_PUBLIC_SITE_MODE = "preview";
  process.env.MIAMI_MODE = "preview";
  const response = await submit(signup);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).preview, true);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test("a mismatched city and signup intent cannot trigger a Miami email", async () => {
  assert.equal((await submit({ ...signup, city: "Denver" })).status, 404);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test("a stale Miami updates submission cannot switch to the legacy list when Miami is off", async () => {
  process.env.MIAMI_MODE = "off";
  assert.equal((await submit(signup)).status, 404);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
  assert.equal((await submit({ email: signup.email, city: "Miami" })).status, 201);
  assert.match(emails[0].subject, /waitlist/);
});
