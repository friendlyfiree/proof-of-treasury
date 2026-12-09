import type { NextConfig } from "next";

// Every page is generated at build time from the JSON in data/.
// Production pages warn when the data is over 30 h old; any other build names the time of its data snapshot.
console.log(`Data notice: ${process.env.VERCEL_ENV?.trim() === "production" ? "stale-data warning (production build)" : "snapshot line (not a production build)"}`);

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
      { source: "/flows", destination: "/staking#flow", permanent: true },
      { source: "/report", destination: "/", permanent: false },
      { source: "/pro", destination: "/", permanent: false },
      { source: "/profile", destination: "/", permanent: false },
    ];
  },
};

export default config;
