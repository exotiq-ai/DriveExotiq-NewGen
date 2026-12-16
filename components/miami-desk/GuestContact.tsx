"use client";
import { useState } from "react";
import type { Inquiry } from "./Inbox";
import s from "@/app/admin/miami/queue.module.css";
import d from "./Desk.module.css";

export function GuestContact({ item, demo, dates }: { item: Inquiry; demo: boolean; dates: string }) {
  const { name, channel, email, phone, pickup, requestedCity } = item.payload;
  const [show, setShow] = useState(false);
  const delivery = /delivery/i.test(pickup);
  return (
    <div className={d.guest}>
      <div className={s.row}>
        <div>
          <strong>{name}</strong>
          <p className={s.meta}>{channel === "email" ? email : phone}</p>
        </div>
        {demo ? (
          <button type="button" className={s.primary} aria-expanded={show} onClick={() => setShow(!show)}>
            {show
              ? "Hide preview"
              : { email: "Preview email", sms: "Preview text", phone: "Preview call" }[channel]}
          </button>
        ) : (
          <a
            className={s.primary}
            href={
              channel === "email"
                ? "mailto:" + encodeURIComponent(email).replace("%40", "@")
                : (channel === "sms" ? "sms:" : "tel:") + phone?.replace(/[^+0-9]/g, "")
            }
          >
            {{ email: "Email guest", sms: "Text guest", phone: "Call guest" }[channel]}
          </a>
        )}
      </div>
      {demo && show && (
        <div className={d.draft}>
          <p className={d.caption}>Sample first reply · Local only</p>
          <p>
            Hi {name.trim().split(/\s+/)[0]}, this is the Drive Exotiq team.{" "}
            {requestedCity ? (
              <>
                We’re checking whether we can arrange a rental in {requestedCity} for {dates}. We’ll follow up
                with what we find.
              </>
            ) : (
              <>
                We’re checking availability for {dates}
                {delivery
                  ? " and whether we can arrange " + pickup.replace(/ request$/i, "").toLowerCase()
                  : ""}
                . We’ll follow up with the full trip total{delivery ? ", including any delivery fee" : ""}.
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
