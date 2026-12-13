// Lets the tests import the site's TypeScript files directly: an import without an extension, like "./format", is tried
// as "./format.ts". Used only by `npm run test:analytics`; the site and the pipeline never load it.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw err;
    }
  },
});
