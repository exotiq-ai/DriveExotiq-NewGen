"use client";

import Link from "next/link";
import { useMiami } from "@/components/miami/MiamiProvider";
import { formatDay } from "@/lib/miami/dates";

// An old link must never select another vehicle by name or repeat the raw URL.
export default function MissingListing() {
  const { cars, href, sample, start, end, pausedMarkets } = useMiami();
  const held = pausedMarkets?.includes("miami");
  const tampa = !sample && !pausedMarkets?.includes("tampa");
  return (
    <section className="dx-wrap dx-section">
      <p className="dx-kicker">Miami collection</p>
      <h1 className="dx-title">
        {held
          ? "Miami bookings are paused."
          : cars.length
            ? "This car is no longer listed."
            : "We couldn’t load this car."}
      </h1>
      <p className="dx-body">
        {start && end && <>Your dates are still selected for {formatDay(start)} – {formatDay(end)}. </>}
        Our concierge can help you find another option.
      </p>
      <div className="dx-actions">
        {!held && (
          <Link href={href("/miami")} className="dx-primary">
            Browse Miami cars
          </Link>
        )}
        <Link href={href("/miami/concierge", { source: "vehicle" })} className={held ? "dx-primary" : "dx-pill"}>
          Ask the concierge
        </Link>
        {tampa && (
          <Link href={href("/florida")} className="dx-textlink">
            {held ? "Browse Tampa cars" : "Explore Florida"}
          </Link>
        )}
      </div>
    </section>
  );
}
