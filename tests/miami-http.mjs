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
const htmlDates = dates.replace("&", "&amp;");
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
assert.match(home, /Find rental cars/);
assert.match(home, /Explore Miami rentals/);
// An early selection before hydration could leave the link pointing at Miami.
assert.match(home, /<select[^>]*aria-label="Pickup location"[^>]*disabled/);
assert.match(home, /value="other"/);
const cityRequest = await page("/request-city" + dates + "&car=ferrari-purosangue-2&source=vehicle");
assert.match(cityRequest, /aria-label="City request"/);
assert.match(cityRequest, /City and state or country/);
assert.doesNotMatch(cityRequest, /value="Ferrari Purosangue"|<option value="Miami Beach"/);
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
const hosted = collection.includes("Team preview · Booking opens the live Exotiq site");
const assisted = hosted || (collection.includes("Sample collection") && !home.includes("Meet Rari"));
if (hosted) {
  assert.doesNotMatch(collection, /View all Florida/);
  const florida = await page("/florida" + dates);
  assert.match(florida, /Filter by pickup city/);
  assert.ok(florida.includes('href="/request-city' + htmlDates + '"'));
  for (const market of ["Miami", "Tampa"]) {
    const card = florida.split('data-market="' + market + '"')[1]?.split("</span>")[0] ?? "";
    assert.ok(card.includes(market + " area pickup") || /Pickup in [^<]+, FL/.test(card), market);
  }
  assert.doesNotMatch(florida, /href="https:\/\/book\.exotiq\.rent/);
}
assert.match(collection, /role="search" aria-label="Search Miami cars"/);
assert.match(collection, /type="search" aria-label="Make, model or color"/);
assert.match(collection, /<select[^>]*aria-label="Make"/);
assert.equal(collection.match(/aria-label="Save [^"]+ to My Garage"/g)?.length, 12);
assert.doesNotMatch(collection, /From \$0\/day/i);
assert.match(await page("/miami" + dates + "&scenario=timeout"), /Try again/);
assert.match(await page("/miami" + dates + "&scenario=unavailable"), /No cars match/);
const removed = await page("/miami/mclaren-765lt" + dates + "&scenario=removed");
assert.match(removed, /no longer listed/);
assert.match(removed, /similar=1/);
// Next sends a 404 shell before hydrating the segment's recovery links.
// The browser rehearsal checks the dated links and absence of a booking CTA.
const retired = await local("/miami/retired-listing-qa" + dates + "&car=mclaren-765lt");
const recovery = await retired.text();
assert.equal(retired.status, 404);
assert.match(recovery, /name="robots" content="noindex/);
assert.doesNotMatch(recovery, /href="https:\/\/book\.exotiq\.rent/);
const detail = await page("/miami/mclaren-765lt" + dates);
assert.match(detail, /Drive Exotiq Miami/);
if (hosted) {
  for (const [city, slug] of [["miami", "mclaren-artura"], ["tampa", "2021-lamborghini-urus-2"]]) {
    const response = await local("/api/miami/pickup?city=" + city + "&car=" + slug);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const { pickup, missing } = await response.json();
    assert.ok(!missing && pickup?.city && pickup.state === "FL");
    if (city === "miami") {
      const body = await page("/miami/" + slug + dates + "&city=tampa&pickup=Override");
      assert.ok(body.includes("Pickup in " + pickup.city + ", " + pickup.state));
      assert.ok(!body.includes("Pickup in Override"));
    }
  }
  assert.equal((await local("/api/miami/pickup?city=ark&car=mclaren-gt")).status, 400);
}
const concierge = await page("/miami/concierge" + dates + "&rari=1");
const saved = await page("/miami/garage" + dates + "&share=mclaren-gt");
assert.match(saved, /Shared · Read only/);
assert.match(saved, /source=garage&amp;car=mclaren-gt/);
if (assisted) {
  assert.equal((await local("/api/miami/trip" + dates)).status, 404);
  const undated = await page("/miami");
  assert.match(undated, /From \$[\d,]+\/day/);
  assert.match(undated, /Lowest daily rate/);
  if (hosted) {
    assert.match(collection, /From \$[\d,]+\/day/);
    assert.match(detail, /Continue to booking/);
    assert.ok(
      detail.includes(
        'href="https://book.exotiq.rent/miami/mclaren-765lt/book' + dates.replace("&", "&amp;") + '"',
      ),
    );
    assert.match(detail, /Ask about this car/);
  } else assert.doesNotMatch(detail, /href="https:\/\/book\.exotiq\.rent/);
  for (const html of [home, collection, detail, concierge, saved, undated]) {
    assert.doesNotMatch(html, /Microphone off|Meet Rari/);
  }
} else assert.match(concierge, /Microphone off/);
for (const [slug, car] of [
  ["miami-beach", "mclaren-570s-spider"],
  ["design-district", "rolls-royce-dawn"],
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
