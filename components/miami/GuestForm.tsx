"use client";

import { useEffect, useRef, useState } from "react";
import { ga4FormContext } from "@/lib/ga4";
import { confirmRequest, requestKey, submissionCampaign } from "./guest";
import type { Walkthrough } from "@/lib/miami/server/walkthrough";
import s from "./Guest.module.css";

type Receipt = {
  success: true;
  requestId?: string;
  preview: boolean;
  pending?: boolean;
  previewLink?: string;
  walkthrough?: Walkthrough;
};

export function useSubmission(endpoint: "garage" | "inquiries") {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function send(fields: object) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError("");
    try {
      const requestId = await requestKey(endpoint, fields);
      const analytics = submissionCampaign(await ga4FormContext().catch(() => undefined));
      const response = await fetch("/api/miami/" + endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, requestId, analytics }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await response.json();
      if (response.ok && data.success === true && typeof data.preview === "boolean") {
        if (data.requestId === requestId) confirmRequest(requestId);
        return data as Receipt;
      }
      setError(typeof data.error === "string" ? data.error : "Check your details and try again.");
    } catch {
      setError("We couldn’t confirm your request. Check your connection and try again.");
    } finally {
      setPending(false);
      locked.current = false;
    }
  }
  return { send, pending, error, setError };
}

// The date picker can open in-place. Only move focus when replacing an entire
// screen, never while a visitor is entering their contact details.
export function useScreen(view: string) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    ref.current?.querySelector("h1")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);
  return ref;
}

export function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className={s.field}>
      Email
      <input
        required
        type="email"
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        pattern=".+@.+[.].+"
        title="Enter your full email address, for example you@example.com."
        placeholder="you@example.com"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={back ? "M20 12H4m7-7-7 7 7 7" : "M3 12h18m-7-7 7 7-7 7"} />
    </svg>
  );
}
