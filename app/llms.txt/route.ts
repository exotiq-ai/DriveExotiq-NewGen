import { isPreview, isFormPreview } from "@/lib/preview";
import { buildLlmsText } from "@/lib/llms";
import { getMiamiMode } from "@/lib/miami/config";

export function GET() {
  return new Response(buildLlmsText(isPreview, isFormPreview, getMiamiMode()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
