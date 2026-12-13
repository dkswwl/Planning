import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 로컬 전용 앱. claude CLI를 child_process로 부르므로 서버 런타임은 Node.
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
