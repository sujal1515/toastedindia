import fs from "node:fs";
import path from "node:path";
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

// Toasted's own type, from the brand book: Only Organic (the logo face) for display, Mundial for
// text. Both are commercial fonts, licensed separately, so they are not bundled here: drop the
// licensed files into public/fonts (any of .woff2 .woff .otf .ttf, named as they come, e.g.
// "OnlyOrganic.otf", "Mundial-Regular.woff2", "Mundial-DemiBold.woff2") and the site picks them
// up on the next build, with the fonts above as fallbacks while they load. The age gate keeps
// its own type.
const FORMATS = { woff2: "woff2", woff: "woff", otf: "opentype", ttf: "truetype" };
const WEIGHTS = [
  [/hairline|thin/i, 100],
  [/extra.?light|ultra.?light/i, 200],
  [/light/i, 300],
  [/medium/i, 500],
  [/demi|semi/i, 600],
  [/extra.?bold|black|heavy/i, 900],
  [/bold/i, 700],
];
function brandFonts() {
  let files = [];
  try {
    files = fs.readdirSync(path.join(process.cwd(), "public", "fonts"));
  } catch {
    return null;
  }
  const faces = { display: [], body: [] };
  for (const f of files) {
    const ext = f.split(".").pop().toLowerCase();
    if (!FORMATS[ext]) continue;
    const kind = /only.?organic/i.test(f) ? "display" : /mundial/i.test(f) ? "body" : null;
    if (!kind) continue;
    const weight = kind === "display" ? 400 : (WEIGHTS.find(([re]) => re.test(f.replace(/mundial/i, ""))) || [0, 400])[1];
    const style = /italic|oblique/i.test(f) ? "italic" : "normal";
    faces[kind].push({ url: `/fonts/${encodeURIComponent(f)}`, format: FORMATS[ext], weight, style, ext });
  }
  // one file per weight and style, the smallest format first
  const order = ["woff2", "woff", "otf", "ttf"];
  const css = [];
  for (const [kind, family] of [["display", "Only Organic"], ["body", "Mundial"]]) {
    const by = {};
    for (const f of faces[kind]) (by[`${f.weight}${f.style}`] ||= []).push(f);
    for (const list of Object.values(by)) {
      list.sort((a, b) => order.indexOf(a.ext) - order.indexOf(b.ext));
      const src = list.map((f) => `url("${f.url}") format("${f.format}")`).join(", ");
      css.push(`@font-face{font-family:"${family}";src:${src};font-weight:${list[0].weight};font-style:${list[0].style};font-display:swap}`);
    }
  }
  if (!css.length) return null;
  const vars = [];
  if (faces.display.length) vars.push(`--font-display:"Only Organic",${display.style.fontFamily}`);
  if (faces.body.length) vars.push(`--font-body:"Mundial",${body.style.fontFamily}`);
  css.push(`body{${vars.join(";")}}`);
  css.push(`.gate{--font-display:${display.style.fontFamily};--font-body:${body.style.fontFamily};font-family:var(--font-body),system-ui,sans-serif}`);
  return css.join("");
}
const BRAND_CSS = brandFonts();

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
      {BRAND_CSS && (
        <head>
          <style dangerouslySetInnerHTML={{ __html: BRAND_CSS }} />
        </head>
      )}
      <body>{children}</body>
    </html>
  );
}
