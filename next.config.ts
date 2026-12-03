import type { NextConfig } from "next";

// Every page is generated at build time from the JSON in data/.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
};

export default config;
