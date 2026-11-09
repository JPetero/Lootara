// Storage layer. Every read/write in the app goes through tx() and read().
//
//  - No MONGODB_URI: a JSON file in .data/ (zero setup for local dev).
//  - MONGODB_URI set: MongoDB. The store is kept as one versioned document and
//    every tx() is an optimistic compare-and-swap, so two servers (e.g. Vercel
//    instances) can never overwrite each other's changes — a conflict just retries.
//
// Mongo's 16 MB document cap is ~30k orders. Before that, move `orders` to their own
// collection; nothing outside this file needs to change.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const EMPTY = () => ({ orders: [], codes: [] });
const URI = process.env.MONGODB_URI;

/* ---------- JSON file (dev) ---------- */
const FILE = path.join(process.cwd(), ".data", "db.json");
const fileLoad = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return EMPTY(); } };
const fileSave = (db) => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(db, null, 2)); };
let queue = Promise.resolve(); // serialise writes within this process

/* ---------- MongoDB (production) ---------- */
async function col() {
  globalThis.__lootMongo ??= (async () => {
    const { MongoClient } = await import("mongodb");
    const client = new MongoClient(URI);
    await client.connect();
    return client.db(process.env.MONGODB_DB || "lootara").collection("store");
  })();
  return globalThis.__lootMongo;
}
async function mongoLoad() {
  const doc = await (await col()).findOne({ _id: "main" });
  return doc ? { db: doc.data, v: doc.v } : { db: EMPTY(), v: 0 };
}

export async function read(fn) {
  return fn(URI ? (await mongoLoad()).db : fileLoad());
}

export async function tx(fn) {
  if (!URI) {
    const run = queue.then(() => { const db = fileLoad(); const r = fn(db); fileSave(db); return r; });
    queue = run.catch(() => {});
    return run;
  }
  const c = await col();
  for (let attempt = 0; attempt < 8; attempt++) {
    const { db, v } = await mongoLoad();
    const result = fn(db); // throwing aborts without writing
    const res = v === 0
      ? await c.insertOne({ _id: "main", v: 1, data: db }).then(() => ({ ok: 1 }), (e) => (e.code === 11000 ? { ok: 0 } : Promise.reject(e)))
      : await c.updateOne({ _id: "main", v }, { $set: { data: db, v: v + 1 } }).then((r) => ({ ok: r.modifiedCount }));
    if (res.ok) return result;
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (attempt + 1)));
  }
  throw new Error("The store is busy. Please try again.");
}

export const newId = (prefix) => `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
