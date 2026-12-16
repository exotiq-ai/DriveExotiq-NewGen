"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { setTampaListingIds } from "@/lib/analytics-privacy";
import { trackCollection, useCarView } from "@/lib/miami/analytics";
import { all, carFilter, dailyOrder } from "@/lib/miami/browse";
import { listingDetails } from "@/lib/miami/catalog";
import { formatDay } from "@/lib/miami/dates";
import { floridaBooking, floridaListings, type FloridaListing, type TampaCar } from "@/lib/miami/florida";
import { handoffLink } from "@/lib/miami/handoff";
import { startingRate } from "@/lib/miami/quotes";
import { DatePicker } from "./DatePicker";
import { InventoryGrid, useInventoryPage } from "./InventoryGrid";
import { FleetImage } from "./FleetImage";
import { PickupBadge } from "./PickupBadge";
import { Icon } from "./Icon";
import { useMiami } from "./MiamiProvider";
import { usePickup } from "@/components/miami/usePickup";
import s from "./Collection.module.css";
import f from "./Florida.module.css";
import browse from "./Browse.module.css";

const cities = ["All Florida", "Miami", "Tampa"] as const;
const markets = { "All Florida": "florida", Miami: "miami", Tampa: "tampa" } as const;
const keyFor = ({ city, car }: FloridaListing) => city + "/" + car.slug;

function PickupReview({ listing, close }: { listing: FloridaListing; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useMiami();
  const { car, city } = listing;
  const { href, mode, start, end } = search;
  useCarView(markets[city], "florida-card", car.id, Boolean(start && end));
  const location = usePickup(markets[city], car);
  const pickup = location?.pickup;
  const destination = location && !location.missing ? floridaBooking(listing, search) : null;
  const preview = mode === "preview";
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      className={f.review}
      aria-labelledby="pickup-title"
      aria-describedby="pickup-note"
      ref={dialog}
      onClose={close}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div>
        <div className={f.photo}>
          <FleetImage car={car} sizes="(max-width: 560px) 92vw, 480px" priority />
          <button type="button" aria-label="Close pickup details" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className={f.info}>
          <h2 id="pickup-title" aria-live="polite">
            <Icon name="pin" />
            {!location
              ? "Checking pickup…"
              : location.missing
                ? "Listing unavailable"
                : pickup
                  ? `Pickup in ${pickup.city}, ${pickup.state}`
                  : `Pickup in the ${city} area`}
          </h2>
          <p className={f.model}>{car.name}</p>
          <p>
            {[listingDetails(car), start && end && formatDay(start) + " – " + formatDay(end)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {!location?.missing && <strong className={f.rate}>{startingRate(car) || "Price on request"}</strong>}
          <p id="pickup-note">
            {location?.missing
              ? "This car is no longer listed. Choose another car or ask us to check other options."
              : location && !pickup
                ? "We couldn’t verify the pickup city. Confirm it with the operator before you book."
                : "Confirm the exact pickup point or any delivery with the operator. Check availability and the final price on Exotiq before requesting a reservation."}
          </p>
          {!location ? (
            <button className="dx-primary" type="button" disabled>Checking pickup…</button>
          ) : location.missing ? (
            <Link className="dx-primary" href={href("/request-city")}>
              Ask the concierge
            </Link>
          ) : destination ? (
            <a
              className="dx-primary"
              href={destination}
              target={preview ? "_blank" : undefined}
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              {...handoffLink(destination, mode, "florida-card")}
            >
              {pickup ? `Continue with ${pickup.city} pickup` : "Continue to booking"} <Icon name="arrow" />
            </a>
          ) : city === "Miami" ? (
            <Link className="dx-primary" href={href("/miami/" + car.slug)}>
              Review Miami trip <Icon name="arrow" />
            </Link>
          ) : (
            <Link className="dx-primary" href={href("/request-city")}>
              Ask the concierge
            </Link>
          )}
          {preview && destination && <small>Opens live Exotiq. Stop before submitting a reservation.</small>}
          <button type="button" className="dx-textlink" onClick={() => dialog.current?.close()}>
            Choose a different car
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function FloridaCollection({ tampa }: { tampa: TampaCar[] }) {
  const search = useMiami();
  const { href, cars, start, setDates, end, pausedMarkets } = search;
  const miamiPaused = pausedMarkets.includes("miami");
  const tampaPaused = pausedMarkets.includes("tampa");
  const miamiFailed = !miamiPaused && !cars.length;
  const tampaFailed = !tampaPaused && !tampa.length;
  useLayoutEffect(() => {
    setTampaListingIds(new Set(tampa.map((car) => car.id)));
    return () => setTampaListingIds(new Set());
  }, [tampa]);
  const [filter, setFilter] = useState<(typeof cities)[number]>("All Florida");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("");
  const { limit, setLimit } = useInventoryPage(start + "/" + end);
  const [selected, setSelected] = useState("");
  const matches = carFilter({ ...all, query });
  const fleet = floridaListings(cars, tampa, search).filter(({ car }) => matches(car));
  const results = fleet.filter(({ city }) => filter === "All Florida" || city === filter);
  if (sort) results.sort((a, b) => dailyOrder(a.car, b.car, sort));
  const choice = selected && results.find((listing) => keyFor(listing) === selected);
  const request = href("/request-city");
  const countFor = (city: (typeof cities)[number]) =>
    city === "All Florida" ? fleet.length : fleet.filter((item) => item.city === city).length;
  const dated = Boolean(start && end);
  const ready = !miamiFailed && !tampaFailed && (!dated || !["loading", "error"].includes(search.availability));
  if (miamiPaused && tampaPaused) {
    return (
      <section className={`dx-wrap ${s.page}`}>
        <h1 className="dx-title">
          Florida <em className={s.collectionAccent}>collection</em>
        </h1>
        <div className={s.panel}>
          <p>Miami and Tampa listings are temporarily paused. Our concierge can check your city and dates.</p>
          <Link className="dx-primary" href={request}>
            Ask the concierge <Icon name="arrow" />
          </Link>
        </div>
      </section>
    );
  }
  return (
    <div className={`dx-wrap ${s.page}`}>
      <div className={f.top}>
        <Link href={href("/", { city: "florida" })} className="dx-textlink">
          <Icon name="back" /> Change location
        </Link>
        <Link href={request} className="dx-textlink">
          Request a city <Icon name="arrow" />
        </Link>
      </div>
      <div className={s.heading}>
        <h1 className="dx-title">
          Florida <em className={s.collectionAccent}>collection</em>
        </h1>
      </div>
      <p className={f.intro}>
        Each car shows its pickup area. Delivery to another city requires confirmation.
      </p>
      {pausedMarkets.length > 0 ? (
        <div className={f.cities}>
          <p role="status">{miamiPaused ? "Miami" : "Tampa"} listings are temporarily paused.</p>
          <Link
            className="dx-textlink"
            href={href(miamiPaused ? "/miami/concierge" : "/request-city?city=tampa")}
          >
            Ask about {miamiPaused ? "Miami" : "Tampa"} <Icon name="arrow" />
          </Link>
        </div>
      ) : (
        <div role="group" aria-label="Filter by pickup city" className={f.cities}>
          {cities.map((city) => (
            <button
              key={city}
              className="dx-pill"
              type="button"
              aria-pressed={city === filter}
              onClick={() => {
                setFilter(city);
                setLimit();
                if (ready && filter !== city)
                  trackCollection("florida", markets[city], countFor(city), dated, { filter: "city" });
              }}
            >
              {city} <span>{countFor(city)}</span>
            </button>
          ))}
        </div>
      )}
      <div className={browse.toolbar}>
        <label className={browse.search}>
          <input
            type="search"
            aria-label="Search Florida cars"
            placeholder="Search make, model or color"
            value={query}
            maxLength={48}
            autoComplete="off"
            onKeyDown={(e) => {
              if (ready && e.key === "Enter" && !e.repeat && !e.nativeEvent.isComposing)
                trackCollection("florida", markets[filter], results.length, dated, { filter: "search" });
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit();
            }}
          />
          <span className={f.glass} aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
          </span>
        </label>
        <div className={s.controls}>
          <DatePicker />
          <div className={f.order}>
            <select
              className={f.sort}
              aria-label="Sort Florida cars"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setLimit();
                trackCollection("florida", markets[filter], results.length, dated, { sort: e.target.value });
              }}
            >
              <option value="">Our picks</option>
              <option value="lowest">Lowest rate</option>
              <option value="highest">Highest rate</option>
            </select>
            <Icon name="next" />
          </div>
        </div>
      </div>
      <div className={s.summary}>
        <p role="status">
          {results.length} {results.length === 1 ? "car" : "cars"} · Daily rates before taxes and fees. Check
          availability on Exotiq.
        </p>
        {start && (
          <button type="button" className="dx-textlink" onClick={() => setDates("", "")}>
            Clear dates
          </button>
        )}
      </div>
      {(miamiFailed || tampaFailed) && (
        <p role="status" className={browse.issue}>
          We couldn’t load {miamiFailed && tampaFailed ? "either city’s" : miamiFailed ? "Miami" : "Tampa"} listings.{" "}
          <a href={href("/florida")} className="dx-textlink">
            Try again
          </a>
        </p>
      )}
      <InventoryGrid
        id="florida-cars"
        total={results.length}
        limit={limit}
        setLimit={setLimit}
        paused={!!choice}
      >
        {results.slice(0, limit).map((item, index) => {
          const { city, car } = item;
          const details = listingDetails(car);
          return (
            <article key={keyFor(item)} className={s.card}>
              <button
                type="button"
                className={`${s.cardLink} ${f.card}`}
                aria-haspopup="dialog"
                onClick={() => setSelected(keyFor(item))}
              >
                <span className={s.cover}>
                  <FleetImage
                    car={car}
                    priority={index === 0 && !query && !sort && filter === "All Florida"}
                    sizes="(max-width: 560px) 90vw, (max-width: 850px) 44vw, 30vw"
                  />
                  <PickupBadge area={city} pickup={car.pickup} />
                </span>
                <span className={s.name}>
                  {car.brand} <strong>{car.model}</strong>
                  {details && <span className={s.color}> · {details}</span>}
                </span>
                <span className={s.money}>
                  <strong>{startingRate(car) || "Price on request"}</strong>
                  <Icon name="arrow" />
                </span>
              </button>
            </article>
          );
        })}
      </InventoryGrid>
      {!results.length && (
        <div className={s.panel}>
          <h2>No matching cars{filter !== "All Florida" ? " in " + filter : ""}.</h2>
          <p>Try changing your search or ask the concierge to check your city.</p>
          <Link href={request} className="dx-textlink">
            Request a city <Icon name="arrow" />
          </Link>
        </div>
      )}
      {choice && <PickupReview key={selected + start + end} listing={choice} close={() => setSelected("")} />}
    </div>
  );
}
