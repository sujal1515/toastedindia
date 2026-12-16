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

// The site is set in Only Organic and Archivo (declared, and how each is used, at the end of
// app/globals.css). The fonts above stay for the age gate, which keeps its
// own type: these variables are pointed at the brand faces everywhere else.
const BRAND_CSS =
  `body{--font-body:"Archivo",system-ui,sans-serif;--font-display:"Archivo Black","Archivo",system-ui,sans-serif;--font-serif:"Only Organic","Archivo",sans-serif}` +
  `.gate{--font-display:${display.style.fontFamily};--font-body:${body.style.fontFamily};--font-serif:${serif.style.fontFamily};` +
  `font-family:var(--font-body),system-ui,sans-serif;font-synthesis:weight style;letter-spacing:normal}`;

const SCENE_IMAGES = [
  "/hero/david-chrome.webp",
  "/hero/david-normal.webp",
  "/pack/outside.webp",
  "/pack/inside.webp",
  "/pack/outside-emboss.webp",
  "/pack/inside-emboss.webp",
  "/logo-letters.png",
];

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
      <head>
        <link rel="preload" href="/fonts/archivo-regular.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/archivo-black.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/only-organic.woff2" as="font" type="font/woff2" crossOrigin="" />
        {/* the 3D scene's first pictures (the bust and the pack), fetched alongside the code
            instead of after it has loaded and started; crossOrigin matches how three.js asks */}
        {SCENE_IMAGES.map((src) => (
          <link key={src} rel="preload" href={src} as="image" crossOrigin="anonymous" />
        ))}
        <style dangerouslySetInnerHTML={{ __html: BRAND_CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
