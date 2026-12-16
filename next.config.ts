import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["tesseract.js", "sharp"],
  // Keep bundled OCR language data available to the server runtime.
  outputFileTracingIncludes: {
    "/api/verify": ["./tessdata/**/*"],
  },
};

export default nextConfig;
