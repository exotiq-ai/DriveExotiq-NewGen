"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { analyticsEnabled } from "@/lib/analytics";
import { analyticsPrivacyBlocked } from "@/lib/analytics-runtime";
import { isPreview } from "@/lib/preview";
import {
  CONSENT_KEY,
  getConsentPreferences,
  hasConsented,
  setConsentPreferences,
  shouldPromptConsent,
} from "@/lib/cookie-consent";
import styles from "./CookieConsent.module.css";

const off = { analytics: false, marketing: false };

function Notice({ manage, save }: { manage: () => void; save: (choices: typeof off) => void }) {
  const bar = useRef<HTMLDivElement>(null);

  // Reserve the actual footprint, including wrapped copy, text zoom and the home indicator.
  useEffect(() => {
    const node = bar.current!;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--cookie-height", node.offsetHeight + "px");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cookie-height");
    };
  }, []);

  return (
    <div ref={bar} data-film-consent="" className={styles.dock}>
      <div role="dialog" aria-label="Cookie consent" aria-describedby="cookie-question" className={styles.notice}>
        <p className={styles.question} id="cookie-question">Allow cookies for analytics and personalized ads?</p>
        <div className={styles.actions}>
          <button type="button" aria-haspopup="dialog" className={styles.manage} onClick={manage}>
            <span className={styles.short} aria-hidden="true">Analytics &amp; ads</span>
            <span>Manage<span className={styles.short}> cookies</span></span>
          </button>
          <button type="button" className={styles.choice} onClick={() => save(off)}>Reject all</button>
          <button type="button" className={styles.choice} onClick={() => save({ analytics: true, marketing: true })}>
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CookieConsent({ miami = false }: { miami?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [choices, setChoices] = useState(off);
  const [blocked, setBlocked] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const film = !miami && pathname === "/";

  const manage = useCallback(() => {
    const saved = getConsentPreferences();
    setChoices({ analytics: saved?.analytics === true, marketing: saved?.marketing === true });
    setBlocked(analyticsPrivacyBlocked(navigator));
    if (!panel.current?.open) panel.current?.showModal();
  }, []);

  useEffect(() => {
    window.addEventListener("open-cookie-settings", manage);
    return () => window.removeEventListener("open-cookie-settings", manage);
  }, [manage]);

  useEffect(() => {
    const canPrompt = () =>
      shouldPromptConsent(isPreview, analyticsEnabled, hasConsented()) && !analyticsPrivacyBlocked(navigator);
    const show = () => setVisible(canPrompt());
    const sync = () => {
      if (!canPrompt()) setVisible(false);
      // A choice from another tab supersedes any unsaved draft.
      if (panel.current?.open) manage();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === CONSENT_KEY || event.key === null) sync();
    };
    // The standalone film waits for scroll intent. Miami visitors can search immediately.
    const onScroll = () => {
      const compact = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
      if (window.scrollY > window.innerHeight * (compact ? 2 : 0.6)) {
        show();
        window.removeEventListener("scroll", onScroll);
      }
    };
    let timer: number | undefined;
    if (canPrompt()) {
      if (film) window.addEventListener("scroll", onScroll, { passive: true });
      else timer = window.setTimeout(show, 1200);
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", sync);
    };
  }, [film, manage]);

  useEffect(() => {
    panel.current?.close();
    setTemporary(false);
  }, [pathname]);

  function save(next: typeof off) {
    // Preserve the legacy record shape without granting an unused permission.
    setTemporary(!setConsentPreferences({ functional: false, ...next }));
    panel.current?.close();
    setVisible(false);
  }

  return (
    <>
      {visible && <Notice manage={manage} save={save} />}
      {temporary && (
        <div className={styles.temporary} role="status">
          Your browser can only keep this choice until you reload.
          <button type="button" className={styles.manage} onClick={() => setTemporary(false)}>Dismiss</button>
        </div>
      )}
      <dialog
        ref={panel}
        className={styles.panel}
        aria-labelledby="cookie-title"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      >
        <div className={styles.sheet}>
          <header>
            <h2 id="cookie-title">Cookie settings</h2>
            <button type="button" className={styles.close} aria-label="Close without saving" onClick={() => panel.current?.close()}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m5 5 14 14M5 19 19 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <p className={styles.lead}>
            {miami
              ? "You can save cars and request a booking without these cookies."
              : "You can use the site without these cookies."}
          </p>
          {blocked && <p className={styles.signal}>Your browser’s privacy signal keeps both off, even if you’ve allowed them here.</p>}
          <button
            type="button"
            className={styles.row}
            aria-pressed={choices.analytics}
            aria-label="Analytics cookies"
            aria-describedby="cookie-analytics"
            onClick={() => setChoices({ ...choices, analytics: !choices.analytics })}
          >
            <span>
              <strong>Analytics</strong>
              <span id="cookie-analytics">PostHog and Google Analytics measure page views, clicks and form activity.</span>
            </span>
            <span className={styles.toggle} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.row}
            aria-pressed={choices.marketing}
            aria-label="Marketing cookies"
            aria-describedby="cookie-marketing"
            onClick={() => setChoices({ ...choices, marketing: !choices.marketing })}
          >
            <span>
              <strong>Marketing</strong>
              <span id="cookie-marketing">Meta measures ad performance and may personalize ads on Facebook and Instagram.</span>
            </span>
            <span className={styles.toggle} aria-hidden="true" />
          </button>
          <p className={styles.policy}>Essential storage stays on. <Link href="/cookies" onClick={() => panel.current?.close()}>Cookie policy</Link></p>
          <div className={styles.save}>
            <button type="button" className={styles.choice} onClick={() => save(off)}>Reject all</button>
            <button type="button" className={styles.choice} onClick={() => save(choices)}>Save preferences</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
