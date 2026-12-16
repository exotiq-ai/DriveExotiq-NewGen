import { notFound } from "next/navigation";
import { VehicleDetail } from "@/components/miami/VehicleDetail";
import { RentalSchema } from "@/components/miami/RentalDiscovery";
import { getVehicleDetail, getMiamiFleet } from "@/lib/miami/server/fleet";
import { getPausedCars } from "@/lib/miami/config";
import { listingReference, publicMetadata, rentalGraph, rentalPage } from "@/lib/miami/discovery";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ start?: string | string[]; end?: string | string[] }>;
};

async function vehicle({ params }: Props) {
  const { id } = await params;
  const fleet = await getMiamiFleet();
  const car = fleet.find((c) => c.id === id);
  if (!car) return null;
  const detail = await getVehicleDetail(car);
  return { car, detail, reference: listingReference(car, fleet), removed: detail.missing || getPausedCars().includes(id) };
}

export async function generateMetadata(props: Props) {
  const listing = await vehicle(props);
  // Let the page render the local 404 so guests keep their trip dates.
  if (!listing || listing.removed)
    return { title: "Car unavailable", robots: { index: false, follow: false } };
  return publicMetadata(rentalPage(listing.car, listing.detail.pickup, listing.reference));
}

export default async function VehiclePage(props: Props) {
  const listing = await vehicle(props);
  if (!listing) notFound();
  const { car, detail, reference, removed } = listing;
  const { start, end } = await props.searchParams;
  return (
    <>
      {!removed && (
        <RentalSchema data={rentalGraph(car, detail.photos, detail.pickup, Boolean(start || end), reference)} />
      )}
      <VehicleDetail car={car} reference={reference} {...detail} />
    </>
  );
}
