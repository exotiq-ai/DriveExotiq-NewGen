"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Walkthrough } from "@/lib/miami/server/walkthrough";
import { formatDay } from "@/lib/miami/dates";
import { listingDetails } from "@/lib/miami/catalog";
import { useMiami } from "@/components/miami/MiamiProvider";
import { FleetImage } from "@/components/miami/FleetImage";
import Inbox from "./Inbox";
import s from "./Walkthrough.module.css";

const views = { guest: "Guest receipt", staff: "Staff alert", desk: "Staff inbox" };
type View = keyof typeof views;

export function DeskWalkthrough({
  capture,
  initial,
  onReturn,
}: {
  capture: Walkthrough;
  initial: View;
  onReturn?: (current: Walkthrough) => void;
}) {
  const { cars } = useMiami();
  const [view, select] = useState(initial);
  const [item, setItem] = useState(capture.item);
  const car = cars.find((candidate) => candidate.id === item.listing_slug);
  const message = view === "desk" ? null : capture[view];
  const emailFrame = useRef<HTMLIFrameElement>(null);
  const { payload } = item;
  const help = "help@driveexotiq.com";

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);

  useEffect(() => {
    const frame = emailFrame.current;
    if (!frame) return;
    const openRequest = (event: Event) => {
      event.preventDefault();
      select("desk");
    };
    // The initial document may already be loaded on a direct preview link.
    // Follow the email's height as it reflows on rotation or zoom.
    const observer = new ResizeObserver(() => {
      const body = frame.contentDocument?.body;
      if (body) frame.style.height = body.offsetHeight + 2 + "px";
    });
    let action: Element | null = null;
    const attach = () => {
      const body = frame.contentDocument?.body;
      if (!body) return;
      observer.disconnect();
      observer.observe(body);
      action?.removeEventListener("click", openRequest);
      action = body.querySelector('a[href="#desk"]');
      action?.addEventListener("click", openRequest);
    };
    attach();
    frame.addEventListener("load", attach);
    return () => {
      frame.removeEventListener("load", attach);
      action?.removeEventListener("click", openRequest);
      observer.disconnect();
    };
  }, [message]);

  return (
    <section className={s.walk + " dx-wrap ph-no-capture"} aria-label="Drive Exotiq concierge walkthrough">
      <div className={s.top}>
        <div>
          {onReturn ? (
            <button type="button" className={s.back} onClick={() => onReturn({ ...capture, item })}>
              ← Guest preview
            </button>
          ) : (
            <Link className={s.back} href="/miami">
              ← Miami collection
            </Link>
          )}
          <h1>
            Inquiry <em>walkthrough</em>
          </h1>
        </div>
        <div className={s.views} role="group" aria-label="Walkthrough view">
          {(Object.keys(views) as View[]).map((key) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => select(key)}>
              {views[key]}
            </button>
          ))}
        </div>
      </div>
      {message ? (
        <div className={s.columns}>
          <aside className={s.summary}>
            {car && (
              <div className={s.photo}>
                <FleetImage car={car} priority sizes="(max-width: 800px) 86vw, 30vw" />
              </div>
            )}
            <div className={s.caption}>
              {payload.requestedCity || "Miami"} · {formatDay(item.pickup_date)} –{" "}
              {formatDay(item.return_date, { dateStyle: "medium" })}
            </div>
            <h2>{payload.preference || car?.name || "Custom car request"}</h2>
            {car && listingDetails(car) && <p>{listingDetails(car)}</p>}
            <p>
              {view === "guest"
                ? "The guest gets a receipt. Nothing is reserved or charged."
                : "Drive Exotiq gets a separate alert. Contact details and pickup notes stay in the staff inbox."}
            </p>
            <button
              className="dx-primary"
              type="button"
              onClick={() => select(view === "guest" ? "staff" : "desk")}
            >
              {view === "guest" ? "See staff alert" : "Open staff inbox"} <span aria-hidden>→</span>
            </button>
          </aside>
          <div className={s.email}>
            <div className={s.envelope}>
              <span className={s.caption}>Captured locally · Unsent</span>
              <dl>
                <dt>To</dt>
                <dd>{view === "guest" ? payload.email : help}</dd>
                <dt>Reply to</dt>
                <dd>{help}</dd>
              </dl>
            </div>
            <iframe
              key={view}
              ref={emailFrame}
              title={message.subject}
              sandbox="allow-same-origin"
              referrerPolicy="no-referrer"
              srcDoc={message.html}
            />
          </div>
        </div>
      ) : (
        <Inbox demo={{ item, onChange: setItem }} />
      )}
      <p className={s.note}>Local simulation · One inquiry · Changes disappear when you leave or refresh.</p>
    </section>
  );
}
