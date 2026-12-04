import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 위키로 바뀌기 전 주소 → 새 주소
  async redirects() {
    return [
      { source: "/team", destination: "/", permanent: false },
      { source: "/team/p/:code", destination: "/w/:code", permanent: false },
      { source: "/team/p/:code/edit", destination: "/edit/:code", permanent: false },
      { source: "/team/articles", destination: "/recent", permanent: false },
      { source: "/team/articles/:path*", destination: "/", permanent: false },
    ];
  },
};
export default nextConfig;
