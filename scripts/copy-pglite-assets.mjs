#!/usr/bin/env node
/** Nitro bundles PGlite JS but doesn't emit the native engine files.
 * Copy all required assets beside the emitted JS, and fail the build if any
 * are missing, rather than returning 200 responses with a broken runtime.
 */
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PGLITE_ASSETS = ["pglite.data", "pglite.wasm", "initdb.wasm"];

export function pgliteDataSource(root = ROOT) {
  return join(root, "node_modules/@electric-sql/pglite/dist/pglite.data");
}

export function copyPgliteData(outputRoot, source) {
  const written = [];
  if (!existsSync(outputRoot) || !existsSync(source)) return written;
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!statSync(path).isDirectory()) continue;
      if (name === "_libs") {
        const dest = join(path, basename(source));
        copyFileSync(source, dest);
        written.push(dest);
      } else {
        walk(path);
      }
    }
  };
  walk(outputRoot);
  return written;
}

function main() {
  const sourceDir = dirname(pgliteDataSource());
  for (const name of PGLITE_ASSETS) {
    const source = join(sourceDir, name);
    if (!existsSync(source)) {
      console.error("[pglite] missing required build asset:", name);
      process.exit(1);
    }
    const written = [
      ...copyPgliteData(join(ROOT, ".vercel/output"), source),
      ...copyPgliteData(join(ROOT, ".output"), source),
    ];
    if (written.length === 0) {
      console.error(
        "[pglite] vite build did not emit a _libs directory; could not package",
        name,
      );
      process.exit(1);
    }
    for (const path of written) console.log("[pglite] packaged", path);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
