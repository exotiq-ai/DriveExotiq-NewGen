"use client";

import { useRef, useState, type FormEvent } from "react";
import { track } from "@/lib/analytics";
import { ga4FormContext } from "@/lib/ga4";
import { isFormPreview } from "@/lib/preview";
import { useMiami } from "./MiamiProvider";
import { Icon } from "./Icon";

// A guest asking for updates belongs on the existing marketplace list.
// No trip request, Garage membership or marketing choice is inferred.
export function MiamiUpdates() {
  const { mode } = useMiami();
  const preview = mode === "preview";
  const [state, setState] = useState<"ready" | "pending" | "done" | "error">("ready");
  const busy = useRef(false);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    busy.current = true;
    setState("pending");
    try {
      // A review site can independently opt its legacy forms into real writes.
      // Never use a live endpoint for visitors to the Miami demonstration.
      if (!preview || isFormPreview) {
        const response = await fetch("/api/waitlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: form.get("email"),
            city: "Miami",
            intent: "miami-updates",
            website: form.get("website"),
            analytics: await ga4FormContext().catch(() => undefined),
          }),
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json();
        if (!response.ok || !result.success || Boolean(result.preview) !== preview) throw Error();
      }
      setState("done");
      if (!preview) track("Signup", { form: "waitlist", status: "stored" });
    } catch {
      setState("error");
    } finally {
      busy.current = false;
    }
  }

  return (
    <section className="dx-section dx-wrap dx-split dx-updates" id="waitlist">
      <div>
        <p className="dx-kicker">Miami updates</p>
        <h2 className="dx-title">
          First to <em>know.</em>
        </h2>
      </div>
      {state === "done" ? (
        <p role="status">
          {preview ? "Preview complete. No email was saved or sent." : "You’re on the Miami list."}
        </p>
      ) : (
        <form method="post" onSubmit={join}>
          <label htmlFor="miami-updates">Email me when new cars join the Miami collection.</label>
          <input hidden name="website" tabIndex={-1} autoComplete="off" />
          <div>
            <input
              id="miami-updates"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="Email address"
              required
              pattern=".+@.+[.].+"
              maxLength={254}
            />
            <button type="submit" className="dx-primary" disabled={state === "pending"}>
              {state === "pending" ? "Checking…" : preview ? "Preview signup" : "Sign me up"}{" "}
              <Icon name="arrow" />
            </button>
          </div>
          {preview && <small>Preview only. Use a sample address.</small>}
          {state === "error" && (
            <p role="alert">We couldn’t confirm your signup. Check your email address and try again.</p>
          )}
        </form>
      )}
    </section>
  );
}
