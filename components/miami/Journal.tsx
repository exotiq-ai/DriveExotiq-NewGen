"use client";

import Link from "next/link";
import EditorialImage from "@/components/EditorialImage";
import { stories, type MiamiStory } from "@/lib/miami/stories";
import { editorialPicks } from "@/lib/miami/merchandising";
import { trackMiami } from "@/lib/miami/analytics";
import { useMiami } from "./MiamiProvider";
import { Icon } from "./Icon";
import { VehicleCard } from "./VehicleCard";

function Scene({ story, large = false }: { story: MiamiStory; large?: boolean }) {
  return (
    <div className="dx-scene">
      <EditorialImage
        src={"/media/miami/" + story.image + ".webp"}
        alt={large ? story.neighborhood + ", Miami, Florida" : ""}
        width={880}
        height={1100}
        sizes={large ? "(max-width:767px) 90vw, 43vw" : "(max-width:767px) 90vw, 30vw"}
        priority={large}
      />
      <span>{story.time}</span>
    </div>
  );
}

export function Journal() {
  const search = useMiami();
  const { picks } = editorialPicks(search);
  return (
    <section className="dx-section dx-paper" id="journal" aria-labelledby="miami-journal">
      <div className="dx-wrap">
        <div className="dx-flex dx-section-head">
          <div>
            <p className="dx-kicker">The journal &nbsp; / &nbsp; Miami, FL</p>
            <h2 className="dx-title" id="miami-journal">
              A day in <em>Miami.</em>
            </h2>
          </div>
          <p>Three stops, from the first cafecito to the last table on the river.</p>
        </div>
        <div className="dx-three">
          {stories.map((story) => (
            <Link
              key={story.slug}
              href={search.href("/miami/journal/" + story.slug)}
              className="dx-place"
              onClick={() => trackMiami("story_opened", { car_id: picks.find((c) => c.id === story.car)?.id })}
            >
              <Scene story={story} />
              <h3>
                {story.neighborhood} <Icon name="arrow" />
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
  const search = useMiami();
  const car = editorialPicks(search).picks.find((c) => c.id === story.car);
  const next = stories[(stories.findIndex((s) => s.slug === story.slug) + 1) % stories.length];
  return (
    <article className="dx-wrap dx-story">
      <Link href={search.href("/#journal")} className="dx-textlink">
        ← The journal
      </Link>
      <div className="dx-split">
        <Scene story={story} large />
        <div>
          <p className="dx-kicker">{story.neighborhood} · Miami</p>
          <h1 className="dx-title">
            {story.title} <em>{story.accent}</em>
          </h1>
          <p className="dx-body">{story.text}</p>
          {car ? (
            <div className="dx-pick">
              <VehicleCard car={car} />
              <p>{story.match}</p>
            </div>
          ) : (
            <Link
              className="dx-primary"
              href={search.href("/miami/concierge", { source: "journal" })}
            >
              Ask for a recommendation <Icon name="arrow" />
            </Link>
          )}
          <Link className="dx-textlink" href={search.href("/miami/journal/" + next.slug)}>
            Next stop · {next.neighborhood} <Icon name="arrow" />
          </Link>
        </div>
      </div>
    </article>
  );
}
