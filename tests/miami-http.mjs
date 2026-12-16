// Run only against a local Drive preview. Verify isolation before posting demo details.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "node:module";
register("./preview-loader.mjs", import.meta.url);
const { miamiToday, addDays } = await import("@/lib/miami/dates");
const base = new URL(process.argv[2] || "http://127.0.0.1:4317");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const start = addDays(miamiToday(), 10),
  end = addDays(start, 2);
const dates = "?start=" + start + "&end=" + end;
let checks = 0;
async function local(path, options) {
  const reply = await fetch(new URL(path, base), { redirect: "manual", ...options });
  assert.equal(reply.headers.get("x-robots-tag"), "noindex, nofollow", path);
  checks++;
  return reply;
}
async function page(path) {
  const response = await local(path);
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.match(html, /data-miami-mode="preview"/);
  return html;
}
assert.equal((await local("/admin/miami")).status, 404);
for (const method of ["GET", "PATCH", "POST"]) {
  const response = await local("/api/admin/miami", { method });
  assert.equal(response.status, 404);
  assert.match(response.headers.get("cache-control"), /no-store/);
}
const home = await page("/");
assert.match(home, /data-site-experience="astra"/);
assert.match(home, /Find cars/);
assert.match(home, /Preview signup/);
const legacy = await local("/marketplace" + dates + "&utm_source=instagram&email=hidden");
assert.equal(legacy.status, 307);
const redirect = new URL(legacy.headers.get("location"), base);
assert.equal(redirect.pathname, "/miami");
assert.deepEqual(Object.fromEntries(redirect.searchParams), { start, end, utm_source: "instagram" });
for (const interest of ["rent", "access"]) {
  const rental = await local(
    "/apply" + dates + "&interest=" + interest + "&utm_source=instagram&email=hidden",
  );
  assert.equal(rental.status, 307);
  assert.equal(new URL(rental.headers.get("location"), base).href, redirect.href);
}
const updates = await local("/apply?interest=waitlist");
assert.equal(updates.status, 307);
assert.equal(new URL(updates.headers.get("location"), base).hash, "#waitlist");
const community = await (await local("/apply?interest=drives")).text();
assert.match(community, /Explore Miami cars/);
assert.match(community, /Explore cars/);
assert.doesNotMatch(community, /Rent, first keys|The garage/);
const collection = await page("/miami" + dates);
const assisted = collection.includes("Concierge preview · No emails or bookings");
assert.match(collection, /role="search" aria-label="Search Miami cars"/);
assert.match(collection, /type="search" aria-label="Make, model or color"/);
assert.equal(collection.match(/aria-label="Save [^"]+ to My Garage"/g)?.length, 12);
assert.doesNotMatch(collection, /per day/i);
assert.match(await page("/miami" + dates + "&scenario=timeout"), /Try again/);
assert.match(await page("/miami" + dates + "&scenario=unavailable"), /No cars match/);
const removed = await page("/miami/mclaren-765lt" + dates + "&scenario=removed");
assert.match(removed, /no longer listed/);
assert.match(removed, /similar=1/);
const detail = await page("/miami/mclaren-765lt" + dates);
assert.match(detail, /Drive Exotiq Miami/);
const concierge = await page("/miami/concierge" + dates + "&rari=1");
const saved = await page("/miami/garage" + dates + "&share=mclaren-gt");
assert.match(saved, /Shared · Read only/);
assert.match(saved, /source=garage&amp;car=mclaren-gt/);
if (assisted) {
  assert.equal((await local("/api/miami/trip" + dates)).status, 404);
  const undated = await page("/miami");
  assert.match(undated, /Request a trip total/);
  assert.doesNotMatch(undated, /sample daily rate|Lowest daily rate/);
  for (const html of [home, collection, detail, concierge, saved, undated]) {
    assert.doesNotMatch(
      html,
      /Microphone off|Meet Rari|Continue to booking|Booking opens the live|href="https:\/\/book\.exotiq\.rent/,
    );
  }
} else assert.match(concierge, /Microphone off/);
for (const [slug, car] of [
  ["miami-beach", "ferrari-488-spider"],
  ["design-district", "bentley-continental-gt"],
  ["brickell", "rolls-royce-cullinan"],
]) {
  const body = await page("/miami/journal/" + slug + dates);
  assert.ok(body.includes("/miami/" + car + dates.replace("&", "&amp;")));
}
async function submit(kind, data, status = 201) {
  const reply = await local("/api/miami/" + kind, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  assert.equal(reply.status, status);
  assert.match(reply.headers.get("cache-control"), /no-store/);
  return reply.json();
}
const fixture = { start, end, requestId: randomUUID(), email: "demo@example.com" };
const inquiry = {
  ...fixture,
  name: "Preview",
  pickup: "Brickell",
  carId: "mclaren-gt",
  channel: "email",
  consent: true,
  flexible: true,
};
const receipt = await submit("inquiries", inquiry);
assert.equal(receipt.preview, true);
if (receipt.walkthrough) {
  assert.equal(assisted, true);
  assert.equal(receipt.walkthrough.item.id, inquiry.requestId);
  assert.equal(receipt.walkthrough.item.listing_slug, inquiry.carId);
  assert.match(receipt.walkthrough.staff.html, /href="#desk"/);
  const desk = await page("/miami/concierge?demo=desk");
  assert.match(desk, /Staff inbox/);
  assert.match(desk, /Avery Morgan/);
  assert.doesNotMatch(desk, /href="(mailto:|sms:|tel:)/);
}
await submit("inquiries", { ...inquiry, consent: false }, 400);
const garage = await submit("garage", {
  ...fixture,
  requestId: randomUUID(),
  carIds: ["mclaren-gt", "ferrari-488-spider"],
});
assert.equal(garage.preview, true);
const token = garage.previewLink.split("#garage=")[1];
assert.deepEqual(await submit("garage", { token }, 200), {
  carIds: ["mclaren-gt", "ferrari-488-spider"],
  start,
  end,
});
console.log(checks + " Miami preview HTTP checks passed.");
