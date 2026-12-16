// Phones, tablets and low-power machines get a lighter render: fewer pixels, no live floor
// reflections, smaller shadow maps. Read once at load; it only picks quality settings.
export const LOW =
  typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4);

// Phones only (not tablets or laptops): a narrow screen, or a touch screen whose short side is
// phone-sized. These get their own lighter paths for the costliest effects, drawn to look the
// same; everything bigger keeps the full render.
export const PHONE =
  typeof window !== "undefined" &&
  (window.innerWidth < 760 ||
    (window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 600));
