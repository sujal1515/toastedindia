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
    <html lang="en" className={`${display.variable} ${body.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
