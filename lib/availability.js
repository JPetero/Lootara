import { read } from "./db";

// Games the admin has paused (no supplier yet, out of stock, etc.).
// Paused games stay visible as "Coming soon" but can't be bought — checked on the server too.
export const pausedSet = async () => read((db) => new Set(db.paused || []));
export const isPaused = async (slug) => (await pausedSet()).has(slug);
