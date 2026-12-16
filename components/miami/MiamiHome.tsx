"use client";

import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import HomeLoop from "@/components/home/HomeLoop";
import { heroLandscape, heroPortrait } from "@/lib/media";
import { trackHeroSearch } from "@/lib/miami/analytics";
import { searchDestination } from "@/lib/miami/destinations";
import { handoffLink } from "@/lib/miami/handoff";
import { editorialPicks } from "@/lib/miami/merchandising";
import { DatePicker } from "./DatePicker";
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
  const action = (
    <>
      <span>
        <Icon name="arrow" />
      </span>
      {paused ? "Ask the concierge" : city === "other" ? "Request a city" : "Find cars"}
    </>
  );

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
          {action}
        </a>
      ) : (
        <Link
          className="dx-find"
          href={href(path)}
          onClick={() => {
            if (!paused && city !== "tampa") trackHeroSearch(city, Boolean(start));
          }}
        >
          {action}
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
        <source media="(max-width: 767px)" srcSet={heroPortrait} type="image/avif" />
        <source
          media="(max-width: 767px)"
          srcSet="/media/v3/hero-portrait-540.webp 540w, /media/v3/hero-portrait-720.webp 720w, /media/v3/hero-portrait-1080.webp 1080w"
          type="image/webp"
        />
        <source srcSet={heroLandscape} type="image/avif" />
        <source
          srcSet="/media/v3/hero-landscape-960.webp 960w, /media/v3/hero-landscape-1440.webp 1440w, /media/v3/hero-landscape-1920.webp 1920w, /media/v3/hero-landscape-2560.webp 2560w"
          type="image/webp"
        />
        {/* Keep the film's native portrait and landscape framing on the first paint. */}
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
      <HomeLoop variant="hero" />
      <nav aria-label="Homepage sections" className="dx-rail">
        {[
          ["top", "Search"],
          ["featured", "Featured cars"],
          ["journal", "Miami journal"],
          ["how-it-works", "How it works"],
          ["drives", "Drives"],
        ].map(([id, label]) => (
          <a key={id} aria-label={label} href={"#" + id} />
        ))}
      </nav>
      <div className="dx-hero-heading">
        <h1 id="dx-main-title">
          The road <em>is calling.</em>
        </h1>
        <p>Luxury and exotic car rentals in Miami.</p>
      </div>
      <RentalSearch />
    </section>
  );
}

function Featured() {
  const search = useMiami();
  const { days, count, picks } = editorialPicks(search);
  if (search.pausedMarkets.includes("miami")) {
    return (
      <section className="dx-wrap dx-section" id="featured">
        <p className="dx-kicker">The Miami collection</p>
        <h2 className="dx-title">
          Let us check <em>for you.</em>
        </h2>
        <p className="dx-body">Miami listings are temporarily paused. Our concierge can check your dates.</p>
        <Link href={search.href("/miami/concierge", { source: "home" })} className="dx-pill">
          Ask the concierge <Icon name="arrow" />
        </Link>
      </section>
    );
  }
  return (
    <section className="dx-wrap dx-section" id="featured" aria-labelledby="dx-pulse">
      <div className="dx-flex dx-section-head">
        <div>
          <p className="dx-kicker">The Miami collection</p>
          <h2 className="dx-title" id="dx-pulse">
            Pick your <em>pulse.</em>
          </h2>
        </div>
        <Link href={search.href("/miami")} className="dx-pill">
          Explore {count ? "all " + count : "Miami"} cars <Icon name="arrow" />
        </Link>
      </div>
      <div className="dx-flex dx-feature-meta">
        <p>
          {days > 0 && `${days} ${days === 1 ? "day" : "days"} · `}
          {!count
            ? "Explore the collection or ask us to help you find a car."
            : search.live && days && search.availability !== "error"
              ? "Trip totals include taxes and fees"
              : "Daily rates before taxes and fees"}
        </p>
        {days ? (
          <button className="dx-textlink" type="button" onClick={() => search.setDates("", "")}>
            Browse without dates
          </button>
        ) : (
          <DatePicker />
        )}
      </div>
      <div className="dx-three">
        {picks.slice(0, 3).map((c) => (
          <VehicleCard car={c} key={c.id} />
        ))}
      </div>
      <div className="dx-flex dx-after">
        <p>
          <Icon name="heart" /> Save your favorites without an account.
        </p>
        <Link href={search.href("/miami/garage")} className="dx-textlink">
          My Garage <Icon name="arrow" />
        </Link>
      </div>
    </section>
  );
}

function ConciergeCallout() {
  const { href, mode, assisted } = useMiami();
  return (
    <section className="dx-panel dx-section">
      <div className="dx-wrap dx-split">
        <div>
          <p className="dx-kicker">Drive Exotiq concierge</p>
          <h2 className="dx-title">
            Have a particular <em>car in mind?</em>
          </h2>
        </div>
        <div>
          <p className="dx-body">
            Tell us the model and your dates. We’ll check with our Miami partners and bring the options back
            to you.
          </p>
          <div className="dx-actions">
            <Link className="dx-primary" href={href("/miami/concierge", { source: "home" })}>
              Ask the concierge <Icon name="arrow" />
            </Link>
            {mode === "preview" && !assisted && (
              <Link className="dx-pill" href={href("/miami/concierge", { source: "home", rari: "1" })}>
                Meet Rari
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const questions = [
  [
    "Who handles my booking?",
    "Choose a car on Drive Exotiq, then continue to Exotiq to review your dates and total and submit your reservation request. Our concierge can help along the way.",
  ],
  [
    "What does the trip total include?",
    "The daily rate is a starting price. Your trip total includes the rental and mandatory taxes and fees for your dates. A refundable damage deposit is separate.",
  ],
  [
    "Can I request delivery to my hotel or the airport?",
    "Choose hotel or airport delivery in your concierge request. We’ll check the location, timing and any fee with the rental partner before you decide.",
  ],
  [
    "What if my first choice is unavailable?",
    "With your permission, we’ll use your dates to look for another car. You choose whether to request an alternative. An inquiry doesn’t reserve a car.",
  ],
  [
    "What about mileage, insurance and cancellations?",
    "Each rental has its own included mileage, extra-mile charge, insurance requirements and cancellation terms. Review them with your quote and contact us with any questions before payment.",
  ],
];

export function MiamiHome() {
  const steps = [
    [
      "Pick your car.",
      "Choose your dates and explore the Miami collection. Save your favorites in My Garage.",
    ],
    [
      "Review your trip.",
      "Check availability for your dates and pickup time. Review the full price, including taxes and fees, and the rental terms before booking.",
    ],
    [
      "Before pickup.",
      "Follow the booking instructions for any ID checks and payment. Wait for your booking confirmation before heading to pickup.",
    ],
  ];
  return (
    <>
      <Hero />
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
            <p className="dx-kicker">Drives &nbsp; / &nbsp; From the founder</p>
            <h2 className="dx-title">
              It started <em>with an S8.</em>
            </h2>
            <p className="dx-body">
              From Colorado mountain roads to Miami causeways, Gregory’s favorite drives have always had one
              thing in common. Someone to share them with.
            </p>
            <Link href="/apply?interest=drives" className="dx-textlink">
              Request a drive invitation <Icon name="arrow" />
            </Link>
          </div>
        </div>
      </section>
      <MiamiUpdates />
    </>
  );
}
