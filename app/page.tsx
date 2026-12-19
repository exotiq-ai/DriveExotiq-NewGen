import type { Metadata } from "next";
import HomeExperience from "@/components/home/HomeExperience";
import { getMiamiMode } from "@/lib/miami/config";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { MiamiHome } from "@/components/miami/MiamiHome";
import { RentalSchema } from "@/components/miami/RentalDiscovery";
import { homeGraph } from "@/lib/miami/discovery";

const miami = getMiamiMode() !== "off";
const RENTAL_TITLE = "Luxury and exotic car rentals in Miami";
const DESCRIPTION = miami
  ? "Discover luxury and exotic car rentals in Miami. Compare daily rates, save favorites and continue to Exotiq to request a reservation."
  : "Good cars. Better company. Join the Drive Exotiq community for sunrise drives, stories from the road, and exotic car rentals coming soon at exotiq.rent.";
const social = miami
  ? { title: "Drive Exotiq — The car, the city, your moment.", description: DESCRIPTION }
  : { title: "Drive Exotiq — The road is calling.", description: DESCRIPTION };

export const metadata: Metadata = {
  title: miami ? RENTAL_TITLE : "Good Cars. Better Company.",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    ...social,
    url: "/",
    type: "website",
    images: [
      {
        url: "/media/v2/hero-og.jpg",
        width: 1200,
        height: 630,
        alt: "Gulf racing blue McLaren 720S in a dramatic architectural garage",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    ...social,
    images: ["/media/v2/hero-og.jpg"],
  },
};
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (miami) {
    await searchParams;
    return (
      <MiamiShell home>
        <RentalSchema data={homeGraph(RENTAL_TITLE, DESCRIPTION)} />
        <MiamiHome />
      </MiamiShell>
    );
  }
  return <HomeExperience />;
}
