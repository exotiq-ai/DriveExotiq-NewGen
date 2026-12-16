# Drive Exotiq Miami marketplace

Drive Exotiq Miami (`miami`) supplies Miami listings. Tampa uses `exotics-by-the-bay`. ARK remains separate. Never transplant an ARK listing slug to the Miami catalog. Drive handles discovery, dates, the Garage and concierge help. [The hosted booking app](https://book.exotiq.rent/miami) handles pickup times, booking requests, approval, identity and payment.

## Pickup location

Miami is the default. In the homepage search, selecting **Tampa, FL** and **Find cars** opens [Exotiq’s Tampa storefront](https://book.exotiq.rent/exotics-by-the-bay). That storefront supplies the fleet, calendar, rates and booking flow. Only a valid pair of `start` and `end` dates travels with the guest. Without dates, the guest can browse the full Tampa fleet. The Miami collection and Garage stay scoped to Miami.

**Florida · All cars** opens `/florida` with dates. The list combines published cars from the Miami and Tampa markets. Miami and Florida cards show the exact pickup when the fleet supplies valid `pickup_city` and `pickup_state`. Otherwise they show the broader area. The selected car is checked separately for its current pickup and publication status. A Miami-area car may be in Aventura or Miami Beach. Delivery elsewhere requires separate confirmation. When a feed fails, show the remaining city and identify the missing one. Only Exotiq confirms availability and the final price.

For an exact-car inquiry, the server rechecks the listing and saves the resolved pickup separately from the guest’s preference. A withdrawn listing requires a different selection or permission to source an alternative. If pickup cannot be verified, staff must check it with the operator. [Market holds](operations.md#hold-a-market) remove the affected booking paths from new Drive visits without interrupting general inquiries.

**Other city** opens `/request-city` with dates. Check the requested city, rental dates, vehicle preference, pickup or delivery request and reply method in the Drive Exotiq inbox. For demand reports use `payload.source = 'city-request'` and `payload.requestedCity`. The internal Miami queue identifies the team handling intake. It does not indicate where the guest needs a car. A city request has no supplier or listing, makes no booking, and does not enroll the guest in marketing. Check availability with partners without passing along guest contact details.

In the team preview the Tampa storefront opens in a new tab. This is a live destination. Stop at the first booking screen. Switching back to Miami on Drive retains the dates. The offline sample preview stays disconnected.

## Local concierge rehearsal

With Node 22, run `npm ci` in the website directory and start `npm run dev:concierge`. Open [the Miami collection](http://127.0.0.1:4318/miami) using the exact loopback address. The walkthrough is available only on the configured local host. Drive calendar reads and email delivery stay off. **Continue to booking** on a real listing opens live Exotiq. Stop on the first screen without entering details or submitting a request.

To use the public Miami fleet, set the renter project’s public read key as `MIAMI_PUBLISHABLE_KEY` in the server environment before startup. The collection showed 215 cars on December 16, 2026. The count changes with inventory. Without the key, the preview labels its 27 sample cars. No private intake credentials are needed.

1. Search for **Purosangue**, select a color and choose **Ask about this car** for optional help.
2. Choose **Fill sample details** to try a hotel delivery with a fictional guest. Check the dates and contact permission, then select **Preview inquiry**.
3. Select **See what the team receives** to open the matching alert. [Rehearse the Drive Exotiq workflow](operations.md#staff-rehearsal) with that same inquiry.

With the rehearsal running and Playwright Chromium installed, run `npm run test:concierge` in a second terminal. It checks every catalog link for uniqueness, then rehearses the three reply channels with fictional guests. The browser blocks external requests and substitutes images during this automated check. Inspect photos separately.

## Run the preview

For the standard guest preview, run `npm run dev:miami` on port 4317. With the public read key, this preview can show current trip totals and open live booking links. Keep private intake credentials separate.

Search for Purosangue and pick a color. Check the dates and listing on the inquiry. Go back with the collection link and check the same results. Try a custom search with no match. Select hotel delivery and check the receipt for the preference, dates, requested delivery and no charge. A guest who chooses “Find a similar car” can review or clear that option before sending.

For an optimized local build, use the same settings at build and runtime. To preview the assisted guest experience with direct booking links and no Drive calendar reads, export `MIAMI_PREVIEW_ASSISTED=1` before both commands. The local inbox walkthrough uses the dedicated rehearsal above.

```sh
export MIAMI_MODE=preview NEXT_PUBLIC_SITE_MODE=preview NEXT_PUBLIC_FORM_MODE=preview
export NEXT_PUBLIC_SITE_URL=http://127.0.0.1:4317
npm run build
npm run start -- --hostname 127.0.0.1 --port 4317
```

Preview email and concierge forms simulate submissions. When enabled, booking links open the **live** renter site. Stop at the first booking screen when testing against public inventory. Use an isolated payment test environment to practice booking submission, approval, payment, cancellation and refunds.

## Walk the customer journey

1. [Find cars](http://127.0.0.1:4317/) shows the published collection. Show **From $X/day** where a positive daily rate is published. Leave missing or zero rates out. Only Exotiq or a validated live quote can supply a trip total.

   **Continue to booking** opens `https://book.exotiq.rent/miami/{slug}/book` for the exact eligible car. Samples, missing rates and known unavailable cars must never open booking. Append `?start=YYYY-MM-DD&end=YYYY-MM-DD` only for a valid pair. Otherwise select dates on Exotiq. Opening the link makes no reservation and sends no Drive email. An actual submission can hold a car and trigger messages. **Stop at the first live booking screen.**
2. [Search January 15–17, 2027](http://127.0.0.1:4317/miami?start=2027-01-15&end=2027-01-17) or choose future dates. Scroll past the first 12 cars in Miami and Florida. Check that more cars appear automatically, filters reset the list, and browser Back from a Miami detail page restores your place. Use My Garage to compare and share. Public links contain listing IDs and dates. Each share or email contains up to 24 cars from the selected page.
3. [Open the McLaren](http://127.0.0.1:4317/miami/mclaren-765lt?start=2027-01-15&end=2027-01-17). Compare the listing, dates and any verified live quote with [the hosted booking step](https://book.exotiq.rent/miami/mclaren-765lt/book?start=2027-01-15&end=2027-01-17). Check a repeated model such as `ferrari-purosangue-2` to ensure the listing suffix survives.
4. In the live quote preview, test [unavailable](http://127.0.0.1:4317/miami?start=2027-01-15&end=2027-01-17&scenario=unavailable), [timeout](http://127.0.0.1:4317/miami?start=2027-01-15&end=2027-01-17&scenario=timeout) and [paused](http://127.0.0.1:4317/miami/mclaren-765lt?scenario=removed) in preview. For price changes, intercept only the local trip request ending in `&recheck=1` and return an alternate integer `cents` value. The guest should stay on Drive until accepting the revised price. A 409 with `unavailable: true` should offer alternatives.
5. Run `npm run test:miami` and `npm run test:http -- http://127.0.0.1:4317` against the local preview. Run `npm test`, `npm run typecheck` and `npm run lint` with normal project defaults.

## Data and safeguards

- [Fleet reads](../../lib/miami/server/fleet.ts) cache `public_team_fleet` for three minutes per market. Miami details get pickup and gallery together from an uncached `public_vehicle_by_slug`. The [pickup endpoint](../../app/api/miami/pickup/route.ts) checks a selected car against its own catalog, verifies both team and slug, and returns only public pickup city, state and listing status. A missing listing loses its booking link. Unknown location shows an area and asks for confirmation. Photos must be public vehicle images. Missing covers stay out of the collection. A configured outage offers concierge help. No sample data replaces an unavailable feed.
- The operator and listing slug together identify a selectable vehicle. Never replace an old ARK listing based only on a model match. Its old local Garage data stays separate. Legacy links with no match can return to the collection or request help. Confirm slug stability and any exact legacy mapping with the rental team.
- With live quotes enabled, [the trip route](../../app/api/miami/trip/route.ts) checks `public_fleet_busy` for the full date range, including return day. Minimum rental lengths are enforced. Only cards near the viewport request `public_vehicle_quote`. The default initial price matches checkout's explicit exclusion of optional protection. No selection or waiver is sent to checkout. Validate USD, charged days and integer `grand_total_cents`. Never calculate totals from a day rate. Dates, quotes and availability reads are uncached.
- With live quotes enabled, dated continuation checks the calendar and amount again before opening `https://book.exotiq.rent/miami/{vehicle_slug}/book?start=YYYY-MM-DD&end=YYYY-MM-DD`. The current consent choice is read after that check.

## Booking attribution

[Outbound links](../../lib/miami/handoff.ts) are clean when rendered or copied. In assisted and connected mode, a click from either production Drive domain adds `utm_source=driveexotiq` and `utm_medium=referral` plus the two labels below only with analytics consent. Global Privacy Control and Do Not Track suppress attribution. Previews stay untagged. Never forward incoming tags, visitor IDs, guest details, pickup notes or Garage tokens. The destination and any valid dates are independent of consent.

| Destination reached from Drive | utm_campaign | utm_content | Drive action |
| --- | --- | --- | --- |
| Miami car detail | miami | detail | booking_handoff |
| Florida pickup review directly to either operator | florida | card | booking_handoff |
| Tampa homepage search to the operator storefront | tampa | hero | search_submitted |

Each event carries the outbound market separately from the campaign and placement. A Florida guest who continues through Miami detail for a live quote leaves Drive from that detail page. Rent and Command Center handle their own first-touch attribution and booking events. A click alone cannot prove a submitted reservation.
- Category filters use supplied body styles when available, with editorial model groupings as fallback. Check body types, colors and covers before featuring cars in campaigns.

## Release modes

| Setting | Guest behavior |
| --- | --- |
| Off or unset | Original Astra and waitlist. Miami routes closed. |
| Preview | Requires preview site mode. Simulated intake. Optional public inventory and real booking links. |
| Assisted | Direct booking links on real listings, published starting rates, optional concierge follow-up. Exotiq checks calendars and totals. A production build needs the public catalog key. A feed outage leaves custom requests available. |
| Connected | Live intake, public catalog, trip totals and hosted booking. Requires the public key plus all assisted settings. |

Use lowercase values for `MIAMI_MODE`. Both production modes require [the staff and provider settings](operations.md). Set `MIAMI_PAUSED_CARS` to comma-separated Miami listing slugs to withhold cars. Keep build and runtime settings aligned. Rebuild to switch modes. If only Drive quotes fail, switch to assisted mode after checking Exotiq booking and staff coverage. Both modes link to hosted booking. If hosted booking fails, pause affected listings or switch Miami off and rebuild. Continue working existing requests. Turning Miami off also closes Garage link redemption.
