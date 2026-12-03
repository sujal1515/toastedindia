import localFont from "next/font/local";
import "./globals.css";

// The brand fonts ship with the site (from the @fontsource packages) instead of being fetched
// from Google Fonts at build time, so they always load, even when Google can't be reached.
// (next/font needs plain string paths here, so they are written out in full)
const display = localFont({
  src: [{ path: "../node_modules/@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2", weight: "400", style: "normal" }],
  variable: "--font-display",
  display: "swap",
});
const body = localFont({
  src: [
    { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-300-normal.woff2", weight: "300", style: "normal" },
    { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
});
// an elegant serif for the age gate
const serif = localFont({
  src: [
    { path: "../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-serif",
  display: "swap",
});

// Toasted's own type, from the brand book (how each is used: the end of app/globals.css):
// Only Organic, the logo face, for the big headlines only, and the retro "Mundial" cut for the
// rest of the display type (buttons, nav, prices, labels). Mundial is a narrow face with letters
// and digits only, so it is drawn a size up and falls back to the text face for punctuation.
// The age gate keeps its own type.
const brand = localFont({
  src: [
    { path: "./fonts/only-organic.woff2", weight: "400", style: "normal" },
    { path: "./fonts/only-organic-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-brand",
  display: "swap",
});
const label = localFont({
  src: "./fonts/mundial-retro.woff2",
  variable: "--font-label",
  display: "swap",
  declarations: [{ prop: "size-adjust", value: "122%" }],
});
const BRAND_CSS = `body{--font-display:var(--font-label),${body.style.fontFamily}}.gate{--font-display:${display.style.fontFamily}}`;

export const metadata = {
  title: "Toasted India — Rolling Papers & Trays",
  description:
    "Toasted: premium watermarked rolling papers and rolling trays. Top quality, chemical free, ultra thin. For adults 18+ only.",
  icons: { icon: "/logo.jpg" },
};

export const viewport = {
  themeColor: "#3a2f5f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${serif.variable} ${brand.variable} ${label.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: BRAND_CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
