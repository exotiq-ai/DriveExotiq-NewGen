import "./miami.css";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { heroLandscape, heroPortrait } from "@/lib/media";
import { homeInventory } from "@/lib/miami/merchandising";
import { getMiamiFleet } from "@/lib/miami/server/fleet";
import { getMiamiMode, getPausedCars, getPausedMarkets, miamiExperience } from "@/lib/miami/config";
import { miamiToday } from "@/lib/miami/dates";
import { MiamiProvider } from "./MiamiProvider";
import { MiamiHeader, MiamiFooter } from "./Navigation";

export async function MiamiShell({ children, home = false }: { children: ReactNode; home?: boolean }) {
  const mode = getMiamiMode();
  if (mode === "off") notFound();
  if (home) {
    const poster = { as: "image", type: "image/avif", imageSizes: "100vw", fetchPriority: "high" } as const;
    preload("/media/v3/hero-portrait-720.avif", {
      ...poster,
      media: "(max-width: 767px)",
      imageSrcSet: heroPortrait,
    });
    preload("/media/v3/hero-landscape-1920.avif", {
      ...poster,
      media: "(min-width: 768px)",
      imageSrcSet: heroLandscape,
    });
  }
  const cars = await getMiamiFleet();
  return (
    <div className="dx-market" data-miami-mode={mode}>
      <a className="dx-skip" href="#main-content">
        Skip to content
      </a>
      <MiamiProvider
        {...(home ? homeInventory(cars) : { cars })}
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
