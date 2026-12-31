import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["tesseract.js", "@electric-sql/pglite"],
  // Run ESLint via `npm run build` (eslint CLI) so Vercel and local match.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
