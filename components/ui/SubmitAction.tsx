import type { MouseEventHandler, ReactNode } from "react";
import Arrow from "./Arrow";

export function BusyMark() {
  return <span aria-hidden="true" className="dx-busy-mark" />;
}

// The action stays in the same place while its label announces the request.
export function SubmitAction({
  label,
  pending,
  progress,
  prerequisite,
  className = "site-submit",
}: {
  label: string;
  pending: boolean;
  progress: string;
  prerequisite?: { label: string; icon: ReactNode; onClick: MouseEventHandler<HTMLButtonElement> };
  className?: string;
}) {
  return (
    <>
      <button
        type={prerequisite ? "button" : "submit"}
        onClick={prerequisite?.onClick}
        className={className}
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? progress : prerequisite?.label ?? label}
        {pending ? <BusyMark /> : prerequisite?.icon ?? <Arrow direction="right" />}
      </button>
      <span className="sr-only" role="status">{pending ? progress : ""}</span>
    </>
  );
}
