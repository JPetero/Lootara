import { read } from "./db";

// Games the admin has paused (no supplier yet, out of stock, etc.).
// Paused games stay visible as "Coming soon" but can't be bought — checked on the server too.
export const pausedSet = () => read((db) => new Set(db.paused || []));
export const isPaused = (slug) => pausedSet().has(slug);
