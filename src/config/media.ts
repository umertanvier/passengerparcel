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
} satisfies Record<string, Photo>;
