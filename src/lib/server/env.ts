import "server-only";
import { hasCgKey } from "./coingecko";

/** The production deployment. `vercel build --prod` builds with VERCEL_ENV=production; a local copy, a preview and the PR check do not. */
export const isProduction = () => process.env.VERCEL_ENV?.trim() === "production";

/** Whether this copy re-prices live: production has its key on Vercel, a local copy only with a key in .env. */
export const livePrices = () => isProduction() || hasCgKey();
