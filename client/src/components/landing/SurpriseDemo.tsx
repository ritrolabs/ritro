"use client";

import { useState } from "react";
import { Shuffle } from "lucide-react";
import { EXAMPLES } from "./examples";

// Lets visitors try "Surprise me" on the example archive: each click brings back a different save
export default function SurpriseDemo() {
  const [pick, setPick] = useState<number | null>(null);

  function draw() {
    let next = Math.floor(Math.random() * EXAMPLES.length);
    if (next === pick) next = (next + 1) % EXAMPLES.length;
    setPick(next);
  }

  const save = pick === null ? null : EXAMPLES[pick];

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <button
        type="button"
        onClick={draw}
        className="group inline-flex h-11 items-center gap-2 rounded-[8px] border border-[var(--border-2)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] shadow-[var(--shadow-lift)] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-[var(--surface-2)] active:translate-y-0"
      >
        <Shuffle size={15} aria-hidden className="text-[var(--accent)] transition-transform duration-300 group-hover:rotate-12" />
        {save ? "Surprise me again" : "Try Surprise me"}
      </button>

      {save && (
        <p aria-live="polite" className="text-sm text-[var(--text-muted)]">
          {save.title}, saved {save.savedMonthsAgo} months ago.
        </p>
      )}
    </div>
  );
}
