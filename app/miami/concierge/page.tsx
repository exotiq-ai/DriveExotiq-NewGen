import { Concierge } from "@/components/miami/Concierge";
import { headers } from "next/headers";
import { localDeskEnabled } from "@/lib/miami/config";
import { getMiamiFleet } from "@/lib/miami/server/fleet";
import { vehicleSnapshot } from "@/lib/miami/catalog";
import { exampleInquiry } from "@/lib/miami/server/walkthrough";
import { DeskWalkthrough } from "@/components/miami-desk/DeskWalkthrough";
export const metadata = {
  title: "Miami concierge",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function ConciergePage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const local = localDeskEnabled((await headers()).get("host"));
  if (local) {
    const { demo } = await searchParams;
    if (demo === "desk" || demo === "staff" || demo === "guest") {
      const car = (await getMiamiFleet()).find((c) => c.id === "ferrari-purosangue-2");
      const capture = exampleInquiry(vehicleSnapshot(car));
      return <DeskWalkthrough key={capture.item.id} initial={demo} capture={capture} />;
    }
  }
  return <Concierge local={local} />;
}
