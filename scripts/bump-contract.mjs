#!/usr/bin/env node
// scripts/bump-contract.mjs — refresh contract/api-main.openapi.json, the
// snapshot of africa_api's `main` branch that check-contract-spec.mjs (CI)
// checks this app against. See contract/README.md for when to run it.
//
//   npm run contract:bump                         # ../african_api/openapi.json (a checkout of main)
//   npm run contract:bump -- /path/to/openapi.json
//   npm run contract:bump -- --github             # gh api, lotfi029/african_api@main (needs `gh auth login`)
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'contract', 'api-main.openapi.json');
const arg = process.argv[2];

let text;
let source;
if (arg === '--github') {
  text = execFileSync('gh', ['api', '-H', 'Accept: application/vnd.github.raw', 'repos/lotfi029/african_api/contents/openapi.json?ref=main'], { encoding: 'utf8' });
  source = 'lotfi029/african_api@main (gh api)';
} else {
  const file = path.resolve(arg ?? path.join(ROOT, '..', 'african_api', 'openapi.json'));
  text = await readFile(file, 'utf8');
  source = file;
}
const spec = JSON.parse(text); // refuse anything that isn't JSON before overwriting the snapshot
if (!spec.paths || !spec.openapi) throw new Error(`${source} is not an OpenAPI document`);
await writeFile(OUT, `${JSON.stringify(spec, null, 2)}\n`);
console.log(`contract/api-main.openapi.json ← ${source} (${Object.keys(spec.paths).length} paths)`);
console.log('Now run `node scripts/check-contract-spec.mjs` and commit the snapshot.');
