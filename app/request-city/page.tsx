import { headers } from "next/headers";
import { Concierge } from "@/components/miami/Concierge";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { localDeskEnabled } from "@/lib/miami/config";
import { listingDetails, listingSlug } from "@/lib/miami/catalog";
import { getTampaFleet } from "@/lib/miami/server/fleet";

export const metadata = {
  title: "Request a city",
  description: "Ask the Drive Exotiq concierge to check rental options in your city.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = { searchParams: Promise<{ city?: string; listing?: string; topic?: string }> };

export default async function RequestCityPage({ searchParams }: Props) {
  const local = localDeskEnabled((await headers()).get("host"));
  const { city, listing, topic } = await searchParams;
  // A Tampa question stays a city request, never a Miami listing match.
  // Accept only a known Tampa vehicle. No free-form note comes from the URL.
  const vehicle = city === "tampa" && (topic === "deposit" || topic === "mileage") &&
    typeof listing === "string" && listing.length <= 80 && listingSlug.test(listing)
    ? (await getTampaFleet()).find((car) => car.slug === listing)
    : undefined;
  const selected = vehicle && {
    label: [vehicle.name, listingDetails(vehicle)].filter(Boolean).join(" · ").slice(0, 120),
    slug: vehicle.slug,
  };
  return (
    <MiamiShell>
      <Concierge cityRequest local={local} tampaListing={selected} />
    </MiamiShell>
  );
}
