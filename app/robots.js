export default function robots() {
  const base = process.env.SITE_URL || "http://localhost:3100";
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/order", "/pay", "/checkout"] }], sitemap: `${base}/sitemap.xml` };
}
