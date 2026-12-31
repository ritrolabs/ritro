"use client";

import { useState } from "react";
import { Folder, FolderOpen } from "lucide-react";

type Entry = { path: string; summary: string; items: [name: string, what: string][] };

// What lives where in github.com/ritrolabs/ritro. Click a folder to see inside.
const TREE: Entry[] = [
  {
    path: "client/src/app",
    summary: "The website and its API: every page and every endpoint.",
    items: [
      ["api/bookmarks", "Save, list, edit and delete bookmarks"],
      ["api/jobs", "The tagging worker and the daily retry job"],
      ["api/account", "Download your data, delete your account"],
      ["api/digest", "The daily email of things you saved"],
      ["app", "Your dashboard and settings"],
      ["auth", "Sign up, log in, reset password"],
    ],
  },
  {
    path: "client/src/lib",
    summary: "The parts that keep your saves safe and moving.",
    items: [
      ["url-validation.ts", "Only public addresses may be fetched"],
      ["safe-fetch.ts", "Refuses private IPs at connect time"],
      ["tag-queue.ts", "Hands tagging to the background queue"],
      ["gemini.ts", "Asks the AI for tags from title and description"],
      ["ratelimit.ts", "Limits how fast anyone can save"],
    ],
  },
  {
    path: "client/src/components",
    summary: "The interface: cards, search, collections, settings.",
    items: [
      ["DashboardClient.tsx", "Search, filters, collections, Surprise me"],
      ["BookmarkCard.tsx", "One save, its tags and its date stamp"],
      ["AccountSettings.tsx", "Export and delete"],
    ],
  },
  {
    path: "client/prisma",
    summary: "The database: three tables, nothing hidden.",
    items: [
      ["Bookmark", "The link, its title, description and preview"],
      ["Tag", "Words on a bookmark, from AI or from you"],
      ["Collection", "Folders you make"],
    ],
  },
  {
    path: "extension",
    summary: "The Chrome extension. Popup only; it never runs on the pages you visit.",
    items: [
      ["popup.js", "Log in, save this page, recent saves"],
      ["auth.js", "Keeps you signed in, signs you out properly"],
      ["serviceworker.js", "The Alt+Shift+S shortcut"],
    ],
  },
];

export default function RepoTree() {
  const [open, setOpen] = useState(0);
  const entry = TREE[open];

  return (
    // Dark on purpose, like a code window: it stays dark on the white site
    <div className="on-dark grid overflow-hidden rounded-[8px] bg-[#0A0A0A] text-[#FAFAFA] md:grid-cols-5">
      <div className="p-5 md:col-span-2 md:border-r md:border-[#2A2A2A] md:p-6">
        <p className="font-data text-[13px] text-[#8A8A93]">ritro/</p>
        <ul className="mt-4 space-y-1" aria-label="Repository folders">
          {TREE.map((e, i) => {
            const active = i === open;
            const Icon = active ? FolderOpen : Folder;
            return (
              <li key={e.path}>
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-pressed={active}
                  className={`flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-left font-data text-[14px] transition-colors ${
                    active
                      ? "bg-[#1E1E22] text-[#FAFAFA] ring-[1.5px] ring-inset ring-[var(--accent)]"
                      : "text-[#B4B4BC] hover:bg-[#151518] hover:text-[#FAFAFA]"
                  }`}
                >
                  <Icon size={16} aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{e.path}/</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="md:col-span-3" aria-live="polite">
        <div key={entry.path} className="animate-fade-up p-6 md:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-[6px] border border-[#3A3A42] px-3 py-0.5 font-sans text-[12px] font-medium text-[#FAFAFA]">AGPL-3.0</span>
            <span className="font-data text-[13px] text-[#8A8A93]">{entry.path}/</span>
          </div>
          <p className="mt-6 font-sans text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#FAFAFA] md:text-[30px]">
            {entry.summary}
          </p>
          <dl className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {entry.items.map(([name, what]) => (
              <div key={name}>
                <dt className="font-data text-[14px] text-[#FAFAFA]">{name}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-[#A0A0A8]">{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}
