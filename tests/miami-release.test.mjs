import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server.js";
import { validateDeploymentContext } from "../scripts/verify-deployment-source.mjs";

const live = {
  NETLIFY: "true",
  CONTEXT: "production",
  BRANCH: "production-astra",
  SITE_ID: "a9dc6785-ca82-407f-8899-edc4ebf23fd0",
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_SITE_URL: "https://driveexotiq.com",
  NEXT_PUBLIC_FORM_MODE: "live",
  MIAMI_MODE: "assisted",
  MIAMI_INQUIRY_OWNER: "Starr",
  MIAMI_ALERT_EMAIL: "staff@example.test",
  MIAMI_DESK_PASSWORD: "synthetic-staff-password",
  MIAMI_PUBLISHABLE_KEY: "sb_publishable_localtest",
  NEXT_PUBLIC_SUPABASE_URL: "https://drive.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "synthetic-database-secret",
  RESEND_API_KEY: "synthetic-provider-secret",
};
const validate = (env) => validateDeploymentContext(env, live.BRANCH);

test("Miami builds catch missing live settings before rendering the homepage", () => {
  for (const mode of ["assisted", "connected"]) {
    const env = { ...live, MIAMI_MODE: mode };
    assert.doesNotThrow(() => validate(env));
    for (const key of [
      "MIAMI_INQUIRY_OWNER",
      "MIAMI_ALERT_EMAIL",
      "MIAMI_DESK_PASSWORD",
      "MIAMI_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "RESEND_API_KEY",
    ]) {
      assert.throws(() => validate({ ...env, [key]: " " }), new RegExp(key));
    }
    for (const setting of [
      { MIAMI_DESK_PASSWORD: "too-short" },
      { MIAMI_INQUIRY_OWNER: "x".repeat(101) },
      { MIAMI_ALERT_EMAIL: "invalid" },
      { MIAMI_REPLY_TO_EMAIL: "invalid" },
      { FROM_EMAIL: "invalid" },
      { MIAMI_PUBLISHABLE_KEY: live.SUPABASE_SERVICE_ROLE_KEY },
      { MIAMI_PUBLISHABLE_KEY: "sb_secret_example" },
      { NEXT_PUBLIC_SUPABASE_URL: "https://qdvevfplstxatlqchezx.supabase.co" },
      { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:4321" },
      { NEXT_PUBLIC_SUPABASE_URL: "not-a-url" },
      { MIAMI_MODE: "preview" },
      { MIAMI_MODE: "asssisted" },
    ]) {
      assert.throws(
        () => validate({ ...env, ...setting }),
        (error) => {
          assert.ok(error.message.includes(Object.keys(setting)[0]));
          assert.doesNotMatch(error.message, /example.test|synthetic|sb_secret|invalid|too-short/);
          return true;
        },
      );
    }
  }
});

test("off and isolated preview builds need no live credentials", () => {
  const base = { ...live, MIAMI_INQUIRY_OWNER: "", MIAMI_DESK_PASSWORD: "", RESEND_API_KEY: "" };
  for (const MIAMI_MODE of [undefined, "off"]) assert.doesNotThrow(() => validate({ ...base, MIAMI_MODE }));
  assert.doesNotThrow(() =>
    validate({ ...base, CONTEXT: "deploy-preview", NEXT_PUBLIC_SITE_MODE: "preview", MIAMI_MODE: "preview" }),
  );
});

test("production candidate pages are read-only and excluded from indexing", async () => {
  Object.assign(process.env, live);
  register("./preview-loader.mjs", import.meta.url);
  const { middleware } = await import("../middleware.ts");
  const candidate = "https://abc--driveexotiq-newgen.netlify.app";
  const request = (host, path, method = "GET") => middleware(new NextRequest(host + path, { method }));
  for (const path of ["/", "/miami", "/miami/concierge", "/api/miami/trip", "/_next/image"]) {
    const response = request(candidate, path);
    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
  }
  for (const [method, path] of [
    ["POST", "/api/miami/inquiries"],
    ["POST", "/api/miami/garage"],
    ["POST", "/api/waitlist"],
    ["GET", "/admin/miami"],
    ["GET", "/api/admin/miami"],
    ["PATCH", "/api/admin/miami"],
    ["POST", "/api/admin/miami"],
  ]) {
    const blocked = request(candidate, path, method);
    assert.equal(blocked.status, 404);
    assert.match(blocked.headers.get("cache-control"), /no-store/);
    for (const host of [live.NEXT_PUBLIC_SITE_URL, "https://www.driveexotiq.com"]) {
      const response = request(host, path, method);
      assert.equal(response.headers.get("x-middleware-next"), "1");
      assert.equal(response.headers.get("x-robots-tag"), null);
    }
  }
});
