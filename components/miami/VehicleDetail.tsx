"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Arrow from "@/components/ui/Arrow";
import { BusyMark, LinkArrow, NavigationProgress } from "./ActionFeedback";
import { handoffLink, handoffUrl } from "@/lib/miami/handoff";
import type { PickupResult } from "@/lib/miami/pickup";
import { useCarView } from "@/lib/miami/analytics";
import { listingDetails, type MiamiCar } from "@/lib/miami/catalog";
import { bookingUrl, startingRate, type MiamiQuote } from "@/lib/miami/quotes";
import { DatePicker } from "./DatePicker";
import { Icon } from "./Icon";
import { useMiami } from "./MiamiProvider";
import { SaveCar } from "./VehicleCard";
import { FleetImage } from "./FleetImage";
import { RelatedRentals } from "./RelatedRentals";
import { RentalTerms } from "./RentalTerms";
import { checkPrice, useTripQuote } from "./TripPrice";
import styles from "./Collection.module.css";

type Props = PickupResult & { reference?: string; car: MiamiCar; photos: string[] };

function Gallery({ car, photos }: Pick<Props, "car" | "photos">) {
  const [selected, select] = useState(0);
  return (
    <figure className={styles.gallery}>
      <div className={styles.hero}>
        <FleetImage
          car={car}
          photo={photos[selected]}
          alt={car.name + ", view " + (selected + 1)}
          priority={selected === 0}
          sizes="(max-width: 800px) 90vw, 55vw"
        />
        <SaveCar car={car} />
      </div>
      {photos.length > 1 && (
        <div role="group" aria-label="Choose a photo" className={styles.thumbs}>
          {photos.map((photo, i) => (
            <button
              key={photo}
              aria-label={"View photo " + (i + 1)}
              aria-pressed={i === selected}
              type="button"
              onClick={() => select(i)}
            >
              <FleetImage car={car} photo={photo} sizes="(max-width: 800px) 17vw, 11vw" />
            </button>
          ))}
        </div>
      )}
      <figcaption>{[car.type, car.supplier.name].filter(Boolean).join(" · ")}</figcaption>
    </figure>
  );
}

function Pricing({ quote, car }: { quote: MiamiQuote; car: MiamiCar }) {
  const { sample } = useMiami();
  const amount = quote.state === "total" ? quote.amount : startingRate(car) || "Price on request";
  return (
    <div className={styles.price} aria-live="polite">
      <strong>{amount}</strong>
      <p>
        {quote.state === "total"
          ? "Trip total · " +
            quote.days +
            (quote.days === 1 ? " day" : " days") +
            " · Taxes and fees included"
          : quote.state === "daily"
            ? sample
              ? "Sample daily rate"
              : "Before taxes and fees"
            : quote.state === "timeout"
              ? "We couldn’t confirm the total. Try again or ask our team to check."
              : quote.state === "unavailable"
                ? quote.days < car.minDays
                  ? "Choose at least " + car.minDays + " days for this car."
                  : "Unavailable for these dates. Change your dates or ask us for a similar car."
                : quote.state === "loading"
                  ? "Checking dates and trip total…"
                  : "Our team can confirm availability and send you a total with fees included."}
      </p>
    </div>
  );
}

export function VehicleDetail({ car, photos, pickup, missing, unverified, mileage, reference }: Props) {
  const search = useMiami();
  const { href, start, end } = search;
  const { quote, key, update } = useTripQuote(car, !missing && !unverified);
  const removed = missing || quote.state === "removed";
  const destination = removed || unverified ? null : bookingUrl(car, search, quote);
  const request = href("/miami/concierge", { car: car.id, source: "vehicle", scenario: "" });
  const similar = href("/miami/concierge", {
    ...(removed ? { q: car.name } : { car: car.id }),
    source: "vehicle",
    similar: "1",
    scenario: removed ? search.scenario : "",
  });
  const dated = quote.days > 0;
  useCarView("miami", "miami-detail", removed ? "" : car.id, dated);
  const pending = useRef<AbortController | null>(null);
  const [checking, setChecking] = useState(false);
  const [previous, setPrevious] = useState("");
  useEffect(() => {
    setPrevious("");
    setChecking(false);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [car.id, start, end]);

  async function continueBooking() {
    if (!key || !destination || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setChecking(true);
    const next = await checkPrice(key + "&recheck=1", controller.signal);
    if (controller.signal.aborted) return;
    pending.current = null;
    setChecking(false);
    if (typeof next === "string" || next.cents !== quote.cents) {
      setPrevious(typeof next === "string" ? "" : quote.amount);
      update(next);
      return;
    }
    window.location.assign(handoffUrl(destination, search.mode, "miami-detail"));
  }

  return (
    <div className={`dx-wrap ${styles.page} ${styles.vehicle}`}>
      <Link href={href("/miami")} className={`dx-textlink ${styles.back}`}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="none"
          aria-hidden="true"
        >
          <path d="M20 12H4m7-7-7 7 7 7" />
        </svg>
        Miami collection
        <NavigationProgress />
      </Link>
      <div className={styles.heading}>
        <h1 className="dx-title">
          {car.brand} <em>{car.model}</em>
          {!removed && (
            <span className={styles.variant}>
              {[listingDetails(car), pickup?.city, reference].filter(Boolean).join(" · ")}
            </span>
          )}
        </h1>
      </div>
      {removed ? (
        <section className={`${styles.panel} ${styles.message}`}>
          <h2>This car is no longer listed.</h2>
          <p>Our team can check for a similar car in Miami.</p>
          <Link href={similar} className="dx-primary">
            Find a similar car <LinkArrow />
          </Link>
        </section>
      ) : (
        <>
          <div className={styles.detail}>
            <Gallery key={car.id} car={car} photos={photos} />
            <section className={`${styles.panel} ${styles.quote}`} aria-label="Rental details">
              {unverified ? (
                <p className={styles.price} role="status">We couldn’t verify this listing. Try again or ask our concierge.</p>
              ) : (
                <Pricing quote={quote} car={car} />
              )}
              <div className={styles.detailsGroup}>
                <strong className={styles.pickup}>
                  <Icon name="pin" />
                  {pickup ? `Pickup in ${pickup.city}, ${pickup.state}` : "Miami area pickup"}
                </strong>
                {!pickup && <p className={styles.note}>Confirm the pickup city with the rental partner.</p>}
                <div>
                  <DatePicker />
                </div>
              </div>
              {!unverified && !search.sample && <RentalTerms market="miami" slug={car.slug} mileage={mileage} />}
              <div className={styles.actions}>
                {previous && (
                  <p role="status">
                    The total changed from {previous}. Review the new price before continuing.
                  </p>
                )}
                {unverified ? (
                  <a className="dx-primary" href={href("/miami/" + car.id)}>Try again <Arrow /></a>
                ) : destination && dated && search.live ? (
                  <button
                    type="button"
                    className="dx-primary"
                    disabled={checking}
                    aria-busy={checking}
                    onClick={continueBooking}
                  >
                    {checking
                      ? "Confirming total…"
                      : previous
                        ? "Continue at new total"
                        : "Continue to booking"}{" "}
                    {checking ? <BusyMark /> : <Arrow />}
                  </button>
                ) : destination ? (
                  <a
                    className="dx-primary"
                    href={destination}
                    target={search.mode === "preview" ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    {...handoffLink(destination, search.mode, "miami-detail")}
                  >
                    Continue to booking <Arrow />
                  </a>
                ) : quote.state === "loading" ? (
                  <button className="dx-primary" disabled type="button" aria-busy="true">
                    Checking your trip… <BusyMark />
                  </button>
                ) : (
                  <>
                    {quote.state === "timeout" && (
                      <a className="dx-pill" href={href("/miami/" + car.id, { scenario: "" })}>
                        Try again
                      </a>
                    )}
                    <Link href={quote.state === "unavailable" ? similar : request} className="dx-primary">
                      {quote.state === "unavailable" ? "Find a similar car" : "Ask about pricing"} <LinkArrow />
                    </Link>
                  </>
                )}
                {destination && (
                  <p className={styles.note}>
                    {search.mode === "preview"
                      ? "Opens live Exotiq. Stop before submitting a request."
                      : dated && search.live
                        ? "Review your trip on Exotiq before requesting the car."
                        : "See availability and your trip total on Exotiq."}
                  </p>
                )}
              </div>
            </section>
          </div>
          <aside className={styles.followup}>
            <p>Questions about pickup or delivery?</p>
            <Link href={request} className="dx-textlink">
              Ask about this car <LinkArrow />
            </Link>
          </aside>
          <RelatedRentals car={car} />
        </>
      )}
    </div>
  );
}
