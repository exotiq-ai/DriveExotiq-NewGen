import { Collection } from "@/components/miami/Collection";

export const metadata = {
  title: "Miami luxury car collection",
  description:
    "Explore Miami supercars, convertibles and luxury SUVs, or request a specific car through Drive Exotiq.",
  alternates: { canonical: "/miami" },
};
export default function MiamiPage() {
  return <Collection />;
}
