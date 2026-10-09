#!/usr/bin/env node
// scripts/check-contract-spec.mjs — AFRICA-FIX H4: the static half of the
// contract check. No API needed: it reads ROUTES from contract-manifest.mjs
// (every method + path this app calls, and the fields each write sends) and
// checks them against an OpenAPI document of the API's `main` branch.
//
//   node scripts/check-contract-spec.mjs                    # contract/api-main.openapi.json
//   OPENAPI_PATH=../african_api/openapi.json node scripts/check-contract-spec.mjs
//
// Exit 1 when the app uses a route, a method or a request field the spec
// doesn't have — i.e. this web build needs an API change that isn't on the
// API's main yet, and deploying it would 404 or 400 (7-9 Oct 2026). A
// response schema the spec doesn't describe is a warning, not a failure:
// africa_api documents request bodies everywhere but response schemas only
// in places (KNOWN-ISSUES.md #5); scripts/check-contract.mjs checks those
// against a live API instead.
//
// Keeping the snapshot current: see contract/README.md (`npm run contract:bump`).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from './contract-manifest.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_PATH = process.env.OPENAPI_PATH || path.join(ROOT, 'contract', 'api-main.openapi.json');

const spec = JSON.parse(await readFile(SPEC_PATH, 'utf8'));
const paths = spec.paths ?? {};
const schemas = spec.components?.schemas ?? {};

let failures = 0;
let warnings = 0;
const fail = (msg) => {
  failures++;
  console.error(`✗ ${msg}`);
};
const warn = (msg) => {
  warnings++;
  console.warn(`⚠ ${msg}`);
};

/** `/partners/{slug}` matches `/partners/{id}`: only the parameter's position matters. */
const shape = (p) => p.replace(/\{[^}]+\}/g, '{}');
const specPathByShape = new Map(Object.keys(paths).map((p) => [shape(p), p]));

function resolve(schema, depth = 0) {
  if (!schema || depth > 10) return schema;
  if (schema.$ref) return resolve(schemas[schema.$ref.split('/').pop()], depth + 1);
  if (Array.isArray(schema.allOf)) {
    const merged = { type: 'object', properties: {} };
    for (const part of schema.allOf) Object.assign(merged.properties, resolve(part, depth + 1)?.properties ?? {});
    return merged;
  }
  return schema;
}

function bodySchema(op) {
  const content = op.requestBody?.content ?? {};
  const json = content['application/json'] ?? Object.values(content)[0];
  return resolve(json?.schema);
}

function responseSchema(op) {
  for (const status of ['200', '201']) {
    const content = op.responses?.[status]?.content;
    if (content) return resolve((content['application/json'] ?? Object.values(content)[0])?.schema);
  }
  return undefined;
}

console.log(`Spec: ${path.relative(process.cwd(), SPEC_PATH) || SPEC_PATH}${spec.info?.version ? ` (version ${spec.info.version})` : ''}`);
console.log(`Routes in the manifest: ${ROUTES.length}\n`);

for (const route of ROUTES) {
  const label = `${route.method} ${route.path}`;
  const specPath = specPathByShape.get(shape(route.path));
  if (!specPath) {
    fail(`${label}: no such path in the spec`);
    continue;
  }
  const op = paths[specPath][route.method.toLowerCase()];
  if (!op) {
    fail(`${label}: the spec has ${specPath} but not ${route.method}`);
    continue;
  }

  if (route.body?.length) {
    const schema = bodySchema(op);
    const props = schema?.properties;
    if (!props) {
      warn(`${label}: the spec has no JSON request schema to check ${route.body.length} field(s) against`);
    } else {
      const missing = route.body.filter((f) => !(f in props));
      if (missing.length) fail(`${label}: request field(s) the API does not accept: ${missing.join(', ')}`);
      else console.log(`✓ ${label} — ${route.body.length} request field(s)`);
      continue;
    }
  }

  if (route.response?.length) {
    const schema = responseSchema(op);
    const props = schema?.items ? resolve(schema.items)?.properties : schema?.properties;
    if (!props) {
      warn(`${label}: response schema not documented in the spec (checked live by check-contract.mjs)`);
    } else {
      // The public API collapses bilingual pairs (`nameAr`/`nameEn` → `name`,
      // per Accept-Language) after the documented schema is built, so a
      // collapsed key is present when its `Ar` half is.
      const missing = route.response.filter((k) => !(k in props) && !(`${k}Ar` in props));
      if (missing.length) fail(`${label}: response key(s) the spec doesn't have: ${missing.join(', ')}`);
      else console.log(`✓ ${label} — ${route.response.length} response key(s)`);
      continue;
    }
  }

  console.log(`✓ ${label}`);
}

console.log(`\n${failures} failure(s), ${warnings} warning(s).`);
if (failures) {
  console.error('\nThis web build uses routes or fields that the API spec does not have.');
  console.error('Merge and deploy the API change first, then `npm run contract:bump` (contract/README.md).');
  process.exit(1);
}
