import type { ReactNode } from "react";
import { MiamiShell } from "@/components/miami/MiamiShell";

export const dynamic = "force-dynamic";
export default function MiamiLayout({ children }: { children: ReactNode }) {
  return <MiamiShell>{children}</MiamiShell>;
}
