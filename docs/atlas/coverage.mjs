// Dev tool (not a test suite): prints every page.js / route.js of a surface that
// its atlas file does not mention. `node docs/atlas/coverage.mjs [platform|admin|storefront]`
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SURFACES = {
  platform: ["app/(console)/platform", "app/api/platform", "app/api/connect", "app/api/jobs", "app/api/health", "app/api/errors", "app/api/leads", "app/api/signup"],
  admin: ["app/(console)/admin", "app/api/admin"],
  // everything else: the storefront pages and the public APIs
  storefront: ["app/(storefront)", "app/api"],
};
const surface = process.argv[2] || "platform";
const AREAS = SURFACES[surface];
if (!AREAS) throw new Error(`unknown surface "${surface}"`);

async function walk(dir, out = []) {
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true }).catch(() => [])) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await walk(p, out);
    else if (e.name === "page.js" || e.name === "route.js") out.push(p);
  }
  return out;
}

const doc = await readFile(join(ROOT, `docs/atlas/${surface}.md`), "utf8");
const elsewhere = surface === "storefront" ? [...SURFACES.platform, ...SURFACES.admin].filter((a) => a.startsWith("app/api")) : [];
const files = (await Promise.all(AREAS.map((a) => walk(a)))).flat().filter((f) => !elsewhere.some((a) => f.startsWith(`${a}/`))).sort();
const missing = files.filter((f) => !doc.includes(f));
console.log(`${files.length} pages and routes; ${missing.length} not mentioned in docs/atlas/${surface}.md`);
for (const f of missing) console.log(`  ${f}`);
process.exit(missing.length ? 1 : 0);
