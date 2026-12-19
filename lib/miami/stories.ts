export const stories = [
  {
    slug: "miami-beach",
    image: "beach-570s",
    alt: "A black McLaren 570S Spider with the top down and red seats on Ocean Drive in South Beach.",
    neighborhood: "Miami Beach",
    time: "9:00 AM",
    title: "A morning",
    accent: "South of Fifth.",
    car: "mclaren-570s-spider",
    caption: "Coffee on Collins and a front-row seat for the ships at South Pointe.",
    text: "At the southern tip of Miami Beach, a park bench comes with a view of Fisher Island. Sit here long enough and a passing ship can fill the space between the two shores.",
    stops: [
      {
        name: "Maman",
        url: "https://mamannyc.com/locations/south-beach",
        tip: "Start at First Street and Collins Avenue. If there’s a table outside, stay for the croissant waffles with caramel and salted whipped butter. Take a second coffee to go.",
      },
      {
        name: "South Pointe Park",
        url: "https://www.miamiandbeaches.com/l/outdoor-experiences/south-pointe-park/2966",
        tip: "Walk east on First Street, then south along the Beachwalk. From the end of the pier, look back at the curve of South Beach. Then follow the promenade around the point to watch the boats in Government Cut.",
      },
    ],
    match: "Take Collins Avenue with the top down while the hotels still cast shade over the street. By noon, raise the 570S Spider’s hardtop and lower the rear glass. You’ll still hear the V8 just behind you.",
  },
  {
    slug: "design-district",
    image: "district-dawn",
    alt: "A white Rolls-Royce Dawn with the top down beneath the palms at the Design District’s Fly’s Eye Dome.",
    neighborhood: "Design District",
    time: "3:00 PM",
    title: "A traffic jam",
    accent: "in gold and silver.",
    car: "rolls-royce-dawn",
    caption: "Two blocks, two garages and 45 cars climbing a wall.",
    text: "Enter Palm Court Garage on NE 38th Street. The way out on foot takes you through a Buckminster Fuller design. Two blocks north, the cars themselves are the art.",
    stops: [
      {
        name: "Fly’s Eye Dome",
        url: "https://www.miamidesigndistrict.com/listing/buckminster-fuller-flys-eye-dome/",
        tip: "Step out of the white dome on NE 39th Street, then turn around. Look through one of the round openings and move a few feet sideways. A palm tree slides across the frame.",
      },
      {
        name: "Museum Garage",
        url: "https://www.miamidesigndistrict.com/listing/museum-garage/",
        tip: "For the full view, stand across NE 41st Street by the Institute of Contemporary Art. Spanish studio Clavel Arquitectos turned 45 salvaged car bodies into Urban Jam, a vertical snarl of gold and silver.",
      },
      {
        name: "A detour to Bal Harbour",
        url: "https://www.balharbourshops.com/",
        tip: "For an afternoon of shopping, drive north to Bal Harbour Shops. Leave time between boutiques for a walk past the koi ponds and orchids in the open-air courtyard.",
      },
    ],
    match: "Before you leave Palm Court, lower the Dawn’s roof and look along the hood. A shallow wake trails the Spirit of Ecstasy, as if she were skimming across water.",
  },
  {
    slug: "brickell",
    image: "brickell-cullinan",
    alt: "A black Rolls-Royce Cullinan and a couple walking along the Brickell waterfront at dusk.",
    neighborhood: "Brickell",
    time: "8:00 PM",
    title: "Dinner on five,",
    accent: "a garden on forty.",
    car: "rolls-royce-cullinan",
    caption: "A wood fire at Quinto, then the lights of Brickell from Sugar.",
    text: "The best way to appreciate Brickell traffic is from 40 floors up. Leave the car at EAST Miami and spend the evening on two terraces, 35 stories apart.",
    stops: [
      {
        name: "Quinto",
        url: "https://www.easthotels.com/en/miami/residences/restaurants-and-bars/quinto/",
        tip: "Ask for a table outside on the fifth floor. Order the entrecôte from the parrilla, Quinto’s wood-fired grill. For two, add a plate of grilled seafood to share.",
      },
      {
        name: "Sugar",
        url: "https://www.easthotels.com/en/miami/residences/restaurants-and-bars/sugar/",
        tip: "Up on the roof, look for the hand-carved Balinese bar among the trees. After 6 p.m., guests must be 21 or older, bring physical ID and dress for a night out. Table bookings carry a minimum spend.",
      },
    ],
    match: "Ask for the back seat on the way into Brickell. Rolls-Royce set the Cullinan’s rear seats higher than the front pair. You can see the skyline over the driver’s shoulder.",
  },
];
export type MiamiStory = (typeof stories)[number];
