import { isPreview, isFormPreview } from "@/lib/preview";
import { buildLlmsText } from "@/lib/llms";
import { getMiamiMode, getPausedMarkets } from "@/lib/miami/config";

export function GET() {
  return new Response(buildLlmsText(isPreview, isFormPreview, getMiamiMode(), getPausedMarkets()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
