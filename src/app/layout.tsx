import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Used for money and meter columns so digits line up down a ledger.
const mono = JetBrains_Mono({
  variable: "--font-mono-stack",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Ali Sapna Fabrics",
    template: "%s · Ali Sapna Fabrics",
  },
  description: "Weaving, ledger and billing system for Ali Sapna Fabrics.",
};

/**
 * Applies the saved theme before first paint. Without this the page renders in
 * light mode and then flips to dark, which is very visible on a white-based
 * design. Kept as a raw string so it runs synchronously in <head>.
 */
const themeScript = `
(function () {
  try {
    var saved = localStorage.getItem("theme");
    var system = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (saved === "dark" || (saved !== "light" && system)) {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        {/*
          Deliberately a plain inline <script>, not next/script. Only a
          synchronous script in <head> runs before first paint;
          `beforeInteractive` defers this into a queue inside <body>, which
          shows the wrong theme for a frame. React logs a dev-only advisory
          about inline scripts — that is accepted here, because the alternative
          is a visible flash for every user who picked a non-system theme.
        */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full bg-surface text-ink">{children}</body>
    </html>
  );
}
