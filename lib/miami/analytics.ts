import { track } from "@/lib/analytics";

export function trackHeroSearch(city: "miami" | "tampa" | "florida" | "other", dated: boolean) {
  if (city === "miami") return trackMiami("search_submitted", { dated });
  const event = { tampa: "Tampa Marketplace", florida: "Florida Marketplace", other: "City Request" }[city];
  track(event, { action: "search_submitted", dated: dated ? "yes" : "no" });
}

type Action =
  | "search_submitted"
  | "zero_results"
  | "car_view"
  | "car_saved"
  | "car_removed"
  | "inquiry_submitted"
  | "shortlist_sent"
  | "shortlist_shared"
  | "rari_handoff"
  | "booking_handoff"
  | "story_opened";

export function trackMiami(
  action: Action,
  data: { car_id?: string; count?: number; dated?: boolean } = {},
) {
  track("Miami Marketplace", {
    action,
    // Keep inbound campaign attribution separate from the outgoing booking placement.
    ...(action === "booking_handoff" ? { outbound_campaign: "miami", outbound_content: "detail" } : {}),
    ...(data.car_id ? { car_id: data.car_id } : {}),
    ...(data.count !== undefined ? { count: data.count } : {}),
    ...(data.dated !== undefined ? { dated: data.dated ? "yes" : "no" } : {}),
  });
}
