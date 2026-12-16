import { notFound } from "next/navigation";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { FloridaCollection } from "@/components/miami/FloridaCollection";
import { getMiamiMode, miamiExperience } from "@/lib/miami/config";
import { getTampaFleet } from "@/lib/miami/server/fleet";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Florida car rentals · Miami and Tampa",
  description: "Compare luxury rental cars by pickup city in Miami and Tampa, Florida.",
  alternates: { canonical: "/florida" },
};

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
