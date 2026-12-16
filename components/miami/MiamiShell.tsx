import "./miami.css";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getMiamiFleet } from "@/lib/miami/server/fleet";
import { getMiamiMode, getPausedCars, getPausedMarkets, miamiExperience } from "@/lib/miami/config";
import { miamiToday } from "@/lib/miami/dates";
import { MiamiProvider } from "./MiamiProvider";
import { MiamiHeader, MiamiFooter } from "./Navigation";

export async function MiamiShell({ children }: { children: ReactNode }) {
  const mode = getMiamiMode();
  if (mode === "off") notFound();
  const cars = await getMiamiFleet();
  return (
    <div className="dx-market" data-miami-mode={mode}>
      <a className="dx-skip" href="#main-content">
        Skip to content
      </a>
      <MiamiProvider
        cars={cars}
        {...miamiExperience(mode)}
        mode={mode}
        paused={getPausedCars()}
        pausedMarkets={getPausedMarkets()}
        today={miamiToday()}
      >
        <MiamiHeader />
        <main id="main-content" data-site-experience="astra">
          {children}
        </main>
        <MiamiFooter />
      </MiamiProvider>
    </div>
  );
}
