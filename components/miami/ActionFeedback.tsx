"use client";

import { useLinkStatus } from "next/link";
import { BusyMark } from "@/components/ui/SubmitAction";
import { Icon } from "./Icon";

export { BusyMark };

// Read the nearest Next link's transition. Cached navigations finish before
// the indicator appears, and cancelling a transition clears it automatically.
export function LinkArrow({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span className={`dx-link-arrow ${className}`} data-pending={pending || undefined}>
      <Icon name="forward" />
      {pending && <BusyMark />}
      {pending && <span role="status" className="sr-only">Loading…</span>}
    </span>
  );
}

export function NavigationProgress() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="dx-nav-progress" role="status">
      <span className="sr-only">Loading…</span>
    </span>
  ) : null;
}
