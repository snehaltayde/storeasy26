// Dev tool (not a test suite): prints every platform page.js / route.js that
// docs/atlas/platform.md does not mention. `node docs/atlas/coverage.mjs`
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const AREAS = ["app/(console)/platform", "app/api/platform", "app/api/connect", "app/api/jobs", "app/api/health", "app/api/errors", "app/api/leads", "app/api/signup"];

async function walk(dir, out = []) {
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true }).catch(() => [])) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await walk(p, out);
    else if (e.name === "page.js" || e.name === "route.js") out.push(p);
  }
  return out;
}

const doc = await readFile(join(ROOT, "docs/atlas/platform.md"), "utf8");
const files = (await Promise.all(AREAS.map((a) => walk(a)))).flat().sort();
const missing = files.filter((f) => !doc.includes(f));
console.log(`${files.length} pages and routes; ${missing.length} not mentioned in docs/atlas/platform.md`);
for (const f of missing) console.log(`  ${f}`);
process.exit(missing.length ? 1 : 0);
