import "server-only";

// Coingecko API from the server only, so the key never reaches the browser. Pro plan with a Pro key,
// otherwise the public API with a Demo key (or none).
export function cgRequest(path: string): { url: string; headers: Record<string, string> } {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const pro = process.env.COINGECKO_API_PLAN?.trim() === "pro";
  const base = pro && key ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) headers[pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = key;
  return { url: `${base}${path}`, headers };
}
