import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp", "@electric-sql/pglite", "heic-decode", "libheif-js", "ws", "ffmpeg-static"],
  // Ship the ffmpeg binary with the function that judges videos.
  outputFileTracingIncludes: { "/api/submissions": ["./node_modules/ffmpeg-static/ffmpeg"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
