// GET-only checks on a locked production candidate, before publication.
// Never follow redirects or submit forms with live provider credentials.
import assert from "node:assert/strict";
import { register } from "node:module";
register("./preview-loader.mjs", import.meta.url);
const { miamiToday, addDays } = await import("@/lib/miami/dates");
const { validPickup } = await import("@/lib/miami/pickup");

const base = new URL(process.argv[2]);
const hosted = /^https:\/\/[0-9a-f]{24}--driveexotiq-newgen\.netlify\.app$/;
assert.ok(
  (hosted.test(base.origin) || /^http:\/\/127\.0\.0\.1:\d+$/.test(base.origin)) &&
    base.href === base.origin + "/",
  "Use the Drive production project's immutable deploy URL or a local candidate",
);

async function read(path, status = 200) {
  const url = new URL(path, base);
  assert.equal(url.origin, base.origin);
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, status, path);
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/i, path + " must be unindexed");
  return response;
}

async function page(path) {
  const html = await (await read(path)).text();
  assert.match(html, /data-site-experience="astra"/, path);
  assert.match(html, /data-miami-mode="assisted"/, path);
  assert.doesNotMatch(html, /Meet Rari|Preview inquiry|From \$0\/day/);
  return html.replaceAll("<!-- -->", "");
}

// Check the destination without following it. A redirect or a copied guest
// parameter on a real candidate must fail this check before any navigation.
function booking(html, expected) {
  const links = [...html.matchAll(/href="(https:\/\/book\.exotiq\.rent\/[^"]*)"/g)];
  assert.deepEqual(links.map((m) => m[1].replaceAll("&amp;", "&")), [expected]);
}

async function pickup(market, slug) {
  const response = await read("/api/miami/pickup?" + new URLSearchParams({ city: market, car: slug }));
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const data = await response.json();
  assert.ok(data.missing === false && validPickup(data.pickup), "Check the selected car's pickup");
  return data.pickup.city + ", " + data.pickup.state;
}

const start = addDays(miamiToday(), 14);
const dates = "?start=" + start + "&end=" + addDays(start, 3);
const noise = "&utm_campaign=untrusted&pickup_city=Override";
const rent = "https://book.exotiq.rent";
const home = await page("/");
assert.match(home, /Find rental cars/);
assert.match(home, /Explore Miami rentals/);
assert.match(home, /rel="canonical" href="https:\/\/driveexotiq\.com\/?"/);
assert.match(home, /Sign me up/);
const redirect = await read("/marketplace" + dates, 307);
const destination = new URL(redirect.headers.get("location"), base);
assert.equal(destination.pathname + destination.search, "/miami" + dates);
booking(await page("/" + dates + "&city=tampa" + noise), rent + "/exotics-by-the-bay" + dates);
const florida = await page("/florida" + dates);
assert.match(florida, /data-market="Tampa"/);
assert.match(florida, /data-market="Miami"/);
assert.doesNotMatch(florida, /href="https:\/\/book\.exotiq\.rent/);
assert.ok(florida.includes('href="/request-city' + dates.replace("&", "&amp;") + '"'));
const other = await page("/request-city" + dates + "&car=ignored");
assert.match(other, /City and state or country/);
assert.doesNotMatch(other, /href="https:\/\/book\.exotiq\.rent/);
const collection = await page("/miami");
assert.doesNotMatch(collection, /View all Florida/);
assert.match(collection, /<select[^>]*aria-label="Make"/);
assert.match(collection, /From \$[\d,]+\/day/);
const cards = collection.split('id="collection-cars"')[1]?.split("</article>")[0];
const listing = cards?.match(/href="\/miami\/([a-z0-9-]+)"/)?.[1];
assert.ok(listing, "The candidate must have a selectable car from the Miami feed");
const vehicle = await page("/miami/" + listing);
assert.match(vehicle, /From \$[\d,]+\/day/);
booking(vehicle, rent + "/miami/" + listing + "/book");
assert.match(vehicle, /Continue to booking/);
assert.ok(vehicle.includes("car=" + listing), "Concierge link lost the exact listing");
assert.match(
  await page("/miami/concierge?car=" + listing + "&source=vehicle"),
  /Send inquiry|Add trip dates/,
);
await page("/miami/garage");
// Public canaries are configurable when an operator renames or retires one.
const numbered = process.env.CHECK_MIAMI_SLUG || "ferrari-purosangue-2";
const tampa = process.env.CHECK_TAMPA_SLUG || "2021-lamborghini-urus-2";
assert.match(numbered, /^[a-z0-9]+(?:-[a-z0-9]+)*-\d+$/);
assert.match(tampa, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const dated = await page("/miami/" + numbered + dates + noise);
booking(dated, rent + "/miami/" + numbered + "/book" + dates);
assert.ok(dated.includes("Pickup in " + (await pickup("miami", numbered))));
assert.ok(!dated.includes("Pickup in Override"));
assert.match(dated, /From \$[\d,]+\/day/);
const bay = await pickup("tampa", tampa);
await read("/api/miami/pickup?city=ark&car=" + numbered, 400);
await read("/admin/miami", 404);
await read("/api/admin/miami", 404);
await read("/api/miami/trip", 404);
const count = collection.match(/role="status">(\d+) cars?\b/);
assert.ok(count && Number(count[1]) > 0, "Check the collection count against the current feed");
const statewide = florida.match(/role="status">(\d+) cars?\b/);
assert.ok(statewide && Number(statewide[1]) > Number(count[1]), "Check both fleets in Florida");
console.log("Assisted candidate passed.", count[1], "Miami listings.", statewide[1],
  "Florida listings for the selected dates. Tampa pickup", bay);
