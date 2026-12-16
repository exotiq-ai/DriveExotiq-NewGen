import type { MouseEvent } from "react";
import { track } from "@/lib/analytics";
import { safeAnalyticsProps } from "@/lib/analytics-privacy";
import { analyticsPrivacyBlocked, productionAnalyticsOrigin } from "@/lib/analytics-runtime";
import { getConsentPreferences } from "@/lib/cookie-consent";
import type { MiamiMode } from "@/lib/miami/config";

const placements = {
  "miami-detail": { campaign: "miami", content: "detail", event: "Miami Marketplace" },
  "florida-card": { campaign: "florida", content: "card", event: "Florida Marketplace" },
  "tampa-hero": { campaign: "tampa", content: "hero", event: "Tampa Marketplace" },
} as const;
type Placement = keyof typeof placements;

// Start from the exact link built by Drive, never the browser's URL. Check consent
// when leaving Drive, including after a potentially slow calendar/price recheck.
export function handoffUrl(destination: string, mode: MiamiMode, placement: Placement, capture = track) {
  if (
    (mode !== "assisted" && mode !== "connected") ||
    typeof window === "undefined" ||
    !productionAnalyticsOrigin(window.location.origin) ||
    analyticsPrivacyBlocked(window.navigator) ||
    getConsentPreferences()?.analytics !== true
  )
    return destination;

  const url = new URL(destination);
  const [, team, slug] = url.pathname.split("/");
  if (url.origin !== "https://book.exotiq.rent" ||
    (team !== "miami" && team !== "exotics-by-the-bay") ||
    (placement === "tampa-hero" ? url.pathname !== "/exotics-by-the-bay" : !slug || url.pathname !== `/${team}/${slug}/book`) ||
    (placement === "miami-detail" && team !== "miami")) return destination;
  const { campaign, content, event } = placements[placement];
  url.searchParams.set("utm_source", "driveexotiq");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", campaign);
  url.searchParams.set("utm_content", content);

  // Resolve the car only against the correct catalog. Tampa's hero opens
  // a storefront and must never count as a click to book a specific car.
  const market = team === "miami" ? "miami" : "tampa";
  try {
    capture(event, safeAnalyticsProps({
      action: placement === "tampa-hero" ? "search_submitted" : "booking_handoff",
      placement,
      market,
      dated: url.searchParams.has("start") ? "yes" : "no",
      outbound_market: market,
      outbound_campaign: campaign,
      outbound_content: content,
      ...(placement !== "tampa-hero" && slug ? { car_id: slug } : {}),
    }));
  } catch {
    // A blocked analytics client must not interrupt a booking.
  }
  return url.href;
}

export function handoffLink(destination: string, mode: MiamiMode, placement: Placement) {
  function activate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === "auxclick" ? 1 : 0)) return;
    const link = event.currentTarget;
    const next = handoffUrl(destination, mode, placement);
    link.href = next;
    // Allow native navigation and opening a new tab, then restore the shareable
    // link unless a change of dates or car has already updated it.
    if (next !== destination)
      setTimeout(() => {
        if (link.href === next) link.href = destination;
      }, 0);
  }
  return { onClick: activate, onAuxClick: activate };
}
