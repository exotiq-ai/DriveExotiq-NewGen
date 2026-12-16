import { notFound } from "next/navigation";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { FloridaCollection } from "@/components/miami/FloridaCollection";
import { getMiamiMode, getPausedMarkets, miamiExperience } from "@/lib/miami/config";
import { collectionMetadata } from "@/lib/miami/discovery";
import { getTampaFleet } from "@/lib/miami/server/fleet";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return collectionMetadata("florida", getPausedMarkets());
}

export default async function FloridaPage() {
  const mode = getMiamiMode();
  if (mode === "off" || miamiExperience(mode).sample) notFound();
  return (
    <MiamiShell>
      <TampaResults />
    </MiamiShell>
  );
}

async function TampaResults() {
  return <FloridaCollection tampa={await getTampaFleet()} />;
}
