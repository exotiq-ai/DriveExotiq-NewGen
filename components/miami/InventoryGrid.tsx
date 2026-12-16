"use client";

import { useCallback, useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react";
import { batchSize } from "@/lib/miami/inventory-page";
import browse from "./Browse.module.css";
import styles from "./Collection.module.css";

const lead = 480;

export function useInventoryPage(range: string) {
  const [page, setPage] = useState<{ range: string; limit: number }>();
  const limit = page?.range === range ? page.limit : batchSize;
  const setLimit = useCallback((next = batchSize) => setPage({ range, limit: next }), [range]);
  return { limit, setLimit };
}

type Props = {
  id: string;
  total: number;
  limit: number;
  setLimit: (limit: number) => void;
  paused?: boolean;
  onClickCapture?: MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
};

export function InventoryGrid({ id, total, limit, setLimit, paused, onClickCapture, children }: Props) {
  const end = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const marker = end.current;
    if (!marker || paused || limit >= total) return;
    function advance() {
      // The skip link must let keyboard users reach the concierge and footer.
      if (document.activeElement !== marker) setLimit(limit + batchSize);
    }
    if (typeof IntersectionObserver !== "function") {
      const check = () => {
        if (marker.getBoundingClientRect().top <= window.innerHeight + lead) advance();
      };
      const frame = requestAnimationFrame(check);
      window.addEventListener("scroll", check, { passive: true });
      window.addEventListener("resize", check);
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", check);
        window.removeEventListener("resize", check);
      };
    }
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (active && entries.some((entry) => entry.isIntersecting)) advance();
      },
      { rootMargin: `0px 0px ${lead}px` },
    );
    observer.observe(marker);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [limit, total, paused, setLimit]);

  return (
    <>
      {total > batchSize && (
        <a
          className="dx-skip"
          href={`#${id}-end`}
          onClick={(event) => {
            event.preventDefault();
            end.current?.focus({ preventScroll: true });
            end.current?.scrollIntoView({ behavior: "instant" });
          }}
        >
          Skip car results
        </a>
      )}
      <div id={id} className={styles.grid} onClickCapture={onClickCapture}>
        {children}
      </div>
      {total > batchSize && (
        <p ref={end} id={`${id}-end`} className={browse.more} role="status" tabIndex={-1}>
          {Math.min(limit, total)} of {total} cars
        </p>
      )}
    </>
  );
}
