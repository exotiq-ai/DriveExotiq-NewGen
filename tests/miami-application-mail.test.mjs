import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

// Exercise the real template and sender with synthetic settings and no network.
Object.assign(process.env, {
  NEXT_PUBLIC_SITE_MODE: "production",
  NEXT_PUBLIC_FORM_MODE: "live",
  NEXT_PUBLIC_SITE_URL: "https://drive.example.test",
  NEXT_PUBLIC_SUPABASE_URL: "https://database.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "example-only",
  RESEND_API_KEY: "re_test",
  RESEND_BASE_URL: "https://mail.invalid",
  ADMIN_EMAIL: "admin@example.test",
  REPLY_TO_EMAIL: "general@example.test",
  FROM_EMAIL: "Drive Exotiq <example@example.test>",
  MIAMI_PUBLISHABLE_KEY: "public-catalog-example-only",
  MIAMI_INQUIRY_OWNER: "Starr",
  MIAMI_DESK_PASSWORD: "example-only-desk-password",
  MIAMI_ALERT_EMAIL: "team@example.test",
  MIAMI_REPLY_TO_EMAIL: "team@example.test",
});
delete process.env.PREVIEW_TEST_PROVIDER_MOCK;
register("./preview-loader.mjs", import.meta.url);
const { sendNewApplicationEmails, sendStatusUpdateEmails } = await import("@/lib/email-send");
const application = {
  full_name: "A&B Test",
  email: "guest@example.test",
  phone: "",
  current_city: "Miami",
  city_of_interest: "Miami",
  interest: "access",
  brief_intro: "Cars and Coffee",
};

for (const mode of ["assisted", "connected", "off"]) {
  test(mode + " community emails keep applicant and admin delivery separate from concierge", async (t) => {
    process.env.MIAMI_MODE = mode;
    const messages = [];
    t.mock.method(globalThis, "fetch", async (input, init) => {
      assert.equal(new URL(input).hostname, "mail.invalid");
      messages.push(JSON.parse(init.body));
      return Response.json({ id: "mock-id" });
    });
    await sendNewApplicationEmails(application);
    await sendStatusUpdateEmails({ ...application, status: "pending" });
    await sendStatusUpdateEmails({ ...application, status: "approved" });
    await sendStatusUpdateEmails({ ...application, status: "rejected" });
    assert.equal(globalThis.fetch.mock.callCount(), 4);
    assert.deepEqual(
      messages.map((mail) => String(mail.to)),
      [application.email, process.env.ADMIN_EMAIL, application.email, application.email],
    );
    for (const mail of messages) {
      assert.equal(mail.reply_to, process.env.REPLY_TO_EMAIL);
      assert.equal(mail.from, process.env.FROM_EMAIL);
      assert.match(mail.html, /A&amp;B/);
    }
    const [confirmation, admin, approved, rejected] = messages;
    assert.match(admin.html, /href="https:\/\/drive\.example\.test\/admin"/);
    const guest = [confirmation, approved, rejected];
    if (mode === "off") {
      assert.deepEqual(
        guest.map((mail) => mail.subject),
        [
          "You’re on the list. Drive Exotiq.",
          "You’re in. Drive Exotiq.",
          "Update on your Drive Exotiq application",
        ],
      );
      assert.match(confirmation.html, /exotiq\.rent opens/);
      assert.match(approved.html, /exotiq\.rent opens/);
      assert.match(rejected.html, /href="https:\/\/drive\.example\.test\/marketplace"/);
      for (const mail of guest) assert.doesNotMatch(mail.html, /drive\.example\.test\/miami/);
      return;
    }
    for (const mail of guest) {
      assert.match(mail.subject, /community/i);
      assert.match(mail.html, /href="https:\/\/drive\.example\.test\/miami"/);
      assert.doesNotMatch(
        mail.html,
        /\/marketplace|waitlist|exotiq\.rent opens|marketplace launches|booking|reservation|payment|car is reserved/i,
      );
    }
    assert.match(confirmation.html, /review/i);
    assert.match(approved.html, /href="https:\/\/drive\.example\.test\/drives"/);
  });
}
