import { headers } from "next/headers";
import { Concierge } from "@/components/miami/Concierge";
import { MiamiShell } from "@/components/miami/MiamiShell";
import { localDeskEnabled } from "@/lib/miami/config";

export const metadata = {
  title: "Request a city",
  description: "Ask the Drive Exotiq concierge to check rental options in your city.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function RequestCityPage() {
  const local = localDeskEnabled((await headers()).get("host"));
  return (
    <MiamiShell>
      <Concierge cityRequest local={local} />
    </MiamiShell>
  );
}
