import "server-only";
import { liveMiamiIssues, parsePausedMarkets } from "./server/readiness.mjs";

export type MiamiMode = "off" | "preview" | "assisted" | "connected";
export type Market = "miami" | "tampa";

// A typo must not reopen a market. Keep the desk and general inquiries working
// even if the runtime differs from the deployment guard's validated settings.
export function getPausedMarkets(): Market[] {
  return parsePausedMarkets(process.env.MIAMI_PAUSED_MARKETS) ?? ["miami", "tampa"];
}

export function hasMiamiReads() {
  return Boolean(process.env.MIAMI_PUBLISHABLE_KEY?.trim());
}

// Preview can rehearse staff-led requests while keeping every write simulated.
// Production continues to use the explicit site mode alone.
export function miamiExperience(mode: MiamiMode) {
  const assisted = mode === "assisted" || (mode === "preview" && process.env.MIAMI_PREVIEW_ASSISTED === "1");
  const sample = mode === "preview" && !hasMiamiReads();
  const live =
    (mode === "preview" || mode === "connected") &&
    !assisted &&
    hasMiamiReads() &&
    !getPausedMarkets().includes("miami");
  return { assisted, live, sample };
}

export function localDeskEnabled(host: string | null) {
  if (
    process.env.MIAMI_LOCAL_WALKTHROUGH !== "1" ||
    process.env.NETLIFY ||
    process.env.NEXT_PUBLIC_FORM_MODE !== "preview" ||
    process.env.MIAMI_PREVIEW_ASSISTED !== "1" ||
    getMiamiMode() !== "preview" ||
    !host ||
    !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)
  )
    return false;
  return process.env.NEXT_PUBLIC_SITE_URL === "http://" + host;
}

// Both the site and the marketplace must explicitly opt in. Never allow the
// sample catalog to pose as live inventory on a production deploy.
export function getMiamiMode(): MiamiMode {
  const site = process.env.NEXT_PUBLIC_SITE_MODE;
  if (site === "preview" && process.env.MIAMI_MODE === "preview") return "preview";
  const mode = process.env.MIAMI_MODE;
  if (site === "production" && (mode === "assisted" || mode === "connected") && !liveMiamiIssues().length)
    return mode;
  return "off";
}

export function getPausedCars(): string[] {
  return (process.env.MIAMI_PAUSED_CARS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}
