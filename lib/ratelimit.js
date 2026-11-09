// In-memory sliding-window rate limit (fine for one server; use Redis when scaling out).
const buckets = new Map();
export function limited(name, req, max, windowMs) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${name}:${ip}`;
  const now = Date.now();
  const list = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  buckets.set(key, list);
  return list.length > max;
}
