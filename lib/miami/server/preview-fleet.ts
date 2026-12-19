import "server-only";
import { photoBase, toFleet } from "@/lib/miami/server/catalog";

// Small, explicit sample for local design and CI without a configured read service.
// Never used when the Miami feed is configured, even during an outage.
const sample = [
  ["mclaren-765lt","McLaren","765LT","White",2995,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/caa16d69-2f06-40ea-9dcf-acfd01f68791/studio-hero-1797396068071.jpeg"],
  ["ferrari-488-spider","Ferrari","488 Spider","Red",1299,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/73b265b4-d90c-499b-bd9b-8ce78a1a5e2b/studio-hero-1797391049637.jpeg"],
  ["rolls-royce-cullinan","Rolls-Royce","Cullinan","Black",999,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/346b0ac1-d9e4-4735-8e91-1b5a5490830a/studio-hero-1797391299174.jpeg","Miami Beach"],
  ["lamborghini-huracan-evo-spyder","Lamborghini","Huracan EVO Spyder","Orange",1195,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/0b9019c5-edad-4e12-bb47-1a6da7acdc49/1796928128700-p8dyyp.webp"],
  ["porsche-911-gt3","Porsche","911 GT3","Blue",1295,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/14597aeb-677a-48d8-a3d7-98a80863c406/studio-hero-1797396323386.jpeg"],
  ["mercedes-benz-amg-g63","Mercedes-Benz","AMG G63","White",799,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/992ccbce-bc62-44a2-afda-c7e9d5b157f9/studio-hero-1797391326324.jpeg"],
  ["bentley-continental-gt","Bentley","Continental GT","Green",1135,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/71c4ba4e-c19a-45d6-8fbd-14ba54399fcf/studio-hero-1797397335205.jpeg"],
  ["rolls-royce-dawn","Rolls-Royce","Dawn","White",1599,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/a6397b97-9b57-4f03-a751-40cd1d7e2ae3/studio-hero-1797390986084.jpeg","Miami Beach"],
  ["lamborghini-urus","Lamborghini","Urus","Black",1175,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/19c3e309-81f5-43d9-b8e1-2c98c0489bf6/1796928117583-me4ma.jpg"],
  ["ferrari-sf90-stradale","Ferrari","SF90 Stradale","Gray",2495,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/ab0f09f0-9416-4931-9f24-c80ed09bd8b1/studio-hero-1797397367772.jpeg"],
  ["mclaren-gt","McLaren","GT","Blue",995,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/026e7121-bf56-472a-bf01-5450d80df772/1796928094942-unp9ic.jpg"],
  ["porsche-911-carrera-cabriolet","Porsche","911 Carrera Cabriolet","Dark Blue",795,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/0f068227-d6e3-4e57-bdba-57d40b15504a/1796928085281-hw5qv.jpg"],
  ["ferrari-purosangue-2","Ferrari","Purosangue","Cherry Purple",3995,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/f3726f8d-8cb7-4657-a8ec-e874d9da2da9/studio-hero-1797438595350.jpeg"],
  ["ferrari-488-spider-2","Ferrari","488 Spider","White",1185,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/96334996-d36a-4fd0-8eb1-26fc1c9571c2/studio-hero-1797396675454.jpeg"],
  ["ferrari-812-superfast","Ferrari","812 Superfast","Gray",2295,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/1a784790-d626-42d6-859e-8b777525ceb8/1796928157298-efkbn3.jpg"],
  ["lamborghini-aventador","Lamborghini","Aventador","White",2099,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/353a3ca7-3e12-4076-8fa0-0a2b2cea4dea/studio-hero-1797390877476.jpeg"],
  ["mclaren-720s","McLaren","720S","White",1595,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/5ac0f634-274c-4280-af37-2b632a32cb85/studio-hero-1797396209390.jpeg"],
  ["mclaren-720s-2","McLaren","720S","Orange",1400,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/23488552-0388-410e-bccb-2a0506717d0e/studio-hero-1797393272610.jpeg"],
  ["rolls-royce-spectre","Rolls-Royce","Spectre","Blue",2095,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/9f8da130-f2f9-4b1f-898b-98e38188da5d/studio-hero-1797388603191.jpeg"],
  ["mercedes-benz-g550","Mercedes-Benz","G550","White",695,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/0d3774bf-c96d-44cc-81cf-e01a1f838968/1796928075859-o3gmef.jpg"],
  ["cadillac-escalade","Cadillac","Escalade","Black",595,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/f18a8f49-e267-4435-847e-0f3cb89a5d02/1796928064508-r56qr8.jpg"],
  ["chevrolet-corvette-c8","Chevrolet","Corvette C8","Green",495,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/5c5c106c-f765-41db-b0f6-8dd33d04a48e/1796928053880-m50xjb.jpg"],
  ["bentley-flying-spur","Bentley","Flying Spur","Blue",1135,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/0855a9d5-ee58-486d-be74-346f112e4b97/studio-hero-1797397044531.jpeg"],
  ["mclaren-artura","McLaren","Artura","Orange",900,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/e64d07ef-65db-4d32-990e-db4eb4939303/studio-hero-1797393674795.jpeg"],
  ["ferrari-488-spider-3","Ferrari","488 Spider","Red",1185,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/8f3fd700-448b-4e3a-99f8-30f53ea613d9/1796928122301-5uwge5.jpg"],
  ["ferrari-purosangue-3","Ferrari","Purosangue","Silver",3995,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/6b4a6b71-8162-4f41-898c-782ff43a1cde/1796928161776-mfqp1e.webp"],
  ["lamborghini-urus-2","Lamborghini","Urus","White",1175,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/345cf27f-0e59-49ab-9c02-4d15c01d8c85/studio-hero-1797396855818.jpeg"],
  ["mclaren-570s-spider","McLaren","570S Spider","Black",895,"7ad22dcd-cf63-450a-a8c2-e333a7dd77e7/vehicles/ba43b658-a9cc-4bd5-a02a-cd545bf31922/studio-hero-1797429705812.jpeg","Miami"],
] as const;
export const cars = toFleet(sample.map(([vehicle_slug, make, model, color, daily_rate, path, pickup_city]) =>
  ({ vehicle_slug, make, model, color, daily_rate, hero_image_url: photoBase + path,
    ...(pickup_city && { pickup_city, pickup_state: "FL" }) })
));
