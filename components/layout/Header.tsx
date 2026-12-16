import { marketplaceLink } from "@/components/layout/marketplace";
import SiteHeader from "@/components/layout/SiteHeader";

export default function Header() {
  return <SiteHeader marketplace={marketplaceLink()} />;
}
