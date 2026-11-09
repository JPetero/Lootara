import { read } from "@/lib/db";
import { s2tPlayer } from "@/lib/suppliers";
import { limited } from "@/lib/ratelimit";

// Looks up the in-game nickname for a player ID so buyers can confirm before paying.
export async function POST(req) {
  if (limited("player", req, 30, 10 * 60 * 1000)) return Response.json({ name: null, error: "Too many lookups" }, { status: 429 });
  const { sku, fields } = await req.json();
  const route = await read((db) => db.routes?.[sku]);
  if (route?.supplier !== "s2t" || !route.product || !process.env.S2T_API_KEY) return Response.json({ name: null, supported: false });
  try {
    return Response.json({ name: await s2tPlayer(route.product, fields || {}), supported: true });
  } catch (e) {
    return Response.json({ name: null, supported: true, error: "Player not found. Check your ID and server." });
  }
}
