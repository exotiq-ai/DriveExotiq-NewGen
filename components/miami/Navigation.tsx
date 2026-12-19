"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Emblem from "@/components/ui/Emblem";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import { useMiami } from "./MiamiProvider";
import { Icon } from "./Icon";
import { LinkArrow, NavigationProgress } from "./ActionFeedback";

function Brand() {
  const { href } = useMiami();
  return (
    <Link className="dx-logo" href={href("/")} aria-label="DriveExotiq home">
      <Emblem />
      <span>
        <b>drive</b>exotiq
      </span>
    </Link>
  );
}

export function MiamiHeader() {
  const path = usePathname();
  const params = useSearchParams();
  const { mode, saved, href, sample } = useMiami();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.close();
  }, [path, params]);
  const statewide = path === "/florida" || path === "/request-city";
  const garageName = statewide ? "Miami Garage" : "My Garage";
  const items = [
    [statewide ? "Miami cars" : "Explore cars", href("/miami")],
    ["How it works", href("/#how-it-works")],
    ["The journal", href("/#journal")],
    ["Drives", "/drives"],
  ];
  const help = statewide
    ? href("/request-city")
    : href("/miami/concierge", { source: path === "/" ? "home" : "concierge" });
  const garage = href("/miami/garage");
  const current = (url: string) => (url.split(/[?#]/)[0] === path && path !== "/" ? "page" : undefined);
  return (
    <header className="dx-top" id="top">
      <div className="dx-top-inner">
        <Brand />
        <nav aria-label="Main">
          {items.map(([name, url]) => (
            <Link key={name} href={url} aria-current={current(url)}>
              {name}
              <NavigationProgress />
            </Link>
          ))}
        </nav>
        <div className="dx-top-right">
          <Link
            className="dx-saved"
            href={garage}
            aria-current={current(garage)}
            aria-label={garageName + ", " + saved.length + " saved"}
            data-saved={saved.length > 0}
          >
            <Icon name="heart" />
            <span>{garageName}</span>
            {saved.length || null}
            <NavigationProgress />
          </Link>
          <Link href={help} className="dx-pill" aria-current={current(help)}>
            Concierge <LinkArrow />
          </Link>
          <button
            type="button"
            className="dx-burger"
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => ref.current?.showModal()}
          >
            <Icon name="menu" />
          </button>
        </div>
      </div>
      <dialog
        className="dx-menu"
        ref={ref}
        aria-label="Menu"
        onClick={(e) => {
          const target = e.target as Element;
          // Keep the tapped row visible while its route loads. A hash-only
          // change doesn't update the pathname, so close that menu here.
          if (target === ref.current || target.closest("button") || target.closest("a")?.pathname === path) {
            ref.current?.close();
          }
        }}
      >
        <div className="dx-drawer">
          <div className="dx-flex">
            <Brand />
            <button type="button" className="dx-burger" aria-label="Close menu">
              <Icon name="close" />
            </button>
          </div>
          {[...items, [garageName, garage], ["Concierge", help]].map(([name, url]) => (
            <Link key={name} href={url} aria-current={current(url)}>
              {name}
              <LinkArrow />
            </Link>
          ))}
          {mode === "preview" && (
            <p>Private preview · {!sample ? "Booking opens the live Exotiq site" : "Checkout off"}</p>
          )}
        </div>
      </dialog>
    </header>
  );
}

export function MiamiFooter() {
  const { mode, href, sample } = useMiami();
  const path = usePathname();
  const home = path === "/";
  const statewide = path === "/florida" || path === "/request-city";
  return (
    <footer className={"dx-footer" + (home ? " dx-footer-blue" : "")}>
      <div className="dx-wrap">
        {home && (
          <div className="dx-flex dx-farewell">
            <h2 className="dx-title">
              See you <em>out there.</em>
            </h2>
            <Link href={href("/miami")} className="dx-primary">
              Explore Miami <LinkArrow />
            </Link>
          </div>
        )}
        <div className="dx-flex">
          <Brand />
          <nav aria-label="More from Drive Exotiq">
            <Link href={href("/miami/garage")}>{statewide ? "Miami Garage" : "My Garage"}</Link>
            <Link href={href(statewide ? "/request-city" : "/miami/concierge")}>Concierge</Link>
            <Link href={href("/#waitlist")}>Miami updates</Link>
            <Link href="/blog">All stories</Link>
            <Link href="/sponsor">Partnerships</Link>
          </nav>
          <a href="#top">Back to top ↑</a>
        </div>
        <div className="dx-flex dx-legal">
          <span>
            {mode === "preview"
              ? "Team preview · Concierge and email forms are simulated." +
                (!sample ? " Booking opens the live Exotiq site." : " Checkout is off.")
              : "© Drive Exotiq · An Exotiq Inc. brand"}
          </span>
          <nav aria-label="Policies">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/sms">SMS</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/dmca">DMCA</Link>
            <CookieSettingsButton />
          </nav>
        </div>
      </div>
    </footer>
  );
}
