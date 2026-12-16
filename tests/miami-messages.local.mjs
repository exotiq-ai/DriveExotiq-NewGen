import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { parseEnv } from "node:util";
import { garagePath, message } from "../lib/miami/server/messages.mjs";

const id = "725730ad-032f-49f4-a84d-108f6455eb40";
const key = "a_9-" + "x".repeat(39);
const email = "guest@example.com";
const trip = {
  id,
  kind: "inquiry",
  listing_slug: "ferrari-488-spider-2",
  payload: {
    email,
    carId: "mclaren-765lt",
    channel: "sms",
    flexible: true,
    start: "2027-03-13",
    end: "2027-03-15",
    name: "Private guest",
    phone: "+13055550123",
    pickup: "Private address",
    notes: '"><img src="https://example.org/">',
    preference: "Visit phishing.example",
    analytics: { utm_source: "Private attribution" },
  },
};
const garage = {
  id,
  kind: "garage",
  garage_key: key,
  payload: { email, carIds: ["mclaren-765lt", "rolls-royce-dawn"], marketingConsent: true },
};

beforeEach(() => {
  process.env.MIAMI_ALERT_EMAIL = "staff@example.com";
  delete process.env.MIAMI_REPLY_TO_EMAIL;
  delete process.env.REPLY_TO_EMAIL;
  delete process.env.FROM_EMAIL;
  process.env.ADMIN_EMAIL = "other-team@example.com";
  process.env.NEXT_PUBLIC_SITE_URL = "https://untrusted.example";
});

test("the receipt mirrors the saved listing, Miami calendar dates and channel without booking claims", () => {
  const receipt = message(trip, "guest");
  assert.deepEqual(Object.keys(receipt).sort(), ["from", "html", "replyTo", "subject", "text", "to"]);
  assert.equal(receipt.to, email);
  assert.equal(receipt.from, "Drive Exotiq <hello@mail.driveexotiq.com>");
  assert.equal(receipt.replyTo, "staff@example.com");
  assert.equal(receipt.subject, "Your Miami concierge inquiry");
  for (const body of [receipt.html, receipt.text]) {
    assert.ok(body.includes(id));
    assert.ok(body.includes("Ferrari 488 Spider · #2"));
    assert.ok(body.includes("Mar 13, 2027 – Mar 15, 2027"));
    assert.ok(body.includes("Text message"));
    assert.ok(body.includes("Welcome"));
    assert.ok(body.includes("full rental total"));
    assert.ok(body.includes("No car has been reserved and no payment has been taken."));
    assert.doesNotMatch(body, /McLaren|https?:|href=|@example|Private|13055550123|phishing|<img/i);
  }
  assert.match(receipt.html, /#A6D2E9/);
  assert.match(receipt.html, /#F7F4EB/);
  assert.doesNotMatch(receipt.text, /<[^>]+>/);
});

test("the inquiry receipt goes to the guest’s email regardless of the concierge follow-up channel", () => {
  for (const [channel, method] of [["email", "email"], ["sms", "text"], ["phone", "phone"]]) {
    const row = { ...trip, payload: { ...trip.payload, channel } };
    const receipt = message(row, "guest");
    assert.equal(receipt.to, email);
    for (const body of [receipt.html, receipt.text]) {
      assert.ok(body.includes("follow up by " + method + "."));
      assert.ok(body.includes("No car has been reserved and no payment has been taken."));
    }
  }
});

test("older inquiries use the selected ID, while custom requests never reflect typed preferences", () => {
  const legacy = { ...trip, listing_slug: null };
  assert.ok(message(legacy, "guest").text.includes("McLaren 765LT"));
  const custom = {
    ...legacy,
    payload: { ...trip.payload, carId: undefined, channel: "phone", flexible: false },
  };
  for (const target of ["guest", "staff"]) {
    const { html, text } = message(custom, target);
    for (const body of [html, text]) {
      assert.match(body, /Custom car request/);
      assert.match(body, /Phone call/);
      assert.match(body, /Exact choice only/);
      assert.doesNotMatch(body, /phishing|Private address|13055550123|<img/);
    }
  }
});

test("city notices identify the requested city while keeping private preferences and notes in the inbox", () => {
  const payload = { ...trip.payload, carId: undefined, source: "city-request", requestedCity: "Orlando, FL" };
  const row = { ...trip, listing_slug: null, payload };
  for (const target of ["guest", "staff"]) {
    const { subject, text, html } = message(row, target);
    assert.match(subject, /city request/i);
    for (const body of [text, html]) {
      assert.ok(body.includes("Orlando, FL"));
      assert.ok(body.includes("Mar 13, 2027 – Mar 15, 2027"));
      assert.doesNotMatch(body, /MIAMI|Miami|Private|phishing|@example|13055550123|<img/);
    }
    if (target === "guest") {
      assert.match(text, /Availability is unconfirmed/);
      assert.match(text, /No car has been reserved/);
      assert.doesNotMatch(html, /href=/);
    } else {
      assert.match(text, /Check local coverage/);
      assert.ok(text.includes("https://driveexotiq.com/admin/miami?request=" + id));
    }
  }
  for (const requestedCity of ["<img>", "example.com", "Orlando\r\nBcc: private@example.com", undefined])
    assert.throws(() => message({ ...row, payload: { ...payload, requestedCity } }, "guest"));
  assert.throws(() => message({ ...row, listing_slug: "ferrari" }, "staff"));
});

test("car and channel labels retain brand styling for email replies", () => {
  for (const [slug, title] of [
    ["mercedes-benz-amg-g63", "Mercedes-Benz AMG G63"],
    ["rolls-royce-dawn", "Rolls-Royce Dawn"],
    ["porsche-911-gt3", "Porsche 911 GT3"],
  ]) {
    const row = { ...trip, listing_slug: slug, payload: { ...trip.payload, channel: "email" } };
    const { text } = message(row, "guest");
    assert.ok(text.includes("Requested car · " + title));
    assert.ok(text.includes("Preferred reply · Email"));
  }
});

test("a staff alert contains only a first-party queue link and a non-identifying trip summary", () => {
  const alert = message({ ...trip, garage_key: key }, "staff");
  assert.equal(alert.to, "staff@example.com");
  assert.equal(alert.subject, "Miami trip request · Review needed");
  assert.deepEqual(Object.keys(alert).sort(), ["from", "html", "replyTo", "subject", "text", "to"]);
  const url = "https://driveexotiq.com/admin/miami?request=" + id;
  assert.deepEqual(
    [...alert.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
    [url],
  );
  for (const body of [alert.html, alert.text]) {
    assert.ok(body.includes(url));
    assert.ok(body.includes("Ferrari 488 Spider · #2"));
    assert.ok(body.includes("Mar 13, 2027 – Mar 15, 2027"));
    assert.ok(body.includes("Text message"));
    assert.ok(body.includes("Review request"));
    assert.match(body, /15 minutes during staffed hours/);
    assert.match(body, /Confirm any requested delivery and its fee/);
  }
  const serialized = JSON.stringify(alert);
  assert.ok(!serialized.includes(email));
  assert.ok(!serialized.includes(key));
  assert.doesNotMatch(serialized, /Private|phishing|<img|13055550123|untrusted/);
});

test("delivery requests keep the staff response target and private pickup details out of guest mail", () => {
  for (const pickup of ["Hotel delivery request", "Airport delivery request"]) {
    const inquiry = { ...trip, payload: { ...trip.payload, pickup, notes: "Private pickup address" } };
    const receipt = message(inquiry, "guest");
    for (const body of [receipt.html, receipt.text]) {
      assert.doesNotMatch(body, /15 minutes|Private pickup address|delivery confirmed/i);
      assert.match(body, /No car has been reserved/);
    }
    assert.doesNotMatch(message(inquiry, "staff").text, /Private pickup address/);
  }
});

test("Garage links use a single private fragment, optional dates and no campaign or admin links", () => {
  const saved = message(garage, "guest");
  const url = "https://driveexotiq.com/miami/garage#garage=" + key;
  assert.equal(saved.to, email);
  assert.equal(saved.subject, "Your private Miami Garage");
  assert.deepEqual(
    [...saved.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
    [url],
  );
  for (const body of [saved.html, saved.text]) {
    assert.ok(body.includes(url));
    assert.ok(body.includes("2 cars"));
    assert.ok(body.includes("30 days"));
    assert.doesNotMatch(body, /Miami dates|untrusted|marketing|admin|phishing|@example|mclaren/i);
  }
  const dated = message({ ...garage, payload: { ...trip.payload, carIds: ["mclaren-765lt"] } }, "guest");
  assert.match(dated.text, /1 car\b/);
  assert.match(dated.text, /Mar 13, 2027 – Mar 15, 2027/);
  assert.equal(garagePath("demo.nonce.list"), "/miami/garage#garage=demo.nonce.list");
  assert.throws(() => message(garage, "staff"), /Invalid Miami notification/);
});

test("a missing Miami mailbox never sends trips or replies to the general site team", () => {
  process.env.FROM_EMAIL = "Drive Exotiq <concierge@example.com>";
  process.env.REPLY_TO_EMAIL = "replies@example.com";
  process.env.MIAMI_ALERT_EMAIL = "   ";
  assert.throws(() => message(trip, "staff"), /Invalid Miami notification/);
  assert.throws(() => message(garage, "guest"), /Invalid Miami notification/);
  process.env.MIAMI_ALERT_EMAIL = " miami-ops@example.com ";
  assert.equal(message(garage, "guest").replyTo, "miami-ops@example.com");
  process.env.MIAMI_REPLY_TO_EMAIL = " miami-replies@example.com ";
  for (const target of ["guest", "staff"]) {
    const result = message(trip, target);
    assert.equal(result.from, process.env.FROM_EMAIL);
    assert.equal(result.to, target === "guest" ? email : "miami-ops@example.com");
    assert.equal(result.replyTo, "miami-replies@example.com");
  }
});

test("the launch example routes replies and alerts to help without redirecting private guest mail", () => {
  const example = parseEnv(readFileSync(new URL("../.env.example", import.meta.url), "utf8"));
  for (const key of [
    "ADMIN_EMAIL",
    "REPLY_TO_EMAIL",
    "FROM_EMAIL",
    "MIAMI_ALERT_EMAIL",
    "MIAMI_REPLY_TO_EMAIL",
  ])
    process.env[key] = example[key];

  const inbox = "help@driveexotiq.com";
  for (const [row, target, recipient] of [
    [trip, "guest", email],
    [trip, "staff", inbox],
    [garage, "guest", email],
  ]) {
    const mail = message(row, target);
    assert.equal(mail.to, recipient);
    assert.equal(mail.replyTo, inbox);
    assert.equal(mail.from, "Drive Exotiq <hello@mail.driveexotiq.com>");
  }
});

test("reject malformed links and header injection with an error free of request data", () => {
  const invalid = { message: "Invalid Miami notification" };
  for (const garage_key of ["demo.nonce.list", "x".repeat(42), key + "?to=other", key + '"']) {
    assert.throws(() => message({ ...garage, garage_key }, "guest"), invalid);
  }
  assert.throws(() => message(trip, "other"), invalid);
  assert.throws(() => message({ ...trip, id: id + "&next=elsewhere" }, "staff"), invalid);
  assert.throws(() => message({ ...trip, listing_slug: '"><a href=' }, "guest"), invalid);
  for (const fields of [
    { channel: "__proto__" },
    { start: "2027-02-31" },
    { email: "guest@example.com,other@example.com" },
    { email: "guest@example.com\r\nBcc: other@example.com" },
  ]) {
    assert.throws(() => message({ ...trip, payload: { ...trip.payload, ...fields } }, "guest"), invalid);
  }
  delete process.env.MIAMI_ALERT_EMAIL;
  assert.throws(() => message(trip, "staff"), invalid);
  process.env.MIAMI_ALERT_EMAIL = "staff@example.com,other@example.com";
  assert.throws(() => message(trip, "staff"), invalid);
  process.env.FROM_EMAIL = "hello@example.com\r\nBcc: other@example.com";
  assert.throws(() => message(trip, "guest"), invalid);
});
