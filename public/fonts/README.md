# Brand fonts

Toasted's type (from the brand book):

- **Only Organic** (the logo face), for headings: Darrell Flood. Free for personal use only; commercial
  licence via Creative Fabrica or from the designer.
- **Mundial**, for text: TipoType (MyFonts, Fontspring). Light, Regular, DemiBold and Bold cover the site.

Drop the licensed files here (.woff2 preferred; .woff, .otf, .ttf also work), keeping the family name in
the file name, e.g. `OnlyOrganic.woff2`, `Mundial-Regular.woff2`, `Mundial-DemiBold.woff2`.
`app/layout.jsx` finds them at build time and switches the site over; until then it uses Bowlby One and
Space Grotesk. Check the licence covers web embedding (a webfont licence) before deploying.
