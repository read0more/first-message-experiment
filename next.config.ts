import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // GitHub Pages는 서버가 없어 정적 HTML만 올릴 수 있다. Vercel에서도 그대로 배포된다.
  output: "export",
  // GitHub Pages는 /저장소이름 아래에서 서비스된다. 로컬과 Vercel에서는 비워 둔다.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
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
