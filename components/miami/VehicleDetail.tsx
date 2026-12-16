"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Arrow from "@/components/ui/Arrow";
import { analyticsPrivacyBlocked } from "@/lib/analytics-runtime";
import { getConsentPreferences } from "@/lib/cookie-consent";
import { trackMiami } from "@/lib/miami/analytics";
import { listingDetails, type MiamiCar } from "@/lib/miami/catalog";
import { bookingUrl, startingRate, type MiamiQuote } from "@/lib/miami/quotes";
import { DatePicker } from "./DatePicker";
import { useMiami } from "./MiamiProvider";
import { SaveCar } from "./VehicleCard";
import { FleetImage } from "./FleetImage";
import { checkPrice, useTripQuote } from "./TripPrice";
import styles from "./Collection.module.css";

type Props = { car: MiamiCar; photos: string[] };

function Gallery({ car, photos }: Props) {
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
      <figcaption>{[listingDetails(car), car.type, "Miami, FL"].filter(Boolean).join(" · ")}</figcaption>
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
              : "Starting rate before taxes and fees."
            : quote.state === "timeout"
              ? "We couldn’t confirm the total. Try again or ask our team to check."
              : quote.state === "unavailable"
                ? quote.days < car.minDays
                  ? "Choose at least " + car.minDays + " days for this car."
                  : "Unavailable for these dates. Try another trip or ask us for a similar car."
                : quote.state === "loading"
                  ? "Checking dates and trip total…"
                  : "Our team can confirm availability and send you a total with fees included."}
      </p>
    </div>
  );
}

export function VehicleDetail({ car, photos }: Props) {
  const search = useMiami();
  const { href, start, end } = search;
  const { quote, key, update } = useTripQuote(car);
  const destination = bookingUrl(car, search, quote);
  const request = href("/miami/concierge", { car: car.id, source: "vehicle", scenario: "" });
  const similar = href("/miami/concierge", {
    ...(quote.state === "removed" ? { q: car.name } : { car: car.id }),
    source: "vehicle",
    similar: "1",
    scenario: quote.state === "removed" ? search.scenario : "",
  });
  const dated = quote.days > 0;
  const viewed = useRef("");
  const pending = useRef<AbortController | null>(null);
  const [checking, setChecking] = useState(false);
  const [previous, setPrevious] = useState("");
  useEffect(() => {
    if (viewed.current === car.id) return;
    viewed.current = car.id;
    trackMiami("car_view", { car_id: car.id, dated });
  }, [car.id, dated]);
  useEffect(() => {
    setPrevious("");
    setChecking(false);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [car.id, start, end]);

  // Check the current privacy choice at activation, including after a slow price check.
  function handoff() {
    const consent = getConsentPreferences()?.analytics === true && !analyticsPrivacyBlocked(navigator);
    const url = bookingUrl(car, search, quote, consent);
    if (url) trackMiami("booking_handoff", { car_id: car.id, dated });
    return url;
  }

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
    const url = handoff();
    if (url) window.location.assign(url);
  }

  return (
    <div className={`dx-wrap ${styles.page}`}>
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
      </Link>
      <div className={styles.heading}>
        <h1 className="dx-title">
          {car.brand} <em>{car.model}</em>
        </h1>
      </div>
      {quote.state === "removed" ? (
        <section className={`${styles.panel} ${styles.message}`}>
          <h2>This car is no longer listed.</h2>
          <p>Our team can check for a similar car in Miami.</p>
          <Link href={similar} className="dx-primary">
            Find a similar car <Arrow />
          </Link>
        </section>
      ) : (
        <>
          <div className={styles.detail}>
            <Gallery key={car.id} car={car} photos={photos} />
            <section className={`${styles.panel} ${styles.quote}`} aria-label="Rental details">
              <div className={styles.detailsGroup}>
                <strong>{car.supplier.name}</strong>
                <div>
                  <DatePicker />
                </div>
              </div>
              <Pricing quote={quote} car={car} />
              <div className={styles.detailsGroup}>
                {destination && (
                  <p>
                    Check availability, review your trip total and submit your reservation request on Exotiq.
                  </p>
                )}
                <p className={styles.note}>
                  Review mileage, driver requirements and any refundable deposit before submitting.
                </p>
              </div>
              <div className={styles.actions}>
                {previous && (
                  <p role="status">
                    The total changed from {previous}. Review the new price before continuing.
                  </p>
                )}
                {destination && dated && search.live ? (
                  <button type="button" className="dx-primary" disabled={checking} onClick={continueBooking}>
                    {checking
                      ? "Confirming total…"
                      : previous
                        ? "Continue at new total"
                        : "Continue to booking"}{" "}
                    <Arrow />
                  </button>
                ) : destination ? (
                  <a
                    className="dx-primary"
                    href={destination}
                    target={search.mode === "preview" ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    onClick={(event) => {
                      const url = handoff();
                      if (!url) return event.preventDefault();
                      const link = event.currentTarget;
                      link.href = url;
                      // Preserve native new-tab handling, then restore the clean copyable URL.
                      setTimeout(() => {
                        link.href = destination;
                      }, 0);
                    }}
                  >
                    Continue to booking <Arrow />
                  </a>
                ) : quote.state === "loading" ? (
                  <button className="dx-primary" disabled type="button">
                    Checking your trip…
                  </button>
                ) : (
                  <>
                    {quote.state === "timeout" && (
                      <a className="dx-pill" href={href("/miami/" + car.id, { scenario: "" })}>
                        Try again
                      </a>
                    )}
                    <Link href={quote.state === "unavailable" ? similar : request} className="dx-primary">
                      {quote.state === "unavailable" ? "Find a similar car" : "Ask about pricing"} <Arrow />
                    </Link>
                  </>
                )}
                <p className={styles.note}>
                  {destination && search.mode === "preview"
                    ? "Opens the live Exotiq site. For testing, stop before submitting a request."
                    : "No charge or reservation at this step."}
                </p>
              </div>
            </section>
          </div>
          <aside className={styles.followup}>
            <p>Need help with delivery, pickup or a special request?</p>
            <Link href={request} className="dx-textlink">
              Ask about this car <Arrow />
            </Link>
          </aside>
        </>
      )}
    </div>
  );
}
