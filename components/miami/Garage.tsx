"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { listingDetails, shortlistLimit, type MiamiCar } from "@/lib/miami/catalog";
import { formatDay, validTrip } from "@/lib/miami/dates";
import { isRemoved } from "@/lib/miami/quotes";
import { editorialPicks } from "@/lib/miami/merchandising";
import { trackMiami } from "@/lib/miami/analytics";
import { useMiami } from "./MiamiProvider";
import { DatePicker } from "./DatePicker";
import { FleetImage } from "./FleetImage";
import { VehicleCard } from "./VehicleCard";
import { TripPrice } from "./TripPrice";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { SubmitAction } from "@/components/ui/SubmitAction";
import { Arrow, EmailField, useScreen, useSubmission } from "./GuestForm";
import { garagePage, shareLink, privateReturn } from "./guest";
import s from "./Guest.module.css";

type View = "list" | "email" | "share" | "inbox";
type Shortlist = { carIds: string[]; start?: string; end?: string };

function ShortlistPreview({ list }: { list: MiamiCar[] }) {
  const { start, end } = useMiami();
  return (
    <aside className={s.box + " " + s.shortlist + " " + s.stack}>
      <div>
        <div className="dx-kicker">Drive Exotiq · Miami</div>
        <h2>Your Miami shortlist</h2>
        <small>{start && end ? formatDay(start) + " – " + formatDay(end) : "Dates open"}</small>
      </div>
      {list.map((car) => (
        <div className={s.mini} key={car.id}>
          <FleetImage car={car} width={128} height={78} />
          <div>
            {car.name}
            {listingDetails(car) && <small>{listingDetails(car)}</small>}
            <div>
              <TripPrice car={car} />
            </div>
          </div>
        </div>
      ))}
      <small>Prices and availability need confirmation when you return.</small>
    </aside>
  );
}

export function Garage() {
  const context = useMiami();
  const paused = context.pausedMarkets.includes("miami");
  const { cars, saved, toggleSaved, href, mode, start, end, setDates, ready, today } = context;
  const shared = useSearchParams().get("share");
  const readOnly = shared !== null;
  const [view, setView] = useState<View>("list");
  const [message, setMessage] = useState("");
  const [showCompare, setShowCompare] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const [email, setEmail] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [delivery, setDelivery] = useState<{
    preview: boolean;
    previewLink?: string;
    pending?: boolean;
  }>();
  const { send, pending, error } = useSubmission("garage");
  const screen = useScreen(readOnly ? "shared" : view);
  const [restore, setRestore] = useState<Shortlist>();
  const restoring = useRef(false);
  const ids = readOnly ? [...new Set(shared.split(",", shortlistLimit + 1).filter(Boolean))] : saved;
  const { list, count, page, pages } = garagePage(cars, ids, readOnly ? 0 : pageIndex);
  const active = list.filter((car) => !isRemoved(car, context));
  const picks = editorialPicks(context).picks.slice(0, 3);
  const missing = ids.length - count;
  const shareURL =
    view === "share"
      ? shareLink(
          location.origin,
          cars,
          active.map((car) => car.id),
          start,
          end,
        )
      : "";

  // The private fragment never becomes a request URL, a share link or an
  // analytics property. Consume it before rendering a customer-facing link.
  useEffect(() => {
    function redeem() {
      if (!location.hash.startsWith("#garage=")) return;
      const token = location.hash.slice("#garage=".length);
      history.replaceState(history.state, "", location.pathname + location.search);
      if (readOnly || paused) return;
      setView("list");
      setMessage("Opening your saved cars…");
      fetch("/api/miami/garage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      })
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const data: Shortlist = await response.json();
          restoring.current = true;
          setRestore(data);
        })
        .catch(() =>
          setMessage(
            "We couldn’t open that link. It may have expired. Your saved cars on this device are unchanged.",
          ),
        );
    }
    redeem();
    window.addEventListener("hashchange", redeem);
    return () => window.removeEventListener("hashchange", redeem);
  }, [readOnly, paused]);

  useEffect(() => {
    if (!restore || !restoring.current || readOnly || !ready) return;
    if (!cars.length) {
      setMessage("Reopen your email link when the collection is available again.");
      return;
    }
    restoring.current = false;
    const validIds = restore.carIds.filter((id) => cars.some((car) => car.id === id));
    for (const id of validIds) if (!saved.includes(id)) toggleSaved(id, "restore");
    const outdated = !!(restore.start && restore.end && !validTrip(restore.start, restore.end, today));
    if (restore.start && restore.end && !outdated) setDates(restore.start, restore.end);
    else setDates("", "");
    setMessage(
      "Garage reopened. We kept any cars already saved on this device." +
        (outdated ? " Choose new dates for your trip." : "") +
        (validIds.length < restore.carIds.length ? " Some cars are no longer listed." : ""),
    );
  }, [restore, readOnly, cars, saved, toggleSaved, setDates, ready, today]);

  function share() {
    setCopyStatus("");
    setView("share");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareURL);
      setCopyStatus("Link copied.");
      trackMiami("shortlist_shared", { count: active.length });
    } catch {
      setCopyStatus("Select the link above and copy it to share.");
    }
  }
  async function emailList(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = await send({
      email: email.trim(),
      carIds: active.map((car) => car.id),
      start: start || undefined,
      end: end || undefined,
      marketingConsent: marketing,
      source: "garage",
      website: new FormData(e.currentTarget).get("website"),
    });
    if (!result) return;
    setDelivery(result);
    setView("inbox");
    if (!result.preview && !result.pending) trackMiami("shortlist_sent", { count: active.length });
  }
  const previewLink = delivery?.preview && privateReturn(delivery.previewLink);
  const title =
    view === "email" ? "Email my" : view === "share" ? "Share my" : delivery?.preview ? "In your" : "Your";
  const back = (
    <button className={s.back} onClick={() => setView("list")}>
      <Arrow back /> My Garage
    </button>
  );

  return (
    <div ref={screen} className={"dx-wrap " + s.page}>
      {!readOnly && view !== "list" && active.length ? (
        <>
          {back}
          <div className={s.split + " " + s.preview}>
            <div className={s.stack}>
              <div>
                <div className="dx-kicker">My Garage{mode === "preview" ? " · Preview" : ""}</div>
                <h1 className="dx-title" tabIndex={-1}>
                  {title}{" "}
                  <em>{view === "inbox" ? (delivery?.preview ? "inbox." : "shortlist.") : "Garage."}</em>
                </h1>
              </div>
              {view === "email" ? (
                <form method="post" onSubmit={emailList}>
                  <fieldset className={s.stack} disabled={pending}>
                    <p>Email yourself a private link to your saved cars and trip dates.</p>
                    <EmailField value={email} onChange={setEmail} />
                    <input hidden name="website" autoComplete="off" tabIndex={-1} />
                    <label className={s.check}>
                      <input
                        type="checkbox"
                        checked={marketing}
                        onChange={(e) => setMarketing(e.target.checked)}
                      />
                      Also send me Miami drives, new arrivals and private offers.
                    </label>
                    {error && (
                      <div role="alert" className={s.error}>
                        {error}
                      </div>
                    )}
                    <SubmitAction
                      className={"dx-primary " + s.cta}
                      pending={pending}
                      progress="Preparing…"
                      label={mode === "preview" ? "Preview email" : "Email my Garage"}
                    />
                    <small>
                      {mode === "preview"
                        ? "Preview only. No email will be sent."
                        : "Your private return link is valid for 30 days."}
                    </small>
                  </fieldset>
                </form>
              ) : view === "share" ? (
                <>
                  <p>
                    Anyone with this read-only link can see your cars and trip dates. Your contact details
                    stay private.
                  </p>
                  <label className={s.field}>
                    Read-only link
                    <input readOnly value={shareURL} onFocus={(e) => e.currentTarget.select()} />
                  </label>
                  <button className={"dx-primary " + s.cta} onClick={copy}>
                    Copy link <Arrow />
                  </button>
                  {copyStatus && <small role="status">{copyStatus}</small>}
                  <a href={shareURL} className="dx-textlink">
                    View as a friend <Arrow />
                  </a>
                </>
              ) : (
                <>
                  <p>
                    {delivery?.preview
                      ? "This is a preview. No email was sent."
                      : delivery?.pending
                        ? "Your list is saved. Email delivery is delayed. There’s no need to submit again."
                        : "Check your email for a private link to your shortlist."}
                  </p>
                  <small>
                    {marketing ? "Miami updates selected." : "You haven’t requested marketing updates."}
                  </small>
                  {previewLink && (
                    <a className={"dx-primary " + s.cta} href={previewLink}>
                      Reopen my Garage <Arrow />
                    </a>
                  )}
                </>
              )}
            </div>
            <ShortlistPreview list={active} />
          </div>
        </>
      ) : (
        <div className={s.stack}>
          {readOnly && (
            <Link className={s.back} href={href("/miami/garage")}>
              <Arrow back /> My Garage
            </Link>
          )}
          <div className={s.line}>
            <div>
              <div className="dx-kicker">{readOnly ? "Shared · Read only" : "Saved on this device"}</div>
              <h1 tabIndex={-1} className="dx-title">
                {readOnly ? (
                  <>
                    Miami <em>shortlist</em>
                  </>
                ) : (
                  <>
                    My <em>Garage</em>
                  </>
                )}
              </h1>
            </div>
            {readOnly ? (
              <small>{start && end ? formatDay(start) + " – " + formatDay(end) : "Dates open"}</small>
            ) : (
              <DatePicker />
            )}
          </div>
          {message && !readOnly && <small role="status">{message}</small>}
          {cars.length > 0 && missing > 0 && (
            <small role="status">Some cars are no longer listed. Ask the concierge for a similar car.</small>
          )}
          {paused ? (
            <div className={s.stack}>
              <h2>Miami listings are temporarily paused.</h2>
              <p>Your saved cars are unchanged. Reopen your Garage or email link when listings return.</p>
              <Link className="dx-textlink" href={href("/miami/concierge", { source: "garage" })}>
                Ask the concierge <LinkArrow />
              </Link>
            </div>
          ) : !ready && !readOnly ? (
            <small role="status"><BusyMark /> Opening your Garage…</small>
          ) : !cars.length ? (
            <div className={s.stack}>
              <h2>We can’t load the Miami collection right now.</h2>
              <p>Please try again or ask our concierge to check a car for you.</p>
              <button type="button" className="dx-textlink" onClick={() => location.reload()}>
                Try again <Arrow />
              </button>
            </div>
          ) : list.length > 0 ? (
            <>
              <div className={s.line}>
                <small>Miami · {readOnly ? list.length + " shared" : count + " saved"}</small>
                <div className={`${s.row} ${s.garageActions}`}>
                  {active.length > 1 && (
                    <button
                      className="dx-pill"
                      aria-expanded={showCompare}
                      onClick={() => setShowCompare(!showCompare)}
                    >
                      {showCompare ? "Hide comparison" : "Compare"}
                    </button>
                  )}
                  {!readOnly && active.length > 0 && (
                    <>
                      <button className="dx-pill" onClick={share}>
                        <svg
                          width="20"
                          height="20"
                          aria-hidden
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="1.65"
                          fill="none"
                        >
                          <path d="M12 15V2m-5 5 5-5 5 5M5 10H3v11h18V10h-2" />
                        </svg>
                        Share
                      </button>
                      <button className="dx-primary" onClick={() => setView("email")}>
                        <svg
                          width="20"
                          height="20"
                          aria-hidden
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="1.65"
                          fill="none"
                        >
                          <path d="M2 4h20v16H2ZM2 5l10 8L22 5" />
                        </svg>
                        Email my Garage
                      </button>
                    </>
                  )}
                </div>
              </div>
              {pages > 1 && !readOnly && (
                <div className={s.line}>
                  <small role="status">
                    Page {page + 1} of {pages} · Compare, share and email the cars on this page.
                  </small>
                  <nav aria-label="Garage pages" className={s.row}>
                    {page > 0 && (
                      <button className="dx-pill" onClick={() => setPageIndex(page - 1)}>
                        <Arrow back /> Previous
                      </button>
                    )}
                    {page + 1 < pages && (
                      <button className="dx-pill" onClick={() => setPageIndex(page + 1)}>
                        Next <Arrow />
                      </button>
                    )}
                  </nav>
                </div>
              )}
              {readOnly && pages > 1 && <small>Shared lists show up to {shortlistLimit} cars.</small>}
              {list.length > active.length && (
                <small>Only current listings can be emailed, shared or compared.</small>
              )}
              {showCompare && active.length > 1 && (
                <div className={s.table}>
                  <table aria-label="Compare saved cars">
                    <thead>
                      <tr>
                        <th>Car</th>
                        <th>Category</th>
                        <th>Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.map((car) => (
                        <tr key={car.id}>
                          <th scope="row">
                            <Link href={href("/miami/" + car.id)} className={s.listing} prefetch={false}>
                              <FleetImage car={car} width={70} height={44} />
                              <span>
                                {car.name}
                                {listingDetails(car) && <small>{listingDetails(car)}</small>}
                              </span>
                            </Link>
                          </th>
                          <td>{car.type}</td>
                          <td>
                            <TripPrice car={car} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className={s.grid}>
                {list.map((car, index) => (
                  <VehicleCard key={car.id} car={car} readOnly={readOnly} priority={index === 0} />
                ))}
              </div>
            </>
          ) : (
            <div className={s.split}>
              <div className={s.stack}>
                <h2>{readOnly ? "This shortlist is empty." : "Save your first car."}</h2>
                {!readOnly && (
                  <p>
                    Tap the heart on a car to save it here. Compare cars, share your list or email it to
                    yourself. No account needed.
                  </p>
                )}
                <div className={s.row}>
                  <Link href={href("/miami")} className="dx-primary">
                    Explore cars <LinkArrow />
                  </Link>
                  {!readOnly && mode === "preview" && !context.assisted && picks.length > 0 && (
                    <button className="dx-pill" onClick={() => picks.forEach((car) => toggleSaved(car.id))}>
                      Try a sample Garage
                    </button>
                  )}
                </div>
              </div>
              {!readOnly && picks.length > 0 && <VehicleCard car={picks[0]} priority />}
            </div>
          )}
          {!paused && (
            <div className={s.line + " " + s.footer}>
              {list.length > 0 && (
                <Link className="dx-textlink" href={href("/miami")}>
                  Explore more cars <LinkArrow />
                </Link>
              )}
              <Link
                className="dx-textlink"
                href={href("/miami/concierge", {
                  source: "garage",
                  ...(count === 1 && active.length === 1 && { car: active[0].id }),
                })}
              >
                Ask our concierge <LinkArrow />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
