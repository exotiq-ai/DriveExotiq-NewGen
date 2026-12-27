"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import HomeLoop from "@/components/home/HomeLoop";
import { heroLandscape, heroSquare } from "@/lib/media";
import { trackHeroSearch } from "@/lib/miami/analytics";
import { searchDestination } from "@/lib/miami/destinations";
import { handoffLink } from "@/lib/miami/handoff";
import { editorialPicks } from "@/lib/miami/merchandising";
import { DatePicker } from "./DatePicker";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { Icon } from "./Icon";
import { Journal } from "./Journal";
import { MiamiUpdates } from "./MiamiUpdates";
import { VehicleCard } from "./VehicleCard";
import { useMiami } from "./MiamiProvider";

function RentalSearch() {
  const { href, start, end, today, mode, sample, ready, pausedMarkets } = useMiami();
  const params = useSearchParams();
  const selected = params.get("city");
  const city =
    selected === "other" || (!sample && (selected === "tampa" || selected === "florida"))
      ? selected
      : "miami";
  const { path, paused } = searchDestination(city, pausedMarkets, start, end, today);
  const tampa = city === "tampa" && !paused;
  const preview = mode === "preview";
  const action = paused ? "Ask the concierge" : city === "other" ? "Request a city" : "Find rental cars";

  return (
    <div className="dx-search" role="search" aria-label="Find rental cars">
      <div className="dx-city">
        <Icon name="pin" />
        <select
          aria-label="Pickup location"
          disabled={!ready}
          value={city}
          onChange={(event) => {
            const value = event.currentTarget.value;
            window.history.replaceState(
              null,
              "",
              href(window.location.href, { city: value === "miami" ? "" : value }),
            );
          }}
        >
          <option value="miami">Miami, FL</option>
          {!sample && <option value="tampa">Tampa, FL</option>}
          {!sample && (
            <option value="florida">{pausedMarkets.length ? "Florida" : "Florida · All cars"}</option>
          )}
          <option value="other">Other city</option>
        </select>
        {tampa && <small id="dx-tampa-site">{preview ? "Live on Exotiq" : "On Exotiq"}</small>}
        {city === "other" && <small>Concierge</small>}
        {paused && <small role="status">Search paused</small>}
        <Icon name="next" />
      </div>
      <DatePicker hero />
      {tampa ? (
        <a
          className="dx-find"
          href={path}
          aria-describedby={preview ? "dx-tampa-site dx-tampa-tab" : "dx-tampa-site"}
          referrerPolicy="no-referrer"
          rel="noopener noreferrer"
          target={preview ? "_blank" : undefined}
          {...handoffLink(path, mode, "tampa-hero")}
        >
          {action} <Icon name="arrow" />
        </a>
      ) : (
        <Link
          className="dx-find"
          href={href(path)}
          onClick={() => {
            if (!paused && city !== "tampa") trackHeroSearch(city, Boolean(start));
          }}
        >
          {action} <LinkArrow />
        </Link>
      )}
      {tampa && preview && (
        <span id="dx-tampa-tab" hidden>
          Opens in a new tab.
        </span>
      )}
    </div>
  );
}

function Hero() {
  return (
    <section className="dx-hero" aria-labelledby="dx-main-title">
      <picture>
        <source media="(max-width: 767px)" srcSet={heroSquare} type="image/avif" />
        <source
          media="(max-width: 767px)"
          srcSet="/media/v4/hero-square-540.webp 540w, /media/v4/hero-square-720.webp 720w, /media/v4/hero-square-1080.webp 1080w"
          type="image/webp"
        />
        <source srcSet={heroLandscape} type="image/avif" />
        <source
          srcSet="/media/v3/hero-landscape-960.webp 960w, /media/v3/hero-landscape-1440.webp 1440w, /media/v3/hero-landscape-1920.webp 1920w, /media/v3/hero-landscape-2560.webp 2560w"
          type="image/webp"
        />
        {/* Keep the film's mobile and landscape framing on the first paint. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="home-hero-image"
          src="/media/v3/hero-landscape-1920.webp"
          width="1920"
          height="1080"
          alt="A Gulf blue McLaren 720S Coupe in the Drive Exotiq garage"
          fetchPriority="high"
          sizes="100vw"
        />
      </picture>
      <HomeLoop variant="hero" loopHero />
      <h1 id="dx-main-title">
        <span>The car,</span>{" "}
        <span>the city,</span>{" "}
        <em>your moment.</em>
      </h1>
      <a className="dx-cue" href="#featured">
        <svg viewBox="0 0 24 34" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="M12 2v29m-8-8 8 8 8-8" />
        </svg>
        Explore Miami rentals
      </a>
    </section>
  );
}

function Opening() {
  const opening = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Browser chrome changes the viewport. The header and any wrapping site
    // notices also take space, and can change after hydration.
    const el = opening.current;
    const header = document.querySelector(".dx-top");
    const alerts = document.querySelector(".dx-alerts");
    if (!el || !header || !alerts) return;
    const measure = () => {
      const height = header.getBoundingClientRect().height + alerts.getBoundingClientRect().height;
      el.style.setProperty("--chrome", height + "px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(alerts);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="dx-opening" ref={opening}>
      <Hero />
      <div className="dx-wrap dx-collection-title" id="featured">
        <h2 className="dx-title" id="dx-collection-title">
          The Miami <em>Collection</em>
        </h2>
        <p>Luxury and exotic car rentals in Miami.</p>
      </div>
      <RentalSearch />
    </div>
  );
}

function Featured() {
  const search = useMiami();
  const { days, count, picks } = editorialPicks(search);
  if (search.pausedMarkets.includes("miami")) {
    return (
      <section className="dx-wrap dx-featured" aria-labelledby="dx-collection-title">
        <p className="dx-body">Miami listings are paused. Our concierge can check your dates.</p>
        <Link href={search.href("/miami/concierge", { source: "home" })} className="dx-pill">
          Ask the concierge <LinkArrow />
        </Link>
      </section>
    );
  }
  // Keep the dated link usable even when the collection can't confirm a count.
  const showCount =
    count > 0 &&
    search.availability !== "loading" &&
    search.availability !== "error" &&
    !(days && (search.scenario === "timeout" || search.scenario === "unavailable"));
  const collectionLabel = !showCount
    ? "View the Miami collection"
    : count === 1
      ? "View 1 car in Miami"
      : `View all ${count} cars in Miami`;
  return (
    <section className="dx-wrap dx-featured" aria-labelledby="dx-collection-title">
      <div className="dx-flex dx-feature-meta">
        <p role="status">
          {days > 0 && `${days} ${days === 1 ? "day" : "days"} · `}
          {search.availability === "loading"
            ? <><BusyMark /> Checking availability…</>
            : search.availability === "error"
              ? "Availability couldn’t be confirmed. Showing daily rates."
              : !count
                ? "Ask the concierge about availability."
                : search.live && days
                  ? "Trip totals include taxes and fees"
                  : "Daily rates before taxes and fees"}
        </p>
        {days > 0 && (
          <button className="dx-textlink" type="button" onClick={() => search.setDates("", "")}>
            Browse without dates
          </button>
        )}
      </div>
      <div className="dx-three">
        {picks.slice(0, 3).map((c) => (
          <VehicleCard car={c} key={c.id} />
        ))}
      </div>
      <div className="dx-after">
        <Link href={search.href("/miami")} className="dx-primary dx-view-all">
          {collectionLabel} <LinkArrow />
        </Link>
        <div className="dx-garage-note">
          <p>
            <Icon name="heart" />
            <span>
              Save your favorites. <small>No account needed.</small>
            </span>
          </p>
          <Link href={search.href("/miami/garage")} className="dx-textlink">
            My Garage <LinkArrow />
          </Link>
        </div>
      </div>
    </section>
  );
}

function ConciergeCallout() {
  const { href, mode, assisted } = useMiami();
  return (
    <section className="dx-panel dx-section">
      <div className="dx-wrap dx-callout">
        <h2 className="dx-title">
          Have a particular <em>car in mind?</em>
        </h2>
        <div className="dx-actions">
          <Link className="dx-primary" href={href("/miami/concierge", { source: "home" })}>
            Ask the concierge <LinkArrow />
          </Link>
          {mode === "preview" && !assisted && (
            <Link className="dx-pill" href={href("/miami/concierge", { source: "home", rari: "1" })}>
              Meet Rari
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

const questions = [
  [
    "Who handles my booking?",
    "You request the car through Exotiq. Wait for confirmation before making pickup plans.",
  ],
  [
    "What’s in the trip total?",
    "The rental, taxes and mandatory fees for your dates. The rental partner sets any separate pickup deposit.",
  ],
  [
    "Can you deliver to my hotel or the airport?",
    "Choose hotel or airport delivery in your request. We’ll check delivery times and fees with the rental partner.",
  ],
  [
    "What if the car is unavailable?",
    "With your permission, we’ll look for another car for the same dates. You decide whether to book it.",
  ],
  [
    "How do mileage, insurance and cancellations work?",
    "Check the car’s listing for mileage and extra-mile rates. Ask the rental partner about insurance and review the cancellation policy before you request the car.",
  ],
];

const steps = [
  ["Pick your car.", "Choose your dates and compare rates."],
  ["Request the car.", "Review your trip total on Exotiq."],
  ["Grab the keys.", "Meet at the confirmed pickup spot."],
];

export function MiamiHome() {
  return (
    <>
      <Opening />
      <Featured />
      <Journal />
      <ConciergeCallout />
      <section className="dx-section dx-wrap" id="how-it-works">
        <p className="dx-kicker">How it works</p>
        <h2 className="dx-title">
          From here to <em>the keys.</em>
        </h2>
        <ol className="dx-three dx-steps">
          {steps.map(([title, copy], i) => (
            <li key={title}>
              <em>0{i + 1}</em>
              <h3>{title}</h3>
              <p>{copy}</p>
            </li>
          ))}
        </ol>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
      <section className="dx-section dx-panel" id="drives">
        <div className="dx-wrap dx-split dx-founder">
          <Image
            width={1160}
            height={725}
            sizes="(max-width:767px) 90vw, 43vw"
            src="/media/gregory-open-door.webp"
            alt="Gregory with his Audi S8 at Tortilla Flats"
          />
          <div>
            <p className="dx-kicker">Sunrise drives</p>
            <h2 className="dx-title">
              It started <em>with an S8.</em>
            </h2>
            <p className="dx-body">
              Gregory’s 2017 Audi S8 leads our sunrise drives. We keep the group small and stop for coffee together.
            </p>
            <Link href="/apply?interest=drives" className="dx-textlink">
                Request an invitation <LinkArrow />
            </Link>
          </div>
        </div>
      </section>
      <MiamiUpdates />
    </>
  );
}
