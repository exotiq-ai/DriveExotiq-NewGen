import { useEffect, useRef } from "react";
import { track, whenAnalyticsReady } from "@/lib/analytics";

const events = {
  miami: "Miami Marketplace",
  florida: "Florida Marketplace",
  tampa: "Tampa Marketplace",
  other: "City Request",
} as const;

type Market = keyof typeof events;

export function trackHeroSearch(city: Exclude<Market, "tampa">, dated: boolean) {
  track(events[city], {
    action: "search_submitted", market: city, placement: city + "-hero", dated: dated ? "yes" : "no",
  });
}

// Only count a mounted detail page or opened pickup dialog, never grid renders
// or prefetches. Consent and SDK initialization can both happen after mount.
export function useCarView(
  market: "miami" | "tampa",
  placement: "miami-detail" | "florida-card",
  id: string,
  dated: boolean,
) {
  const viewed = useRef("");
  useEffect(() => {
    const key = market + "/" + id;
    if (!id || viewed.current === key) return;
    return whenAnalyticsReady(() => {
      viewed.current = key;
      track(placement === "florida-card" ? events.florida : events.miami, {
        action: "car_view", car_id: id, market, placement, dated: dated ? "yes" : "no",
      });
    });
  }, [market, placement, id, dated]);
}

export function trackCollection(
  collection: "miami" | "florida",
  market: Exclude<Market, "other">,
  count: number,
  dated: boolean,
  change: { filter: "make" | "body" | "city" | "search" | "reset" } | { sort: string },
) {
  const event = events[collection];
  const props = { market, placement: collection + "-collection", count, dated: dated ? "yes" : "no" };
  if ("sort" in change) {
    track(event, { ...props, action: "sort_changed", sort: change.sort || "featured" });
    return;
  }
  track(event, { ...props, action: "search_submitted", filter: change.filter });
  if (count === 0) track(event, { ...props, action: "zero_results", filter: change.filter });
}

export function trackDates(market: Market, dated: boolean) {
  track(events[market], { action: "dates_changed", market, dated: dated ? "yes" : "no" });
}

export function trackInquiry(cityRequest: boolean, dated: boolean, carId?: string) {
  const market = cityRequest ? "other" : "miami";
  track(events[market], {
    action: "inquiry_submitted", market, placement: cityRequest ? "request-city" : "miami-concierge",
    dated: dated ? "yes" : "no",
    ...(!cityRequest && carId ? { car_id: carId } : {}),
  });
}

type Action = "car_saved" | "car_removed" | "shortlist_sent" | "shortlist_shared" | "rari_handoff" | "story_opened";

export function trackMiami(action: Action, data: { car_id?: string; count?: number } = {}) {
  track(events.miami, { ...data, action, market: "miami" });
}
