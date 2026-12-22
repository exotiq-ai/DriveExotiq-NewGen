"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { Walkthrough } from "@/lib/miami/server/walkthrough";
import { listingDetails, type MiamiCar } from "@/lib/miami/catalog";
import { cityPickupOptions, validRequestedCity } from "@/lib/miami/city-request";
import { addDays, formatDay } from "@/lib/miami/dates";
import { isRemoved, startingRate, tripDays } from "@/lib/miami/quotes";
import { trackInquiry, trackMiami } from "@/lib/miami/analytics";
import { useMiami } from "./MiamiProvider";
import { usePickup } from "@/components/miami/usePickup";
import { VehicleCard } from "./VehicleCard";
import { FleetImage } from "./FleetImage";
import { DatePicker } from "./DatePicker";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { Icon } from "./Icon";
import { SubmitAction } from "@/components/ui/SubmitAction";
import { Arrow, EmailField, useScreen, useSubmission } from "./GuestForm";
import { requestedCar } from "./guest";
import s from "./Guest.module.css";

const DeskWalkthrough = dynamic(() =>
  import("@/components/miami-desk/DeskWalkthrough").then((m) => m.DeskWalkthrough),
);
type View = "request" | "rari" | "receipt" | "offers" | "desk";
const deliveryRequests = ["Hotel delivery request", "Airport delivery request"];
const pickupAreas = ["Flexible in the Miami area", "Miami", "Miami Beach", "Aventura", "Design District", "Brickell", ...deliveryRequests];
const channels = { email: "Email", sms: "Text", phone: "Phone call" };

export function Concierge({
  local = false,
  teamReview = false,
  cityRequest = false,
  tampaListing,
}: {
  local?: boolean;
  teamReview?: boolean;
  cityRequest?: boolean;
  tampaListing?: { label: string; slug: string };
}) {
  const query = useSearchParams();
  // A navigation to a different car starts a new brief. Choosing dates leaves
  // the draft intact, including the renter’s reply preferences.
  const car = cityRequest ? "" : query.get("car") || "";
  const q = cityRequest ? tampaListing?.label || "" : query.get("q") || "";
  const initialCity = cityRequest && query.get("city") === "tampa" ? "Tampa, FL" : "";
  const via = cityRequest ? "city-request" : query.get("source") || "";
  const { assisted } = useMiami();
  const showRari = !cityRequest && !assisted && query.get("rari") === "1";
  const similar = via === "vehicle" && query.get("similar") === "1";
  const topic = tampaListing || (via === "vehicle" && car && !similar) ? query.get("topic") : null;
  const question = topic === "deposit"
    ? "How much is the pickup deposit, and which payment methods do you accept?"
    : topic === "mileage"
      ? "How many miles are included each day, and what does each extra mile cost?"
      : "";
  return (
    <Request
      key={JSON.stringify([cityRequest, initialCity, car, q, showRari, similar, via, question, tampaListing?.slug])}
      question={question}
      tampaSlug={tampaListing?.slug}
      cityRequest={cityRequest}
      initialCity={initialCity}
      carId={car}
      query={q}
      via={via}
      showRari={showRari}
      similar={similar}
      local={local}
      teamReview={teamReview}
    />
  );
}

function Request({
  cityRequest,
  initialCity,
  carId,
  query,
  question,
  tampaSlug,
  via,
  showRari,
  similar,
  local,
  teamReview,
}: {
  cityRequest: boolean;
  initialCity: string;
  carId: string;
  query: string;
  question: string;
  tampaSlug?: string;
  via: string;
  showRari: boolean;
  similar: boolean;
  local: boolean;
  teamReview: boolean;
}) {
  const miami = useMiami();
  const { cars, start, end, mode, href, assisted, requestDraft } = miami;
  const preview = mode === "preview";
  const chosen = cityRequest ? undefined : cars.find((car) => car.id === carId);
  const pickupOptions = cityRequest ? cityPickupOptions : pickupAreas;
  const [city, setCity] = useState(initialCity);
  const [checkCity, setCheckCity] = useState(false);
  const cityField = useRef<HTMLInputElement>(null);
  const invalidCity = cityRequest && checkCity && !validRequestedCity(city.trim());
  const [view, setView] = useState<View>(preview && showRari ? "rari" : "request");
  const [preference, setPreference] = useState(chosen?.name || query.slice(0, 120));
  const [pickup, setPickup] = useState<string>(pickupOptions[0]);
  const asking = !!question && !!(chosen || tampaSlug);
  const [notes, setNotes] = useState(asking ? question : "");
  const [flexible, setFlexible] = useState(similar);
  useEffect(() => {
    if (via === "no-match" && !carId && requestDraft.current) setPreference(requestDraft.current);
    requestDraft.current = "";
  }, [via, carId, requestDraft]);
  const [person, setPerson] = useState(false);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<keyof typeof channels>("email");
  const replyBy = channel === "phone" ? "phone" : channels[channel].toLowerCase();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reply, setReply] = useState<{
    preview: boolean;
    pending?: boolean;
    requestId?: string;
    walkthrough?: Walkthrough;
    dates: string;
  }>();
  const { send, pending, error, setError } = useSubmission("inquiries");
  const screen = useScreen(view);
  // A city request or a search for a replacement from a retired listing
  // stays with the concierge. Do not auto-select a Miami car by name.
  const match = cityRequest || (similar && !carId) ? undefined : requestedCar(cars, preference, carId);
  const listing = match && !isRemoved(match, miami) ? match : undefined;
  const location = usePickup("miami", miami.sample ? undefined : listing);
  const requested = location?.missing ? undefined : listing;
  const unavailable = !!match && !requested;
  const listedPickup = location?.pickup && `Listed pickup in ${location.pickup.city}, ${location.pickup.state}`;
  // Keep the photo and title steady while the guest types. Matching and
  // submission above and below always use the current value, even on Enter.
  const [editing, setEditing] = useState<{
    car?: MiamiCar;
    pickup?: string | null;
    loading: boolean;
  }>();
  const featured = editing ? editing.car : requested;
  const featuredPickup = editing ? editing.pickup : listedPickup;
  const checkingPickup = editing ? editing.loading : location === undefined;
  // Range separators vary across browser and server ICU versions.
  const dates =
    start && end
      ? formatDay(start) +
        (start.slice(0, 4) !== end.slice(0, 4) ? ", " + start.slice(0, 4) : "") +
        " – " +
        formatDay(end) +
        ", " +
        end.slice(0, 4)
      : "Dates open";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!start || !end) return setError("Choose your pickup and return dates first.");
    if (cityRequest && !validRequestedCity(city.trim())) {
      setCheckCity(true);
      cityField.current?.focus();
      return;
    }
    if (!preference.trim() || !name.trim()) return setError("Enter your preferred car and your name.");
    if (unavailable && !flexible)
      return setError("Change your preferred car or select “I’m open to a similar car.”");
    if (
      channel !== "email" &&
      (!/^\+?[\d() .-]+$/.test(phone.trim()) || !/^\d{10,15}$/.test(phone.replace(/\D/g, "")))
    ) {
      return setError("Enter a phone number with 10 to 15 digits, including your area code.");
    }
    const source = ["home", "collection", "vehicle", "garage", "journal", "no-match"].includes(via)
      ? via
      : "concierge";
    // City requests have no Miami ID. Retain the partner's exact reference
    // only while the guest is asking about the original Tampa listing.
    const reference = tampaSlug && city.trim() === initialCity && preference.trim() === query ? " · " + tampaSlug : "";
    const result = await send({
      name: name.trim(),
      email: email.trim(),
      channel,
      consent: true,
      start,
      end,
      phone: channel === "email" ? undefined : phone.trim(),
      ...(cityRequest ? { requestedCity: city.trim() } : { carId: requested?.id }),
      preference: preference.trim().slice(0, 120 - reference.length) + reference,
      pickup,
      flexible,
      notes: notes.trim() || undefined,
      source: cityRequest ? "city-request" : source,
      website: new FormData(e.currentTarget).get("website"),
    });
    if (!result) return;
    setReply({ ...result, dates });
    setView("receipt");
    if (!result.preview && !result.pending) trackInquiry(cityRequest, Boolean(start && end), requested?.id);
  }

  function handoff(similar: boolean) {
    if (!preference.trim()) setPreference("Convertible");
    if (similar) setFlexible(true);
    setPerson(true);
    setView("request");
    trackMiami("rari_handoff", {});
  }

  const noteField = (
    <label className={s.field}>
      {asking ? "Your question" : "Anything else? · Optional"}
      <textarea
        rows={asking ? 3 : 2}
        maxLength={140}
        placeholder={requested ? "Will two carry-ons fit?" : "A convertible would be ideal"}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
    </label>
  );
  const offers: MiamiCar[] = [];
  if (!cityRequest && preview && !assisted && reply?.preview) {
    const days = tripDays(miami);
    const category =
      requested?.type ||
      (/suv/i.test(preference) ? "SUVs" : /convertible/i.test(preference) ? "Convertibles" : "");
    const eligible = cars.filter(
      (car) =>
        car.name.toLowerCase() !== preference.trim().toLowerCase() &&
        !isRemoved(car, miami) &&
        !miami.busy.includes(car.id) &&
        days >= car.minDays &&
        car.daily > 0,
    );
    for (const car of [...eligible.filter((item) => item.type === category), ...eligible]) {
      if (offers.some((item) => item.name === car.name)) continue;
      offers.push(car);
      if (offers.length === 2) break;
    }
  }
  const back = (
    <button className={s.back} onClick={() => setView("request")}>
      <Arrow back /> Concierge
    </button>
  );

  if (local && preview && view === "desk" && reply?.walkthrough) {
    return (
      <DeskWalkthrough
        capture={reply.walkthrough}
        initial="staff"
        onReturn={(walkthrough) => {
          setReply({ ...reply, walkthrough });
          setView("receipt");
        }}
      />
    );
  }

  return (
    <div ref={screen} className={"dx-wrap " + s.page + (cityRequest ? " ph-no-capture" : "")}>
      {view === "rari" && preview ? (
        <>
          {back}
          <div className={s.split}>
            <div className={s.stack}>
              <div>
                <div className="dx-kicker">Rari · AI voice concierge</div>
                <h1 tabIndex={-1} className="dx-title">
                  Let’s talk <em>Miami.</em>
                </h1>
              </div>
              <div className={s.wave} aria-hidden>
                {Array.from({ length: 49 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      height:
                        Math.round(
                          4 + Math.abs(Math.sin(i * 0.71) * Math.sin(i * 0.14) * Math.sin(i * 0.24)) * 93,
                        ) + "%",
                    }}
                  />
                ))}
              </div>
              <small>Voice concept · Sample transcript · Microphone off</small>
              <p>
                Rari can collect your preferences. A person checks availability and pricing before you receive
                an offer.
              </p>
            </div>
            <div className={s.box + " " + s.stack}>
              <div>
                <small>Rari · AI</small>Hi, I’m Rari, Drive Exotiq’s AI concierge. I have Miami, {dates}. What
                are you hoping to drive?
              </div>
              <div className={s.bubble}>
                I’m looking for {preference.trim() || "a convertible"} near{" "}
                {pickup}.
              </div>
              <div>
                <small>Rari · AI</small>Let’s pass your car, dates and pickup area to the team. Would you like
                to include a second choice?
              </div>
              <button className="dx-pill" onClick={() => handoff(true)}>
                I’m open to a similar car
              </button>
              <button className={"dx-primary " + s.cta} onClick={() => handoff(false)}>
                Continue with a person <Arrow />
              </button>
            </div>
          </div>
        </>
      ) : view === "offers" && preview && reply?.preview ? (
        <>
          <button className={s.back} onClick={() => setView("receipt")}>
            <Arrow back /> Your inquiry
          </button>
          <div className={s.stack}>
            <div>
              <div className="dx-kicker">Sample reply · Drive Exotiq team</div>
              <h1 tabIndex={-1} className="dx-title">
                Other options <em>in Miami.</em>
              </h1>
            </div>
            <p>
              For {reply.dates}, here’s how we’d follow up if we couldn’t confirm the {preference.trim()}.
            </p>
            <div className={s.options}>
              {offers.map((car) => (
                <VehicleCard key={car.id} car={car} />
              ))}
            </div>
            <small>Sample options only. No car is on hold.</small>
            <button className="dx-textlink" onClick={() => setView("request")}>
              Refine my inquiry <Arrow />
            </button>
          </div>
        </>
      ) : view === "receipt" && reply ? (
        <div className={s.split}>
          <div className={s.stack}>
            <span className={s.tick} aria-hidden>
              ✓
            </span>
            <div>
              <div className="dx-kicker">Concierge · {reply.preview ? "Preview only" : "Drive Exotiq"}</div>
              <h1 tabIndex={-1} className="dx-title">
                {cityRequest ? "City request" : "Inquiry"} <em>{reply.preview ? "preview." : "received."}</em>
              </h1>
            </div>
            <p>
              {reply.preview
                ? "Your details passed the preview check. No inquiry was sent to the team."
                : reply.pending
                  ? "Your inquiry is saved. Your email receipt may be delayed. There’s no need to submit again."
                  : cityRequest
                    ? `Check your inbox for a copy. We’ll ask local partners what’s available for your dates and reply by ${replyBy}.`
                    : `Check your inbox for a copy. We’ll ask our partners about availability and the full trip total, then reply by ${replyBy}.`}
            </p>
            <small>This inquiry is for assistance only. No car has been reserved and no payment has been taken.</small>
            {!reply.preview && (
              <small>
                Need to make a change? Reply to your receipt or email{" "}
                <a className="underline" href="mailto:help@driveexotiq.com">help@driveexotiq.com</a>{" "}
                with your inquiry reference.
              </small>
            )}
            {local && reply.preview && reply.walkthrough && (
              <button className={"dx-primary " + s.cta} type="button" onClick={() => setView("desk")}>
                See what the team receives <Arrow />
              </button>
            )}
            {reply.preview && preview && offers.length > 0 && (
              <button className={"dx-primary " + s.cta} onClick={() => setView("offers")}>
                Preview the team’s reply <Arrow />
              </button>
            )}
            <Link className="dx-textlink" href={href(cityRequest && !miami.sample ? "/florida" : "/miami")}>
              {cityRequest && !miami.sample ? "Explore Florida" : "Explore Miami"} <LinkArrow />
            </Link>
          </div>
          <div className={s.box + " " + s.stack}>
            <h2>{preference.trim()}</h2>
            {requested && listingDetails(requested) && <small>{listingDetails(requested)}</small>}
            <div>
              {cityRequest ? city.trim() : listedPickup || "Miami area"} · {reply.dates}
            </div>
            <div className={s.line}>
              <small>Preferred pickup or delivery</small>
              {pickup}
            </div>
            <div className={s.line}>
              <small>Preferred reply</small>
              {channels[channel]}
            </div>
            <div className={s.line}>
              <small>Similar cars</small>
              {flexible ? "Yes" : "Exact choice only"}
            </div>
            {notes && <small>{notes}</small>}
            {!reply.preview && reply.requestId && (
              <small style={{ overflowWrap: "anywhere" }}>Inquiry reference · {reply.requestId}</small>
            )}
            {reply.preview && (
              <button className="dx-textlink" onClick={() => setView("request")}>
                Edit inquiry <Arrow />
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <Link className={s.back} href={tampaSlug ? href("/florida", { city: "tampa" }) :
            cityRequest ? href("/#featured", { city: "other" }) : href("/miami")}>
            <Arrow back /> {tampaSlug ? "Tampa cars" : cityRequest ? "Change location" : "Miami collection"}
          </Link>
          <div className={`${s.split} ${cityRequest ? s.cityRequest : s.request}`}>
            <div className={s.intro}>
              <div>
                <div className="dx-kicker">Drive Exotiq · Concierge</div>
                <h1 tabIndex={-1} className="dx-title">
                  {tampaSlug ? (
                    <>Ask about a <em>Tampa rental</em></>
                  ) : cityRequest ? (
                    <>
                      Request a <em>city</em>
                    </>
                  ) : featured ? (
                    <>
                      {featured.brand} <em>{featured.model}</em>
                    </>
                  ) : (
                    <>
                      What would you <em>like to drive?</em>
                    </>
                  )}
                </h1>
              </div>
              {featured && (
                <figure className={s.selection}>
                  <div className={s.photo}>
                    <FleetImage
                      key={featured.id}
                      car={featured}
                      sizes="(max-width: 800px) 35vw, 43vw"
                      priority
                    />
                  </div>
                  <figcaption className={s.caption}>
                    <div>
                      {[listingDetails(featured), startingRate(featured)].filter(Boolean).join(" · ")}
                      {!miami.sample && (
                        <small role="status" className={s.pickup}>
                          {checkingPickup ? (
                            <><BusyMark /> Checking pickup…</>
                          ) : featuredPickup || "Pickup location on request"}
                        </small>
                      )}
                    </div>
                    <Link className="dx-textlink" href={href("/miami/" + featured.id)}>
                      View car and pricing <LinkArrow />
                    </Link>
                  </figcaption>
                </figure>
              )}
              <p>
                {asking
                  ? "We’ll check with the rental partner. This inquiry won’t reserve the car."
                  : cityRequest
                  ? "Tell us your pickup city and preferred car. We’ll check your dates with local rental partners and get back to you."
                  : person
                    ? "Review your details before sending them to our team."
                    : featured
                      ? "We’ll check availability, pricing and delivery for your dates."
                      : "We can check availability, pricing and delivery, even for cars outside the Miami collection."}
              </p>
              {local && preview && (
                <div className={s.box + " " + s.stack}>
                  <div>
                    <div className="dx-kicker">{teamReview ? "Drive Exotiq team review" : "Local walkthrough"}</div>
                    <p>
                      {teamReview
                        ? "Use fictional details to try the staff inbox. This exercise stays in your browser."
                        : "Use sample details to see the guest receipt, staff alert and staff inbox."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="dx-pill"
                    onClick={() => {
                      if (!start || !end) {
                        const from = addDays(miami.today, 10);
                        miami.setDates(from, addDays(from, 2));
                      }
                      if (!preference.trim()) setPreference("Ferrari Purosangue");
                      if (cityRequest && !city.trim()) setCity("Orlando, FL");
                      setName("Avery Morgan");
                      setEmail("avery@example.test");
                      setChannel("email");
                      setPhone("");
                      setPickup(deliveryRequests[0]);
                      setNotes(
                        cityRequest
                          ? "Hotel delivery around 10 AM. Please confirm the fee."
                          : "Miami Beach around 10 AM. Please confirm the delivery fee.",
                      );
                      setError("");
                    }}
                  >
                    Fill sample details
                  </button>
                </div>
              )}
              {!cityRequest && preview && !assisted && !person && (
                <div className={s.box + " " + s.line}>
                  <div>
                    <h2>
                      Meet <em>Rari.</em>
                    </h2>
                    <small>AI voice concierge · Concept</small>
                  </div>
                  <button className="dx-pill" onClick={() => setView("rari")}>
                    <svg
                      aria-hidden
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.65"
                      viewBox="0 0 24 24"
                    >
                      <path d="M3 10v4m4-7v10m5-14v18m5-13v8m4-6v4" />
                    </svg>{" "}
                    Try Rari
                  </button>
                </div>
              )}
              {asking ? null : cityRequest ? (
                <small>
                  Availability depends on local partners. This request doesn’t reserve a car or authorize a
                  charge.
                </small>
              ) : (
                <small>
                  Sending an inquiry doesn’t request a reservation.
                  {!miami.sample && " To book, choose a car and continue to Exotiq."}
                </small>
              )}
            </div>
            <form
              method="post"
              onSubmit={submit}
              aria-label={cityRequest ? "City request" : "Miami concierge inquiry"}
              className={s.inquiry}
            >
              <fieldset disabled={pending} className={s.stack}>
                {asking && noteField}
                {cityRequest && (
                  <div className={s.field}>
                    <label htmlFor="requested-city">City and state or country</label>
                    <input
                      id="requested-city"
                      ref={cityField}
                      required
                      minLength={2}
                      maxLength={80}
                      autoComplete="off"
                      autoCapitalize="words"
                      placeholder="Orlando, FL"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      onBlur={() => setCheckCity(true)}
                      aria-invalid={invalidCity}
                      aria-describedby={invalidCity ? "requested-city-error" : undefined}
                    />
                    {invalidCity && (
                      <div role="alert" id="requested-city-error" className={s.error}>
                        Enter a city and its state or country, like Orlando, FL.
                      </div>
                    )}
                  </div>
                )}
                <div className={s.row}>
                  Trip dates <DatePicker />
                </div>
                <label className={s.field}>
                  Preferred car
                  <input
                    required
                    maxLength={120}
                    autoComplete="off"
                    placeholder="Ferrari 488 Spider"
                    value={preference}
                    onFocus={() => setEditing({ car: requested, pickup: listedPickup, loading: location === undefined })}
                    onBlur={() => setEditing(undefined)}
                    onChange={(e) => setPreference(e.target.value)}
                  />
                </label>
                {unavailable && (
                  <small role="status">
                    This listing is unavailable. Choose another car or let us look for a similar one.
                  </small>
                )}
                {carId && !chosen && (
                  <small>We couldn’t open that listing. We’ll use your preferred car as a search request.</small>
                )}
                <label className={s.field}>
                  {cityRequest ? "Pickup or delivery" : "Pickup area or delivery"}
                  <span className={s.select}>
                    <select value={pickup} onChange={(e) => setPickup(e.target.value)}>
                      {pickupOptions.map((place) => (
                        <option key={place}>{place}</option>
                      ))}
                    </select>
                    <Icon name="next" />
                  </span>
                </label>
                {!cityRequest && !deliveryRequests.includes(pickup) && (
                  <small>We’ll confirm your preferred pickup location and any additional fee.</small>
                )}
                {deliveryRequests.includes(pickup) && (
                  <small role="status">
                    Our team will check delivery availability and confirm any fee with you. We’ll ask for the
                    exact location when we follow up.
                  </small>
                )}
                {!asking && noteField}
                <label className={s.check}>
                  <input type="checkbox" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} />
                  I’m open to a similar car.
                </label>
                <div className={s.pair}>
                  <label className={s.field}>
                    Name
                    <input
                      required
                      autoComplete="name"
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label className={s.field}>
                    How should we reply?
                    <span className={s.select}>
                      <select
                        value={channel}
                        onChange={(e) => setChannel(e.target.value as keyof typeof channels)}
                      >
                        {Object.entries(channels).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <Icon name="next" />
                    </span>
                  </label>
                </div>
                <EmailField value={email} onChange={setEmail} />
                <small>
                  {preview ? "In the live service, we send" : "We send"} one email receipt per inquiry. Our
                  team follows up by {replyBy}.
                </small>
                {channel !== "email" && (
                  <label className={s.field}>
                    Phone number
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </label>
                )}
                <input type="text" name="website" hidden tabIndex={-1} autoComplete="off" />
                <label className={s.check}>
                  <input key={channel} required type="checkbox" />I agree to be contacted about this trip by{" "}
                  {channels[channel].toLowerCase()}.
                </label>
                {preview && <small>Preview only. Use sample details. Nothing will be sent.</small>}
                {error && (
                  <div role="alert" className={s.error}>
                    {error}
                  </div>
                )}
                <SubmitAction
                  className={"dx-primary " + s.cta}
                  pending={pending}
                  progress={preview ? "Checking details…" : "Sending…"}
                  label={preview ? "Preview inquiry" : asking ? "Send question" : cityRequest ? "Send city request" : "Send inquiry"}
                  prerequisite={start && end ? undefined : {
                    label: "Add trip dates",
                    icon: <Icon name="date" />,
                    onClick: (event) => event.currentTarget.form
                      ?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
                      ?.click(),
                  }}
                />
              </fieldset>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
