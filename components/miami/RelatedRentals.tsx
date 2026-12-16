"use client";

import Link from "next/link";
import { listingDetails, type MiamiCar } from "@/lib/miami/catalog";
import { startingRate } from "@/lib/miami/quotes";
import { relatedRentals } from "@/lib/miami/related-rentals";
import { useMiami } from "./MiamiProvider";
import styles from "./RelatedRentals.module.css";

export function RelatedRentals({ car }: { car: MiamiCar }) {
  const search = useMiami();
  const related = relatedRentals(car, search);
  if (!related.length) return null;
  return (
    <nav className={styles.more} aria-labelledby="more-rentals">
      <h2 className="dx-kicker" id="more-rentals">More in the Miami collection</h2>
      <div>
        {related.map((rental) => (
          <Link key={rental.id} prefetch={false} href={search.href("/miami/" + rental.id)}>
            <strong>{rental.name}</strong>
            <span>{[listingDetails(rental), startingRate(rental) || "Price on request"].filter(Boolean).join(" · ")}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
