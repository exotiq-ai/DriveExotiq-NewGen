"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatDay } from "@/lib/miami/dates";
import type { VehicleSnapshot } from "@/lib/miami/catalog";
import type { Pickup } from "@/lib/miami/pickup";
import Image from "next/image";
import { GuestContact } from "./GuestContact";
import s from "@/app/admin/miami/queue.module.css";
import d from "./Desk.module.css";

const states = {
  new: "New",
  checking: "Checking",
  quoted: "Quoted",
  handed_off: "Handed off",
  unfilled: "Unfilled",
  closed: "Closed",
};
const notices = { queued: "Queued", sending: "Sending", sent: "Accepted", failed: "Failed" };
const pageSize = 30;
type Row = {
  id: string;
  revision: number;
  created_at: string;
  pickup_date: string;
  return_date: string;
  listing_slug: string | null;
  source?: string | null;
  assigned_owner: string;
  status: keyof typeof states;
  first_response_at: string | null;
  unanswered: boolean;
  guest_notice: keyof typeof notices;
  staff_notice: keyof typeof notices;
};
export type Inquiry = Row & {
  resolution: string | null;
  payload: {
    name: string;
    vehicle?: VehicleSnapshot;
    pickup: string;
    listedPickup?: Pickup;
    requestedCity?: string;
    flexible: boolean;
    preference?: string;
    notes?: string;
    channel: "email" | "sms" | "phone";
    email: string;
    phone?: string;
  };
};
type Page = { items: Row[]; total: number; offset: number };
type Change =
  | { method: "POST"; body: { id: string } }
  | {
      method: "PATCH";
      body: Pick<Inquiry, "id" | "revision" | "status" | "assigned_owner"> & {
        resolution: string;
        markReplied: boolean;
      };
    };
type Demo = { item: Inquiry; onChange: (next: Inquiry) => void; teamReview?: boolean };
type Load = (offset: number, id?: string | null, change?: Change) => void;

function timestamp(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function trip(row: Row) {
  const crossesYear = row.pickup_date.slice(0, 4) !== row.return_date.slice(0, 4);
  const first = crossesYear
    ? formatDay(row.pickup_date, { dateStyle: "medium" })
    : formatDay(row.pickup_date);
  return first + " – " + formatDay(row.return_date, { dateStyle: "medium" });
}

function car(row: Row) {
  if (row.source === "city-request") return "City request";
  if (!row.listing_slug) return "Custom car request";
  return row.listing_slug
    .replace(/^mclaren-/, "McLaren-")
    .replace(/^bmw-/, "BMW-")
    .replace(/^([a-z0-9]+-.+)-(\d{1,2})$/, "$1 · #$2")
    .replaceAll("-", " ");
}

function pending(row: Row) {
  return row.guest_notice !== "sent" || row.staff_notice !== "sent";
}

function elapsed(start: string, end: number) {
  const minutes = Math.max(0, Math.floor((end - Date.parse(start)) / 60_000));
  if (minutes === 0) return "<1 min";
  if (minutes < 60) return minutes + " min";
  return Math.floor(minutes / 60) + " hr " + (minutes % 60) + " min";
}

function ReplyTime({ item }: { item: Inquiry }) {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    if (!item.unanswered) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [item.unanswered]);
  if (item.first_response_at) {
    return <span>Replied in {elapsed(item.created_at, Date.parse(item.first_response_at))}</span>;
  }
  if (!item.unanswered) return <span>No reply recorded</span>;
  return (
    <span className={d.waiting}>{now ? elapsed(item.created_at, now) + " elapsed" : "Needs reply"}</span>
  );
}

function Detail({
  item,
  busy,
  submit,
  demo,
}: {
  item: Inquiry;
  busy: boolean;
  submit: (change: Change) => void;
  demo: boolean | "team";
}) {
  const { id, status, assigned_owner, first_response_at, resolution, payload } = item;
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nextStatus = String(data.get("status"));
    if (!Object.hasOwn(states, nextStatus)) return;
    submit({
      method: "PATCH",
      body: {
        id,
        status: nextStatus as Inquiry["status"],
        assigned_owner: String(data.get("owner")).trim(),
        resolution: String(data.get("resolution")).trim(),
        markReplied: data.has("replied"),
        revision: item.revision,
      },
    });
  }

  return (
    <article className={s.detail} aria-label="Request details">
      <div>
        <div className={s.row + " " + s.meta}>
          <span>
            <b className={d.status}>{states[status]}</b> · Received {timestamp(item.created_at)} ET
          </span>
          <ReplyTime item={item} />
        </div>
        <div className={d.vehicle}>
          {payload.vehicle && <Image src={payload.vehicle.image} alt="" width={132} height={82} />}
          <div>
            {payload.requestedCity && <strong>City request · {payload.requestedCity}</strong>}
            <h3>{payload.vehicle?.name || payload.preference || car(item)}</h3>
            {payload.requestedCity && <p className={s.meta}>Check local coverage before offering a car.</p>}
            {payload.vehicle?.details && <strong>{payload.vehicle.details}</strong>}
            {item.listing_slug && <p className={s.meta}>Listing · {item.listing_slug}</p>}
          </div>
        </div>
      </div>
      <div>
        <div className={d.trip}>
          <div>
            <p className={d.caption}>Trip dates</p>
            <strong>{trip(item)}</strong>
          </div>
          {item.listing_slug && (
            <div>
              <p className={d.caption}>Listed pickup at inquiry</p>
              <strong>
                {payload.listedPickup
                  ? `${payload.listedPickup.city}, ${payload.listedPickup.state}`
                  : "Confirm with operator"}
              </strong>
            </div>
          )}
          <div>
            <p className={d.caption}>Requested pickup or delivery</p>
            <strong>{payload.pickup}</strong>
          </div>
        </div>
        <p className={s.meta}>{payload.flexible ? "Open to similar cars" : "Exact choice only"}</p>
        {payload.notes && <p className={s.note}>{payload.notes}</p>}
      </div>
      {demo === "team" ? (
        <div className={d.guest}>
          <strong>{payload.name}</strong>
          <p className={s.meta}>
            {{ email: "Email", sms: "Text", phone: "Phone" }[payload.channel]} ·{" "}
            {payload.channel === "email" ? payload.email : payload.phone} · Example only
          </p>
        </div>
      ) : (
        <GuestContact item={item} demo={demo} dates={trip(item)} />
      )}
      <form onSubmit={save} method={demo ? "dialog" : "post"}>
        <fieldset disabled={busy} className={s.stack}>
          <div className={s.fields}>
            <label>
              Owner
              <input name="owner" required maxLength={100} pattern=".*\S.*" defaultValue={assigned_owner} />
            </label>
            <label>
              Status
              <select name="status" defaultValue={status}>
                {Object.entries(states).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Outcome or booking reference
            <textarea name="resolution" rows={2} maxLength={500} defaultValue={resolution || ""} />
          </label>
          <div className={s.row}>
            {first_response_at ? (
              <p className={s.meta}>First reply · {timestamp(first_response_at)} ET</p>
            ) : (
              <label className={s.check}>
                <input type="checkbox" name="replied" />
                I’ve replied to the guest
              </label>
            )}
            <button className={s.primary}>Save changes</button>
          </div>
        </fieldset>
      </form>
      <div className={s.row}>
        <div>
          <strong>Email notifications</strong>
          <p className={s.meta}>
            {demo === "team" ? (
              "Off for this review"
            ) : (
              <>
                Guest · {demo ? "Captured locally" : notices[item.guest_notice]} &nbsp; Staff ·{" "}
                {demo ? "Captured locally" : notices[item.staff_notice]}
              </>
            )}
          </p>
        </div>
        {!demo && pending(item) && (
          <button
            type="button"
            disabled={busy}
            className={s.secondary}
            onClick={() => submit({ method: "POST", body: { id } })}
          >
            Retry pending emails
          </button>
        )}
      </div>
      <p className={s.meta}>Request · {id}</p>
    </article>
  );
}

function LiveInbox() {
  const password = useRef("");
  const active = useRef<AbortController>();
  const [page, setPage] = useState<Page>();
  const [item, setItem] = useState<Inquiry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  function logout() {
    active.current?.abort();
    active.current = undefined;
    password.current = "";
    setPage(undefined);
    setItem(undefined);
    setError("");
    setNotice("");
    setBusy(false);
  }

  async function load(offset: number, id?: string | null, change?: Change) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError("");
    setNotice("");

    async function request(query: string, update?: Change) {
      const response = await fetch("/api/admin/miami" + query, {
        signal,
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: {
          Authorization: "Bearer " + password.current,
          ...(update && { "Content-Type": "application/json" }),
        },
        method: update?.method,
        body: update && JSON.stringify(update.body),
      });
      if (!response.ok) throw response.status;
      return response.json();
    }

    try {
      if (change) {
        await request("", change);
        if (signal.aborted) return;
        setNotice(change.method === "PATCH" ? "Changes saved." : "Emails accepted by the provider.");
      }
      if (!id || !page || change || id === item?.id) {
        const result = await request("?offset=" + offset);
        if (signal.aborted) return;
        setPage({ ...result, offset });
      }
      const next = id ? await request("?request=" + encodeURIComponent(id)) : null;
      if (signal.aborted) return;
      setItem(next?.item);
      window.history.replaceState(
        null,
        "",
        window.location.pathname + (next ? "?request=" + next.item.id : ""),
      );
    } catch (status) {
      if (signal.aborted) return;
      if (status === 401) {
        logout();
        setError("Sign in with the Miami staff password.");
      } else if (status === 409) {
        setError(
          change?.method === "POST"
            ? "Email still pending. Check provider history before trying again."
            : "This request changed. Refresh to review the latest details before saving.",
        );
      } else if (status === 404) {
        setError("This request or inbox is unavailable.");
      } else {
        setError("Couldn’t confirm the latest details. Refresh and try again.");
      }
    } finally {
      if (!signal.aborted) {
        active.current = undefined;
        setBusy(false);
      }
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    password.current = String(new FormData(event.currentTarget).get("password"));
    event.currentTarget.reset();
    const id = new URLSearchParams(window.location.search).get("request");
    void load(0, id && /^[0-9a-f-]{36}$/i.test(id) ? id : null);
  }

  if (!page)
    return (
      <form className={s.login + " ph-no-capture"} method="post" onSubmit={login}>
        <p className={s.meta}>Staff access</p>
        <h2>Drive Exotiq concierge</h2>
        <label>
          Miami staff password
          <input required type="password" name="password" autoComplete="current-password" disabled={busy} />
        </label>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <button className={s.primary} disabled={busy}>
          {busy ? "Signing in…" : "Open inbox"}
        </button>
      </form>
    );

  return (
    <Desk
      page={page}
      item={item}
      busy={busy}
      notice={notice}
      error={error}
      load={load}
      signOut={() => {
        logout();
        window.history.replaceState(null, "", window.location.pathname);
      }}
    />
  );
}

// No password, requests or provider actions in a walkthrough. Mirror the queue
// view’s unanswered rule and preserve the timestamp of the first personal reply.
export function DemoInbox({ item, onChange, teamReview }: Demo) {
  const [open, setOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const load: Load = (_, id, change) => {
    setOpen(Boolean(id));
    setNotice("");
    if (change?.method !== "PATCH") return;
    const { status, assigned_owner, resolution, markReplied } = change.body;
    const first = item.first_response_at ?? (markReplied ? new Date().toISOString() : null);
    onChange({
      ...item,
      status,
      assigned_owner,
      resolution: resolution || null,
      first_response_at: first,
      unanswered: !first && status !== "unfilled" && status !== "closed",
      revision: item.revision + 1,
    });
    setNotice("Updated in this preview. No guest was contacted.");
  };
  return (
    <Desk
      page={{ items: [item], total: 1, offset: 0 }}
      item={open ? item : undefined}
      teamReview={teamReview}
      busy={false}
      notice={notice}
      load={load}
    />
  );
}

export default function Inbox({ demo }: { demo?: Demo }) {
  return demo ? <DemoInbox key={demo.item.id} {...demo} /> : <LiveInbox />;
}

function Desk({
  page,
  item,
  busy,
  notice,
  error,
  load,
  signOut,
  teamReview,
}: {
  page: Page;
  item?: Inquiry;
  busy: boolean;
  notice: string;
  error?: string;
  load: Load;
  signOut?: () => void;
  teamReview?: boolean;
}) {
  const demo = !signOut;
  const { items, total, offset } = page;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!demo) heading.current?.focus();
  }, [demo, item, error]);
  return (
    <div className={s.inbox + " " + d.desk + " ph-no-capture"} aria-busy={busy}>
      <div className={s.row}>
        <div>
          <h2 tabIndex={-1} ref={heading}>
            Drive Exotiq concierge
          </h2>
          <p className={d.target}>
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              fill="none"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            First reply target · 15 min during staffed hours
          </p>
        </div>
        <div className={s.actions}>
          {item && (
            <button type="button" className={s.back} disabled={busy} onClick={() => load(offset)}>
              ← Inbox
            </button>
          )}
          {demo ? (
            <p className={s.meta}>{teamReview ? "Team review" : "Local preview"} · Contact disabled</p>
          ) : (
            <>
              <button
                type="button"
                className={s.secondary}
                disabled={busy}
                onClick={() => load(offset, item?.id)}
              >
                Refresh
              </button>
              <button type="button" className={s.secondary} onClick={signOut}>
                Sign out
              </button>
            </>
          )}
        </div>
      </div>
      <p role="status">{busy ? "Updating…" : notice}</p>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.workspace}>
        <section className={item ? s.hideMobile : ""} aria-label="Requests">
          <div className={s.listHeading}>
            <strong>
              {total} {total === 1 ? "request" : "requests"}
            </strong>
            <p className={s.meta}>{total ? "Unanswered first · Eastern time" : "No requests yet."}</p>
          </div>
          <div className={s.list} key={offset}>
            {items.map((row) => (
              <button
                key={row.id}
                className={s.request}
                aria-pressed={row.id === item?.id}
                disabled={busy}
                type="button"
                onClick={() => load(offset, row.id)}
              >
                <span className={s.row}>
                  <span className={row.unanswered ? s.unanswered : s.meta}>
                    {row.unanswered ? "Needs reply" : states[row.status]}
                  </span>
                  <span className={s.meta}>{timestamp(row.created_at)}</span>
                </span>
                <strong>{car(row)}</strong>
                <span className={s.meta}>
                  {trip(row)} · {row.assigned_owner}
                </span>
                {!demo && pending(row) && <span className={s.error}>Email pending</span>}
              </button>
            ))}
          </div>
          {(offset > 0 || total > pageSize) && (
            <div className={s.pagination}>
              <button disabled={busy || offset === 0} onClick={() => load(offset - pageSize)}>
                Previous
              </button>
              <span className={s.meta}>Page {offset / pageSize + 1}</span>
              <button disabled={busy || offset + pageSize >= total} onClick={() => load(offset + pageSize)}>
                Next
              </button>
            </div>
          )}
        </section>
        {item ? (
          <Detail
            key={item.id + "-" + item.revision}
            item={item}
            demo={demo && teamReview ? "team" : demo}
            busy={busy}
            submit={(change) => load(offset, item.id, change)}
          />
        ) : (
          <p className={s.empty}>
            {total ? "Select a request to see trip and contact details." : "No requests yet."}
          </p>
        )}
      </div>
    </div>
  );
}
