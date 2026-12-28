import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // 开发模式下允许临时隧道域名访问 dev 资源（外网体验用；不影响生产）
  allowedDevOrigins: ["*.trycloudflare.com", "*.lhr.life"],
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
