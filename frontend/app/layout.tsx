import type { Metadata } from "next";
import Link from "next/link";
import { Inter, Fraunces } from "next/font/google";
import "./globals.css";

// Body font: clean, warm, readable
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Display font: Fraunces has a playful "soft" axis that gives the wordmark
// personality without sacrificing the minimal feel.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  axes: ["SOFT", "opsz"],
});

export const metadata: Metadata = {
  title: "Magpie — collect the shiny bits of the internet",
  description:
    "A tiny smart bookmark manager. Paste a URL, get a summary, search your stash by meaning.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/80 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
            <Link
              href="/"
              className="group flex items-baseline gap-1.5"
              aria-label="Magpie home"
            >
              <span className="font-display text-[22px] font-semibold tracking-tight text-ink">
                Magpie
              </span>
              <span
                className="inline-block h-1.5 w-1.5 translate-y-[-2px] rounded-full bg-accent
                           transition-transform group-hover:rotate-12 group-hover:scale-125"
                aria-hidden
              />
            </Link>
            <nav className="flex items-center gap-5 text-sm text-mute">
              <Link href="/digest" className="transition-colors hover:text-ink">
                Digest
              </Link>
              <Link href="/settings" className="transition-colors hover:text-ink">
                Settings
              </Link>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="transition-colors hover:text-ink"
                >
                  Sign out
                </button>
              </form>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-5 py-10">{children}</main>
        <footer className="mx-auto max-w-5xl px-5 pb-10 text-center text-xs text-mute">
          a little pocket museum of shiny ideas
        </footer>
      </body>
    </html>
  );
}
