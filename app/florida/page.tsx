import { notFound } from "next/navigation";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { FloridaCollection } from "@/components/miami/FloridaCollection";
import { CollectionGuide } from "@/components/miami/RentalDiscovery";
import { getMiamiMode, getPausedMarkets, miamiExperience } from "@/lib/miami/config";
import { collectionMetadata } from "@/lib/miami/discovery";
import { getTampaFleet } from "@/lib/miami/server/fleet";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return collectionMetadata("florida", getPausedMarkets());
}

export default async function FloridaPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string | string[]; end?: string | string[] }>;
}) {
  const mode = getMiamiMode();
  if (mode === "off" || miamiExperience(mode).sample) notFound();
  // Start the independent Tampa feed while the shell loads Miami.
  const tampa = getTampaFleet();
  const { start, end } = await searchParams;
  return (
    <MiamiShell>
      <TampaResults fleet={tampa} dated={Boolean(start || end)} />
    </MiamiShell>
  );
}

async function TampaResults({ fleet, dated }: { fleet: ReturnType<typeof getTampaFleet>; dated: boolean }) {
  const tampa = await fleet;
  return (
    <>
      <FloridaCollection tampa={tampa} />
      <CollectionGuide area="florida" tampa={tampa} dated={dated} />
    </>
  );
}
