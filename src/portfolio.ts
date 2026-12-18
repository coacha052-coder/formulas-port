export interface PortfolioItem {
  id: string;
  title: string;
  description: string;
  year: string;
  tags: string[];
  url: string;
  image: string | null;
}

export const DEMO_PORTFOLIO: PortfolioItem[] = [
  { id: "d1", title: "brand refresh", description: "logo, type and colour system for a small studio.", year: "2026", tags: ["branding", "design"], url: "", image: null },
  { id: "d2", title: "event poster series", description: "four posters for a local racing meetup.", year: "2025", tags: ["print"], url: "", image: null },
];
