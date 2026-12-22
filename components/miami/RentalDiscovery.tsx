import { isPreview } from "@/lib/preview";
import { getMiamiMode, getPausedCars, getPausedMarkets } from "@/lib/miami/config";
import { collectionGraph, collectionPage } from "@/lib/miami/discovery";
import { floridaListings, type TampaCar } from "@/lib/miami/florida";
import { batchSize } from "@/lib/miami/inventory-page";
import { getMiamiFleet } from "@/lib/miami/server/fleet";

// Listing names and descriptions come from the public fleet feed. Escape
// script delimiters so nothing in the feed becomes executable markup.
export function RentalSchema({ data }: { data: object }) {
  if (isPreview) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

async function initialListings(area: "miami" | "florida", tampa: TampaCar[]) {
  const mode = getMiamiMode();
  if (isPreview || mode === "off" || mode === "preview") return [];
  const cars = await getMiamiFleet();
  const paused = getPausedCars();
  if (area === "miami") return cars.filter((car) => !paused.includes(car.id)).slice(0, batchSize);
  return floridaListings(cars, tampa, {
    mode, paused, pausedMarkets: getPausedMarkets(), start: "", end: "", scenario: "", busy: [],
  }).slice(0, batchSize).map(({ car }) => car);
}

export async function CollectionGuide({
  area,
  dated = false,
  tampa = [],
}: {
  area: "miami" | "florida";
  dated?: boolean;
  tampa?: TampaCar[];
}) {
  const page = collectionPage(area, getPausedMarkets());
  if (!page.cities) return null;
  const visible = dated ? [] : await initialListings(area, tampa);
  return (
    <section className="dx-section dx-wrap" aria-labelledby="collection-guide">
      <RentalSchema data={collectionGraph(page, visible)} />
      <h2 id="collection-guide" className="dx-kicker">Renting in {page.cities}</h2>
      {area === "miami" ? (
        <details>
          <summary>Can I have the car delivered to my Miami hotel?</summary>
          <p>
            Open the car and choose “Ask about this car” to request hotel or airport delivery.
            Our concierge will check the location, timing and delivery fee with the rental partner.
          </p>
        </details>
      ) : (
        <details>
          <summary>Can I pick up a Florida rental in another city?</summary>
          <p>
            Each car has its own pickup area. Check the city on the listing before choosing a car.
            If you need delivery elsewhere, ask the concierge to confirm the location and cost first.
          </p>
        </details>
      )}
      <details>
        <summary>What does the daily rate cover?</summary>
        <p>
          Daily rates are starting prices in US dollars, before taxes and fees. Open the car’s listing
          to check mileage and ask about the pickup deposit. Exotiq shows the total for your dates.
        </p>
      </details>
      <details>
        <summary>When is my reservation confirmed?</summary>
        <p>
          Continue to Exotiq to check availability and submit your reservation request. Wait for
          booking confirmation before heading to pickup. Saving a car or sending an inquiry
          doesn’t reserve it.
        </p>
      </details>
    </section>
  );
}
