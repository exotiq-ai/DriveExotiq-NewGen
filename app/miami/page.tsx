import { Collection } from "@/components/miami/Collection";

export const metadata = {
  title: "Miami luxury car collection",
  description:
    "Compare daily rates for Miami supercars, convertibles and luxury SUVs, then request a reservation on Exotiq.",
  alternates: { canonical: "/miami" },
};
export default function MiamiPage() {
  return <Collection />;
}
