import type { Market, MiamiMode } from "@/lib/miami/config";
import { activeMarkets, marketNames } from "@/lib/miami/discovery";

const SITE = "https://driveexotiq.com";

export function buildLlmsText(
  preview: boolean,
  formPreview = preview,
  mode: MiamiMode = "off",
  paused: readonly Market[] = [],
): string {
  const markets = activeMarkets(paused);
  const live = mode === "assisted" || mode === "connected";
  const formStatus = formPreview
    ? "Preview forms validate entries but do not save information or send messages."
    : live
      ? "Live forms save inquiries, Garage requests and separate signups for Miami updates."
      : "Live forms save driving-community applications, marketplace waitlist requests, and partnership inquiries before reporting success.";
  const booking = mode === "off"
    ? "Rentals are not available to book here."
    : mode === "preview"
      ? "Preview inquiries are simulated. If a live Exotiq link opens, stop before submitting anything."
      : markets.length
        ? `Explore rentals in ${marketNames(markets)}. Confirm availability and the full price on book.exotiq.rent before requesting a reservation. Concierge help is optional.`
        : "Bookings are temporarily paused. The Drive Exotiq concierge can still help with trip planning.";
  const collections: string[] = [];
  if (mode === "off") {
    collections.push(`- [The garage](${SITE}/marketplace) previews the upcoming exotiq.rent marketplace.`);
  } else {
    if (markets.includes("miami")) {
      const pricing = mode === "connected" ? "Check trip totals for your dates." : "Browse starting daily rates.";
      collections.push(`- [Miami collection](${SITE}/miami) · ${pricing}`);
    }
    if (live && markets.length) {
      collections.push(`- [Florida collection](${SITE}/florida) · Check pickup locations in ${marketNames(markets)}.`);
    }
  }

  return `# Drive Exotiq

> ${mode === "off" ? "Good cars. Better company. A driving community and the front door to the upcoming exotiq.rent marketplace." : "Luxury car rentals, local drives and stories from the road."}

${preview ? "This is an unindexed design preview. " : ""}${formStatus} ${booking}

Drive Exotiq brings together owners and enthusiasts for small sunrise drives and Cars & Coffee. The proposed rhythm is the last Sunday of the month. Confirmed dates, routes, and meet points are shared through invitations. The Denver-to-Miami journey is complete. Its roadbook uses verified endpoints and captioned archive photographs. Brand and event partnership inquiries have their own form.

## Public pages

- [Home](${SITE}/) · ${mode === "off" ? "The driving community and its current invitation" : "Trip planning and local drives"}
${collections.join("\n")}
- [The drives](${SITE}/drives) · Invitation process and frequently asked questions
- [The roadbook](${SITE}/tour) · Completed journey and driving archive
- [The journal](${SITE}/blog) · Original stories from the road
- [Request a drive invitation](${SITE}/apply?interest=drives)
- [Partnerships](${SITE}/sponsor) · Brand and event partnership inquiries
`;
}
