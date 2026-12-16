import type { Pickup } from "@/lib/miami/pickup";
import { Icon } from "./Icon";
import styles from "./Collection.module.css";

// Leave the selected-car lookup to the booking flow. A full collection
// should only need one fleet read for each market, even during rollout.
export function PickupBadge({ area, pickup }: { area: "Miami" | "Tampa"; pickup?: Pickup }) {
  return (
    <span className={styles.pickupBadge} data-market={area}>
      <Icon name="pin" />
      {pickup ? `Pickup in ${pickup.city}, ${pickup.state}` : `${area} area pickup`}
    </span>
  );
}
