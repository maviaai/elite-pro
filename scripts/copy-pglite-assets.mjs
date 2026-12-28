#!/usr/bin/env node
/**
 * Nitro bundles @electric-sql/pglite into `_libs/*.mjs` and rewrites the wasm
 * URL, but the engine still does `readFileSync` of `pglite.data` beside that
 * bundle. On Vercel that path is `/var/task/_libs/pglite.data`, which is
 * read-only and is not emitted — so the first query throws ENOENT.
 *
 * Copy the data file next to every emitted `_libs` directory after `vite build`.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function pgliteDataSource(root = ROOT) {
  return join(root, "node_modules/@electric-sql/pglite/dist/pglite.data");
}

/** Copy `source` into every `_libs` directory under `outputRoot`. Returns paths written. */
export function copyPgliteData(outputRoot, source) {
  const written = [];
  if (!existsSync(outputRoot) || !existsSync(source)) return written;
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      let info;
      try {
        info = statSync(path);
      } catch {
        continue;
      }
      if (!info.isDirectory()) continue;
      if (name === "_libs") {
        const dest = join(path, "pglite.data");
        mkdirSync(path, { recursive: true });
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
  const source = pgliteDataSource();
  if (!existsSync(source)) {
    console.error("[pglite] missing", source);
    process.exit(1);
  }
  const written = [
    ...copyPgliteData(join(ROOT, ".vercel/output"), source),
    ...copyPgliteData(join(ROOT, ".output"), source),
  ];
  if (written.length === 0) {
    console.error("[pglite] vite build did not emit a _libs directory — pglite.data was not packaged");
    process.exit(1);
  }
  for (const path of written) console.log("[pglite] packaged", path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
