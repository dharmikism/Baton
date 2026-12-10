"use client";

import { useEffect, useRef } from "react";

const EXIT_TO = "/library";

function leave() {
  // replace(), not a link: the Baton page is swapped out of this tab's history,
  // so the back button doesn't bring it back.
  window.location.replace(EXIT_TO);
}

/**
 * Quick exit for students who may be watched. One tap, or Esc twice, swaps
 * the page for an ordinary library page.
 */
export function QuickExit({ label = "Quick exit", hint = "or press Esc twice" }: { label?: string; hint?: string }) {
  const lastEsc = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const now = Date.now();
      if (now - lastEsc.current < 800) leave();
      lastEsc.current = now;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <button
      onClick={leave}
      title={hint}
      className="fixed right-3 top-3 z-50 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-danger"
    >
      ✕ {label}
    </button>
  );
}
