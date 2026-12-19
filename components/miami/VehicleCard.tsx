"use client";

import { memo } from "react";
import { FleetImage } from "./FleetImage";
import { PickupBadge } from "./PickupBadge";
import { TripPrice } from "./TripPrice";
import Link from "next/link";
import { LinkArrow } from "./ActionFeedback";
import { listingDetails, type MiamiCar } from "@/lib/miami/catalog";
import { isRemoved } from "@/lib/miami/quotes";
import { useMiami } from "./MiamiProvider";
import styles from "./Collection.module.css";

export function SaveCar({ car }: { car: MiamiCar }) {
  const { saved, toggleSaved } = useMiami();
  const active = saved.includes(car.id);
  const label = [car.name, listingDetails(car)].filter(Boolean).join(", ");
  return (
    <button
      type="button"
      className={styles.heart}
      aria-label={active ? `Remove ${label} from My Garage` : `Save ${label} to My Garage`}
      aria-pressed={active}
      onClick={() => toggleSaved(car.id)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path
          d="M12 21 3 12C-2 5 6 0 12 6 18 0 26 5 21 12Z"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

type CardProps = { car: MiamiCar; readOnly?: boolean; priority?: boolean };

export const VehicleCard = memo(function VehicleCard({ car, readOnly = false, priority }: CardProps) {
  const search = useMiami();
  const removed = isRemoved(car, search);
  const details = listingDetails(car);
  return (
    <article className={styles.card}>
      <Link prefetch={false} href={search.href(`/miami/${car.id}`)} className={styles.cardLink}>
        <span className={styles.cover}>
          {removed ? (
            <span>Find a similar car</span>
          ) : (
            <FleetImage car={car} priority={priority} sizes="(max-width: 560px) 90vw, (max-width: 850px) 44vw, 30vw" />
          )}
        </span>
        <span className={styles.name}>
          {car.brand} <strong>{car.model}</strong>
          {details && <span className={styles.color}> · {details}</span>}
        </span>
        {!removed && (!search.sample || car.pickup) && <PickupBadge area="Miami" pickup={car.pickup} />}
        <span className={styles.money}>
          <TripPrice car={car} />
          <LinkArrow className={styles.cardArrow} />
        </span>
      </Link>
      {!readOnly && (!removed || search.saved.includes(car.id)) && <SaveCar car={car} />}
    </article>
  );
});
