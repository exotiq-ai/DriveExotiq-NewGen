"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import EditorialImage from "@/components/EditorialImage";
import { stories, type MiamiStory } from "@/lib/miami/stories";
import { journalCarId } from "@/lib/miami/merchandising";
import { trackMiami } from "@/lib/miami/analytics";
import { useMiami } from "./MiamiProvider";
import { Icon } from "./Icon";
import { VehicleCard } from "./VehicleCard";
import { LinkArrow } from "./ActionFeedback";
import styles from "./Journal.module.css";

function Scene({ story, large = false }: { story: MiamiStory; large?: boolean }) {
  return (
    <div className={styles.scene} data-scene={story.image}>
      <EditorialImage
        src={"/media/miami/" + story.image + ".webp"}
        alt={large ? story.alt : ""}
        width={880}
        height={1100}
        sizes={large ? "(max-width:767px) 90vw, 43vw" : "(max-width:767px) 80vw, 30vw"}
        priority={large}
      />
    </div>
  );
}

function useJournal() {
  const search = useMiami();
  const link = (story: MiamiStory) => ({
    href: search.href("/miami/journal/" + story.slug),
    onClick: () => trackMiami("story_opened", { car_id: journalCarId(search, story.car) }),
  });
  return { search, link };
}

function cardStep(rail: HTMLDivElement) {
  const [first, second] = rail.children;
  if (!second) return rail.clientWidth;
  return second.getBoundingClientRect().left - first.getBoundingClientRect().left;
}

export function Journal() {
  const { link } = useJournal();
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  function move(direction: number) {
    if (rail.current) rail.current.scrollBy({ left: direction * cardStep(rail.current) });
  }
  return (
    <section className={`dx-section ${styles.paper}`} id="journal" aria-labelledby="miami-journal">
      <div className="dx-wrap">
        <div className={styles.heading}>
          <div>
            <p className="dx-kicker">The journal</p>
            <h2 className="dx-title" id="miami-journal">
              A day in <em>Miami.</em>
            </h2>
          </div>
          <div className={styles.controls}>
            <button type="button" aria-label="Previous story" disabled={index === 0} onClick={() => move(-1)}>
              <Icon name="back" />
            </button>
            <button
              type="button"
              aria-label="Next story"
              disabled={index === stories.length - 1}
              onClick={() => move(1)}
            >
              <Icon name="next" />
            </button>
          </div>
        </div>
        <div
          className={styles.rail}
          ref={rail}
          onScroll={({ currentTarget }) => setIndex(Math.round(currentTarget.scrollLeft / cardStep(currentTarget)))}
        >
          {stories.map((story) => (
            <Link key={story.slug} {...link(story)} className={styles.place}>
              <Scene story={story} />
              <span className={styles.time}>{story.time}</span>
              <h3>
                {story.neighborhood} <LinkArrow />
              </h3>
              <p>{story.caption}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Story({ story }: { story: MiamiStory }) {
  const { search, link } = useJournal();
  const carId = journalCarId(search, story.car);
  const car = search.cars.find((candidate) => candidate.id === carId);
  const index = stories.findIndex((entry) => entry.slug === story.slug);
  const previous = stories[(index + stories.length - 1) % stories.length];
  const next = stories[(index + 1) % stories.length];
  const back = useRef<HTMLAnchorElement>(null);
  const forward = useRef<HTMLAnchorElement>(null);
  const start = useRef<{ clientX: number; clientY: number } | null>(null);

  // Use the same dated links and tracking for all three ways to turn the page.
  useEffect(() => {
    function turn(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented ||
        event.repeat || document.querySelector("dialog[open]") ||
        document.activeElement?.closest("input, textarea, select, [contenteditable]")
      ) return;
      event.preventDefault();
      (event.key === "ArrowLeft" ? back : forward).current?.click();
    }
    window.addEventListener("keydown", turn);
    return () => window.removeEventListener("keydown", turn);
  }, []);

  return (
    <article
      className={`dx-wrap ${styles.story}`}
      onTouchStart={({ touches }) => {
        const touch = touches[0];
        const nearEdge = touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24;
        start.current = touches.length === 1 && !nearEdge ? touch : null;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={({ changedTouches }) => {
        const origin = start.current;
        start.current = null;
        if (!origin) return;
        const dx = changedTouches[0].clientX - origin.clientX;
        const dy = changedTouches[0].clientY - origin.clientY;
        if (Math.abs(dx) > Math.max(52, 1.5 * Math.abs(dy))) {
          (dx < 0 ? forward : back).current?.click();
        }
      }}
    >
      <nav className={styles.navigation} aria-label="Journal">
        <Link href={search.href("/#journal")} className="dx-textlink">
          <Icon name="back" /> The journal
        </Link>
        <div className={styles.pager}>
          <Link
            ref={back}
            {...link(previous)}
            aria-label={`Previous story, ${previous.neighborhood}`}
            aria-keyshortcuts="ArrowLeft"
          >
            <Icon name="back" />
          </Link>
          <span>{index + 1} / {stories.length}</span>
          <Link
            ref={forward}
            {...link(next)}
            aria-label={`Next story, ${next.neighborhood}`}
            aria-keyshortcuts="ArrowRight"
          >
            <Icon name="next" />
          </Link>
        </div>
      </nav>
      <div className={styles.spread}>
        <Scene story={story} large />
        <div>
          <p className="dx-kicker">{story.time} · {story.neighborhood}</p>
          <h1 className={`dx-title ${styles.title}`}>
            {story.title} <em>{story.accent}</em>
          </h1>
          <p className={styles.intro}>{story.text}</p>
          <ol className={styles.stops}>
            {story.stops.map((stop) => (
              <li key={stop.url}>
                <h2>
                  <a href={stop.url}>
                    {stop.name} <Icon name="arrow" />
                  </a>
                </h2>
                <p>{stop.tip}</p>
              </li>
            ))}
          </ol>
          {car ? (
            <div className={styles.pick}>
              <div>
                <h2>Our pick for the drive</h2>
                <p>{story.match}</p>
              </div>
              <VehicleCard car={car} />
            </div>
          ) : (
            <Link className="dx-primary" href={search.href("/miami/concierge", { source: "journal" })}>
              Ask for a recommendation <LinkArrow />
            </Link>
          )}
          <Link className={`dx-textlink ${styles.next}`} {...link(next)}>
            Next stop · {next.neighborhood} <LinkArrow />
          </Link>
        </div>
      </div>
    </article>
  );
}
