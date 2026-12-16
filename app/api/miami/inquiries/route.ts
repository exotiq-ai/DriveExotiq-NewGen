import { handleMiami } from "@/lib/miami/server/intake";

export const POST = (request: Request) => handleMiami(request, "inquiry");
