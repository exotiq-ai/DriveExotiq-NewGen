"use client";

import Link from "next/link";
import type { Mileage } from "@/lib/miami/pickup";
import { LinkArrow } from "./ActionFeedback";
import { useMiami } from "./MiamiProvider";
import styles from "./Collection.module.css";

const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Props = { market: "miami" | "tampa"; slug: string; mileage?: Mileage };

// The public rental price contains no pickup deposit amount. Send the exact
// listing to a separate inquiry, never a guessed amount or an inferred waiver.
export function RentalTerms({ market, slug, mileage }: Props) {
  const { href } = useMiami();
  const ask = (topic: "deposit" | "mileage") =>
    market === "miami"
      ? href("/miami/concierge", { car: slug, source: "vehicle", topic, scenario: "" })
      : href("/request-city", { city: "tampa", listing: slug, topic, scenario: "" });
  const { milesPerDay, extraMileCents } = mileage ?? {};

  return (
    <dl className={styles.terms}>
      <div>
        <dt>Mileage</dt>
        <dd>
          {milesPerDay && <span>{milesPerDay} {milesPerDay === 1 ? "mile" : "miles"} per day included</span>}
          {extraMileCents && <span>{price.format(extraMileCents / 100)} per extra mile</span>}
          {(!milesPerDay || !extraMileCents) && (
            <Link href={ask("mileage")} prefetch={false} className="dx-textlink">
              Ask about mileage <LinkArrow />
            </Link>
          )}
        </dd>
      </div>
      <div className={styles.deposit}>
        <dt>Pickup deposit <small>Separate from the rate</small></dt>
        <dd>
          <Link href={ask("deposit")} prefetch={false} className="dx-textlink" aria-label="Ask for the amount of the pickup deposit">
            Ask for the amount <LinkArrow />
          </Link>
        </dd>
      </div>
    </dl>
  );
}
