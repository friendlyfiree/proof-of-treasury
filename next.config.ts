import type { NextConfig } from "next";

// Every page is generated at build time from the JSON in data/.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/terminal", destination: "/etfs", permanent: false },
      { source: "/entity/etf-bsol", destination: "/entity/bitwise-bsol", permanent: true },
      { source: "/receipt/etf-bsol", destination: "/receipt/bitwise-bsol", permanent: true },
      { source: "/mnav", destination: "/treasuries", permanent: false },
      { source: "/insights", destination: "/staking", permanent: true },
      { source: "/validators", destination: "/staking", permanent: true },
      { source: "/flows", destination: "/#flows", permanent: true },
      { source: "/report", destination: "/", permanent: false },
      { source: "/pro", destination: "/", permanent: false },
      { source: "/profile", destination: "/", permanent: false },
    ];
  },
};

export default config;
