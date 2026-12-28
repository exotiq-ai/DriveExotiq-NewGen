"use client";

import Link from "next/link";
import type { Mileage } from "@/lib/miami/pickup";
import { LinkArrow } from "./ActionFeedback";
import { useMiami } from "./MiamiProvider";
import styles from "./Collection.module.css";

const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Props = { market: "miami" | "tampa"; slug: string; mileage?: Mileage };

export function RentalTerms({ market, slug, mileage }: Props) {
  const { href } = useMiami();
  const askAboutMileage = () =>
    market === "miami"
      ? href("/miami/concierge", { car: slug, source: "vehicle", topic: "mileage", scenario: "" })
      : href("/request-city", { city: "tampa", listing: slug, topic: "mileage", scenario: "" });
  const { milesPerDay, extraMileCents } = mileage ?? {};

  return (
    <dl className={styles.terms}>
      <div>
        <dt>Mileage</dt>
        <dd>
          {milesPerDay && <span>{milesPerDay} {milesPerDay === 1 ? "mile" : "miles"} per day included</span>}
          {extraMileCents && <span>{price.format(extraMileCents / 100)} per extra mile</span>}
          {(!milesPerDay || !extraMileCents) && (
            <Link href={askAboutMileage()} prefetch={false} className="dx-textlink">
              Ask about mileage <LinkArrow />
            </Link>
          )}
        </dd>
      </div>
    </dl>
  );
}
