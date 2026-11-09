"use client";
import { useEffect, useRef, useState } from "react";

const THEMES = [
  ["mint", "#7cf5c4", "#5ad8ff"],
  ["violet", "#b49bff", "#ff7ad9"],
  ["sunset", "#ffb547", "#ff5c7a"],
  ["ocean", "#5ad8ff", "#6b8cff"],
  ["crimson", "#ff6b6b", "#ffb36b"],
];

// Visitor customization: accent color, motion, card density. Saved per browser.
export default function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState({ theme: "mint", motion: "on", density: "comfy" });
  const ref = useRef(null);

  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem("lootara-prefs") || "null"); if (p) setPrefs((x) => ({ ...x, ...p })); } catch {}
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = prefs.theme;
    r.dataset.motion = prefs.motion;
    r.dataset.density = prefs.density;
    try { localStorage.setItem("lootara-prefs", JSON.stringify(prefs)); } catch {}
  }, [prefs]);

  const set = (k, v) => setPrefs((p) => ({ ...p, [k]: v }));

  return (
    <div className="theme-pop" ref={ref}>
      <button className="theme-btn" aria-label="Customize look" onClick={() => setOpen((o) => !o)}><span /></button>
      <div className={`theme-menu ${open ? "open" : ""}`}>
        <p className="lbl">Accent</p>
        <div className="swatches">
          {THEMES.map(([id, a, b]) => (
            <button key={id} aria-label={id} className={`swatch ${prefs.theme === id ? "on" : ""}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} onClick={() => set("theme", id)} />
          ))}
        </div>
        <label className="toggle">Animations<input type="checkbox" checked={prefs.motion === "on"} onChange={(e) => set("motion", e.target.checked ? "on" : "off")} /></label>
        <label className="toggle">Compact grid<input type="checkbox" checked={prefs.density === "compact"} onChange={(e) => set("density", e.target.checked ? "compact" : "comfy")} /></label>
      </div>
    </div>
  );
}
