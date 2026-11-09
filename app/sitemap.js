import { GAMES } from "@/lib/catalog";

export default function sitemap() {
  const base = process.env.SITE_URL || "http://localhost:3100";
  return [
    { url: base, priority: 1 },
    ...GAMES.map((g) => ({ url: `${base}/game/${g.slug}`, priority: g.hot ? 0.9 : 0.7 })),
    ...["help", "terms", "privacy"].map((p) => ({ url: `${base}/${p}`, priority: 0.3 })),
  ];
}
