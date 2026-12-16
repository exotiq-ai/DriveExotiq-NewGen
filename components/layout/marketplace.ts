import { getMiamiMode } from "@/lib/miami/config";

// In Miami, My Garage is the guest's shortlist, separate from the collection.
export function marketplaceLink() {
  return getMiamiMode() === "off"
    ? { label: "The garage", href: "/marketplace" }
    : { label: "Explore cars", href: "/miami" };
}
