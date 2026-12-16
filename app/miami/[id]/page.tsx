import { notFound } from "next/navigation";
import { VehicleDetail } from "@/components/miami/VehicleDetail";
import { getVehicleDetail, getMiamiFleet } from "@/lib/miami/server/fleet";
import { getPausedCars } from "@/lib/miami/config";

type Props = { params: Promise<{ id: string }> };
async function vehicle({ params }: Props) {
  const { id } = await params;
  return (await getMiamiFleet()).find((c) => c.id === id);
}
export async function generateMetadata(props: Props) {
  const car = await vehicle(props);
  // Let the page render the local 404 so guests keep their trip dates.
  if (!car) return { title: "Car unavailable", robots: { index: false, follow: false } };
  const title = car.name + " in the Miami area";
  const description =
    "Explore the " +
    car.name +
    " in the Miami area with Drive Exotiq. Review pickup, pricing and reservation details on Exotiq.";
  const url = "/miami/" + car.id;
  const images = [car.image];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
    ...(getPausedCars().includes(car.id) && { robots: { index: false, follow: false } }),
  };
}
export default async function VehiclePage(props: Props) {
  const car = await vehicle(props);
  if (!car) notFound();
  return <VehicleDetail car={car} {...await getVehicleDetail(car)} />;
}
