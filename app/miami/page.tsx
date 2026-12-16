import { Collection } from "@/components/miami/Collection";
import { getPausedMarkets } from "@/lib/miami/config";
import { collectionMetadata } from "@/lib/miami/discovery";

export function generateMetadata() {
  return collectionMetadata("miami", getPausedMarkets());
}

export default function MiamiPage() {
  return <Collection />;
}
