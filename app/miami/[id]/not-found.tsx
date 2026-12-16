"use client";

import Link from "next/link";
import { useMiami } from "@/components/miami/MiamiProvider";

export default function MissingListing() {
  const { href } = useMiami();
  return (
    <section className="dx-wrap dx-section">
      <p className="dx-kicker">Drive Exotiq Miami</p>
      <h1 className="dx-title">
        This car is <em>unavailable.</em>
      </h1>
      <p className="dx-body">
        Browse the current collection or let our team find a similar car for your trip.
      </p>
      <div className="dx-actions">
        <Link className="dx-primary" href={href("/miami")}>
          Explore Miami
        </Link>
        <Link className="dx-pill" href={href("/miami/concierge", { source: "vehicle" })}>
          Ask the concierge
        </Link>
      </div>
    </section>
  );
}
