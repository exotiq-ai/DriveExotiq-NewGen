import { Collection } from "@/components/miami/Collection";
import { CollectionGuide } from "@/components/miami/RentalDiscovery";
import { getPausedMarkets } from "@/lib/miami/config";
import { collectionMetadata } from "@/lib/miami/discovery";

export function generateMetadata() {
  return collectionMetadata("miami", getPausedMarkets());
}

export default async function MiamiPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string | string[]; end?: string | string[] }>;
}) {
  const { start, end } = await searchParams;
  return (
    <>
      <Collection />
      <CollectionGuide area="miami" dated={Boolean(start || end)} />
    </>
  );
}
