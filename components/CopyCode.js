"use client";
import { useState } from "react";

export default function CopyCode({ code }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="code-box">
      <code className={shown ? "" : "blur"}>{code}</code>
      {!shown ? (
        <button className="btn ghost sm" onClick={() => setShown(true)}>Reveal</button>
      ) : (
        <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(code); setCopied(true); }}>{copied ? "Copied ✓" : "Copy"}</button>
      )}
    </div>
  );
}
