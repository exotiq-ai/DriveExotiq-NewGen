// GET-only checks on a locked production candidate, before publication.
// Never follow redirects or submit forms with live provider credentials.
import assert from "node:assert/strict";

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
  return html;
}

const home = await page("/");
assert.match(home, /Find cars/);
assert.match(home, /rel="canonical" href="https:\/\/driveexotiq\.com\/?"/);
assert.match(home, /Sign me up/);
const redirect = await read("/marketplace", 307);
assert.equal(new URL(redirect.headers.get("location"), base).pathname, "/miami");
const collection = await page("/miami");
assert.match(collection, /From \$[\d,]+\/day/);
const cards = collection.split('id="collection-cars"')[1]?.split("</article>")[0];
const listing = cards?.match(/href="\/miami\/([a-z0-9-]+)"/)?.[1];
assert.ok(listing, "The candidate must have a selectable car from the Miami feed");
const vehicle = await page("/miami/" + listing);
assert.match(vehicle, /From \$[\d,]+\/day/);
assert.ok(vehicle.includes('href="https://book.exotiq.rent/miami/' + listing + '/book"'));
assert.match(vehicle, /Continue to booking/);
assert.ok(vehicle.includes("car=" + listing), "Concierge link lost the exact listing");
assert.match(
  await page("/miami/concierge?car=" + listing + "&source=vehicle"),
  /Send inquiry|Add trip dates/,
);
await page("/miami/garage");
await read("/admin/miami", 404);
await read("/api/admin/miami", 404);
await read("/api/miami/trip", 404);
const count = collection.replaceAll("<!-- -->", "").match(/role="status">(\d+) cars? ·/);
assert.ok(count && Number(count[1]) > 0, "Check the collection count against the current feed");
console.log("Assisted candidate passed.", count[1], "Miami listings. First listing", listing);
