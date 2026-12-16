import type { Metadata } from "next";
import HomeExperience from "@/components/home/HomeExperience";
import { getMiamiMode } from "@/lib/miami/config";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { MiamiHome } from "@/components/miami/MiamiHome";

const miami = getMiamiMode() !== "off";
const DESCRIPTION = miami
  ? "Discover luxury and exotic car rentals in Miami. Explore the collection, save favorites and request your full trip price with Drive Exotiq."
  : "Good cars. Better company. Join the Drive Exotiq community for sunrise drives, stories from the road, and exotic car rentals coming soon at exotiq.rent.";
export const metadata: Metadata = {
  title: miami ? "Luxury and exotic car rentals in Miami" : "Good Cars. Better Company.",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: "Drive Exotiq — The road is calling.",
    description: DESCRIPTION,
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
    title: "Drive Exotiq — The road is calling.",
    description: DESCRIPTION,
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
      <MiamiShell>
        <MiamiHome />
      </MiamiShell>
    );
  }
  return <HomeExperience />;
}
