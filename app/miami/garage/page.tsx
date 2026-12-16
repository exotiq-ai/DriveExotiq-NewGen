import { Garage } from "@/components/miami/Garage";
export const metadata = {
  title: "My Garage",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function GaragePage() {
  return <Garage />;
}
