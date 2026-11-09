// Tiny JSON-file database so the store works with zero setup.
// Swap for MongoDB/Postgres in production — every access goes through these functions.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const FILE = path.join(process.cwd(), ".data", "db.json");

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { orders: [], codes: [] };
  }
}

function save(db) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
}

export function tx(fn) {
  const db = load();
  const result = fn(db);
  save(db);
  return result;
}

export function read(fn) {
  return fn(load());
}

export const newId = (prefix) => `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
