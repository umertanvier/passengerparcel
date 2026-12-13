/**
 * Photography used on the site. All images are used under the Unsplash
 * License (free for commercial use, attribution not required, so no credit is
 * shown on the site; the credit fields below are kept as a record).
 * Before public launch, download and self-host them in /public so the site
 * doesn't depend on a third-party image host.
 */
export type Photo = {
  src: string;
  alt: string;
  credit: string;
  creditUrl: string;
};

const unsplash = (id: string) => `https://images.unsplash.com/${id}`;

export const photos = {
  heroWing: {
    src: unsplash("photo-1729350038150-495c628bd695"),
    alt: "An aircraft wing above the clouds at dusk",
    credit: "Eleni Afiontzi",
    creditUrl:
      "https://unsplash.com/photos/a-view-of-the-wing-of-an-airplane-at-sunset-bcGNFkRU7nA",
  },
  airportGate: {
    src: unsplash("photo-1758531491352-7887c1fe45b3"),
    alt: "An aircraft at the gate seen through airport terminal windows",
    credit: "D YQ",
    creditUrl:
      "https://unsplash.com/photos/airplane-at-airport-gate-viewed-through-window-GsVO12cQrzA",
  },
  terminalHall: {
    src: unsplash("photo-1655919640606-28088c64edb0"),
    alt: "A traveller walking through a bright airport terminal hall",
    credit: "Big Dodzy",
    creditUrl: "https://unsplash.com/photos/a-person-walking-in-a-large-building-m5PcPzOIfTw",
  },
  cabinWindows: {
    src: unsplash("photo-1771694583915-78f9b39fd6d1"),
    alt: "Evening sun through the windows of an aircraft cabin",
    credit: "Fabio Sasso",
    creditUrl:
      "https://unsplash.com/photos/sunlight-streams-through-airplane-windows-overlooking-clouds-q6wJ3pFWN3Y",
  },
  travellerAtDusk: {
    src: unsplash("photo-1574202141112-c3a90e1a3ce2"),
    alt: "A traveller pulling a suitcase past an aircraft at sunset",
    credit: "Tim Mossholder",
    creditUrl: "https://unsplash.com/photos/man-walking-with-his-black-luggage-bag-rUc0PQMM2No",
  },
  windowSkyline: {
    src: unsplash("photo-1782061816869-4764c6fe88e1"),
    alt: "A woman by a window looking out at a city skyline at dusk",
    credit: "Konrad Nowacki",
    creditUrl:
      "https://unsplash.com/photos/a-woman-looks-out-a-window-at-a-city-skyline-7lj9ysmvCws",
  },
  terminalWalk: {
    src: unsplash("photo-1532968899863-5b52ef155913"),
    alt: "Travellers with suitcases crossing a sunlit airport terminal",
    credit: "Briana Tozour",
    creditUrl:
      "https://unsplash.com/photos/people-walking-through-sunlit-airport-terminal-rUXh5USKfUQ",
  },
  cityFromAbove: {
    src: unsplash("photo-1480843669328-3f7e37d196ae"),
    alt: "The lights of a city at night seen from the air",
    credit: "Dennis Kummer",
    creditUrl: "https://unsplash.com/photos/aerial-photography-of-city-52gEprMkp7M",
  },
  duskWing: {
    src: unsplash("photo-1739839100790-05b972aac338"),
    alt: "An aircraft wing above the clouds at sunset",
    credit: "Dominic Kurniawan Suryaputra",
    creditUrl: "https://unsplash.com/photos/the-wing-of-an-airplane-as-the-sun-sets-u16BDgEhQRs",
  },
  suitcaseAtWindow: {
    src: unsplash("photo-1663030083159-5a58ca80c4ef"),
    alt: "A suitcase by an airport window overlooking the runway",
    credit: "Dev Schwartz",
    creditUrl: "https://unsplash.com/photos/a-suitcase-sits-on-a-window-sill-yeYGZZBl65U",
  },
  packing: {
    src: unsplash("photo-1648737967037-96967e9151b5"),
    alt: "Hands folding clothes into an open suitcase, seen from above",
    credit: "Surface",
    creditUrl:
      "https://unsplash.com/photos/an-overhead-view-of-a-person-packing-a-suitcase-C-o9HNzQ_rA",
  },
  baggageClaim: {
    src: unsplash("photo-1629308993023-bb7ca078abdc"),
    alt: "Suitcases going round on an airport baggage belt",
    credit: "Rach Teo",
    creditUrl:
      "https://unsplash.com/photos/people-walking-inside-building-during-daytime-yHh9QWWlsR8",
  },
} satisfies Record<string, Photo>;
