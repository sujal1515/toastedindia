/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pictures, videos and fonts: a returning visitor's browser reuses its copy for a day (and
  // keeps using it for a week while it checks for a new one in the background) instead of
  // asking the server about every file on every visit
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return ["hero", "pack", "products", "trays", "posters", "stickers", "reels", "fonts", "gate"].map((dir) => ({
      source: `/${dir}/:path*`,
      headers: cache,
    })).concat([{ source: "/logo-letters.png", headers: cache }]);
  },
};

export default nextConfig;
