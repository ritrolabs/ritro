import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ReturnSlip from "@/components/landing/ReturnSlip";
import Keycaps from "@/components/landing/Keycaps";
import BookmarkletLink from "@/components/landing/BookmarkletLink";
import { SiteFooter, SiteHeader, GITHUB_URL } from "@/components/site/SiteChrome";
import SearchDemo from "@/components/landing/SearchDemo";
import SurpriseDemo from "@/components/landing/SurpriseDemo";

const EXTENSION_URL = "/extension";

const steps = [
  {
    title: "You save it.",
    body: "Paste a link, use the extension, or press Alt+Shift+S on any page.",
  },
  {
    title: "Ritro files it.",
    body: "It reads the page and AI adds tags, so you never sort anything by hand.",
  },
  {
    title: "It comes back.",
    body: "Each morning, up to five of your saves arrive in your inbox.",
  },
];

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ home?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Signed-in visitors go to their archive, unless they asked for the home page (?home, used by the nav)
  if (user && (await searchParams).home === undefined) redirect("/app");
  const todayIso = new Date().toISOString();

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SiteHeader />

      <main>
        {/* Hero: the promise on the left, the mechanism (a returned save) on the right */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 md:grid-cols-12 md:gap-10 md:pb-28 md:pt-20">
          <div className="min-w-0 md:col-span-7">
            <h1 className="animate-fade-up font-serif text-[clamp(2.75rem,7vw,5.25rem)] font-medium leading-[1.02] tracking-[-0.03em] text-balance">
              Save anything.
              <br />
              <span className="text-[var(--accent)]">Find everything.</span>
            </h1>
            <p className="animate-fade-up mt-7 max-w-xl text-lg leading-relaxed text-[var(--text-muted)]" style={{ animationDelay: "120ms" }}>
              A personal archive that tags your links and brings them back.
            </p>
            <div className="animate-fade-up mt-9 flex flex-wrap items-center gap-x-6 gap-y-4" style={{ animationDelay: "240ms" }}>
              <Link
                href="/auth?mode=signup"
                className="inline-flex h-12 items-center gap-2 rounded-[8px] bg-[var(--accent)] px-6 text-[15px] font-medium text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                Start your archive
              </Link>
              <a
                href="#capture"
                className="text-[15px] font-medium text-[var(--text)] underline decoration-[var(--border-2)] underline-offset-4 hover:decoration-[var(--accent)]"
              >
                Add the extension
              </a>
            </div>
            <p className="mt-6 text-sm text-[var(--text-dim)]">Free and open source. No ads. Analytics cookies only if you say yes.</p>
          </div>
          <div className="min-w-0 md:col-span-5">
            <ReturnSlip todayIso={todayIso} />
          </div>
        </section>

        <section id="how">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
            <p className="eyebrow reveal">How it works</p>
            <h2 className="reveal max-w-4xl font-serif text-[clamp(2.5rem,5vw,3.75rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--text)]">
              Most bookmarks are saved once and never opened again.
            </h2>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--text-muted)]">
              Ritro is built around the part every other tool leaves out: getting things back to you.
            </p>
            <ol className="mt-14 grid gap-10 md:grid-cols-3">
              {steps.map((step) => (
                <li key={step.title} className="reveal">
                  <h3 className="font-serif text-2xl font-semibold text-[var(--text)]">{step.title}</h3>
                  <p className="mt-3 text-[16px] leading-relaxed text-[var(--text-muted)]">{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="reveal mt-12 grid gap-6 md:grid-cols-12 md:gap-10">
              <p className="font-serif text-xl text-[var(--text-muted)] md:col-span-4">
                Try it on an example archive.
              </p>
              <div className="md:col-span-8">
                <SurpriseDemo />
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[var(--surface-2)]">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 md:grid-cols-12 md:py-28">
            <div className="min-w-0 md:col-span-5">
              <p className="eyebrow">Search</p>
              <h2 className="font-serif text-[clamp(2.5rem,5vw,3.75rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--text)]">
                Find it with the words you remember.
              </h2>
              <p className="mt-6 text-lg leading-relaxed text-[var(--text-muted)]">
                Search looks across titles, descriptions and tags at once, so a half remembered
                phrase is usually enough. Narrow it down with a tag or a collection.
              </p>
            </div>
            <div className="reveal min-w-0 md:col-span-7">
              <SearchDemo />
              <p className="mt-3 text-center text-xs text-[var(--text-dim)]">Example archive. Type to search it.</p>
            </div>
          </div>
        </section>

        <section id="capture">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
            <p className="eyebrow">Extension</p>
            <h2 className="reveal max-w-2xl font-serif text-[clamp(2.5rem,5vw,3.75rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--text)]">
              Save from wherever you are reading.
            </h2>
            <div className="reveal mt-14 grid gap-12 md:grid-cols-3 md:gap-10">
              <div>
                <h3 className="font-serif text-xl font-medium">Chrome extension</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
                  Save the page you are on from the toolbar, or press{" "}
                  <Keycaps keys={["Alt", "Shift", "S"]} />{" "}
                  without opening anything. The Chrome Web Store listing is on its way; until then, install it
                  from GitHub.
                </p>
                <a
                  href={EXTENSION_URL}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline"
                >
                  Get the extension
                </a>
              </div>
              <div>
                <h3 className="font-serif text-xl font-medium">Bookmarklet</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
                  Using another browser? Drag this button to your bookmarks bar once, then click it on any
                  page to save it.
                </p>
                <div className="mt-4">
                  <BookmarkletLink />
                </div>
              </div>
              <div>
                <h3 className="font-serif text-xl font-medium">Paste a link</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
                  On your phone or someone else&apos;s computer, open Ritro and paste the link into the box
                  at the top. That&apos;s all it takes.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 md:grid-cols-12 md:py-28">
            <p className="eyebrow md:col-span-12">Privacy</p>
            <h2 className="font-serif text-[clamp(2.5rem,5vw,3.75rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--text)] md:col-span-5">
              Your archive stays yours.
            </h2>
            <ul className="reveal space-y-6 text-[16px] leading-relaxed text-[var(--text-muted)] md:col-span-7">
              <li>
                <strong className="font-medium text-[var(--text)]">Open source.</strong> Every line of Ritro is
                public on{" "}
                <a href={GITHUB_URL} className="text-[var(--accent)] underline underline-offset-2">
                  GitHub
                </a>{" "}
                under the AGPL, so you can read exactly what happens to your saves.
              </li>
              <li>
                <strong className="font-medium text-[var(--text)]">Take it with you.</strong> Download
                everything as a file, or delete your account and all of it, from Settings at any time.
              </li>
              <li>
                <strong className="font-medium text-[var(--text)]">Nothing sold.</strong> No ads, and
                analytics cookies only if you accept them. The{" "}
                <Link href="/privacy" className="text-[var(--accent)] underline underline-offset-2">
                  privacy policy
                </Link>{" "}
                lists every service that touches your data.
              </li>
            </ul>
          </div>
        </section>

        <section className="bg-[var(--surface)]">
          <div className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-8 md:py-32">
            <p className="reveal mx-auto max-w-3xl font-serif text-[clamp(2rem,4.5vw,3.5rem)] font-medium leading-tight tracking-[-0.02em] text-balance">
              The internet gave it to you once.{" "}
              <span className="text-[var(--accent)]">Ritro gives it back.</span>
            </p>
            <Link
              href="/auth?mode=signup"
              className="mt-10 inline-flex h-12 items-center gap-2 rounded-[8px] bg-[var(--accent)] px-6 text-[15px] font-medium text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)]"
            >
              Start your archive
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
