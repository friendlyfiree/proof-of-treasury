import type { NextConfig } from "next";

// Every page is generated at build time from the JSON in data/.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/terminal", destination: "/etfs", permanent: false },
      { source: "/mnav", destination: "/treasuries", permanent: false },
    ];
  },
};

export default config;
