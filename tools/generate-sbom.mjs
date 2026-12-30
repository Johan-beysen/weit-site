/**
 * Genereert een deterministische CycloneDX-SBOM (sbom.cdx.json) van dit project.
 *
 * Gebruik:
 *   node tools/generate-sbom.mjs          → schrijft sbom.cdx.json
 *   node tools/generate-sbom.mjs --check  → faalt (exit 1) als de SBOM niet meer klopt
 *
 * Werking:
 * - Generator: OWASP cdxgen, via npx met een VASTE versie (geen globale
 *   install), zodat elke machine exact dezelfde output maakt. Bijwerken? Pas
 *   CDXGEN_VERSION aan en draai het script opnieuw.
 * - Bron: alleen de lockfile/manifest (`--lifecycle pre-build`), niet de
 *   geïnstalleerde node_modules/venv. Zo is het resultaat onafhankelijk van
 *   wat er lokaal staat.
 * - Eén script voor alle ecosystemen: het type wordt afgeleid uit de aanwezige
 *   manifests (npm / Python / anders universeel). Forceren kan met SBOM_TYPE.
 * - Deterministisch: cdxgen zet bij elke run een timestamp, een random
 *   serialNumber en machine-specifieke paden (binPaths) in de output. Die
 *   halen we eruit, we gooien ruis-properties weg, sorteren alles stabiel en
 *   leiden het serialNumber af uit de inhoud. Zo wijzigt sbom.cdx.json enkel
 *   als de dependencies echt wijzigen — geen ruis in git of in de monitoring.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CDXGEN_VERSION = '12.9.4';

// Python: naam van de volledig gepinde lockfile die cdxgen moet lezen i.p.v.
// de (vaak losse, met >=) requirements.txt. Zo zit de volledige transitieve
// boom in de SBOM. Maak 'm met: uv pip compile requirements.txt -o requirements.lock
const PY_LOCK = 'requirements.lock';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'sbom.cdx.json');
const checkOnly = process.argv.includes('--check');

// Ecosysteem bepalen uit de aanwezige manifests.
function detectType() {
  if (existsSync(join(root, 'package.json'))) return 'javascript';
  if (['requirements.txt', 'requirements.lock', 'pyproject.toml', 'poetry.lock', 'Pipfile'].some((f) => existsSync(join(root, f))))
    return 'python';
  return 'universal';
}
const type = process.env.SBOM_TYPE || detectType();

// Machine-specifieke / ruis-properties die we niet in de SBOM willen.
const DROP_PROPS = new Set([
  'cdx:npm:binPaths',
  'cdx:npm:bin',
  'cdx:npm:has_binary',
  'SrcFile',
  'cdx:bom:componentSrcFiles',
]);

// Bronmap die cdxgen scant. Bij Python met een gepinde lock: die lock als
// requirements.txt in een tijdelijke map, zodat de volledige transitieve boom
// in de SBOM komt (cdxgen leest requirements.lock niet uit zichzelf).
let scanDir = root;
let srcTmp;
const extraArgs = [];
if (type === 'python') {
  if (existsSync(join(root, PY_LOCK))) {
    srcTmp = mkdtempSync(join(tmpdir(), 'sbom-src-'));
    copyFileSync(join(root, PY_LOCK), join(srcTmp, 'requirements.txt'));
    scanDir = srcTmp;
    extraArgs.push('--project-name', basename(root));
  } else if (!checkOnly) {
    console.warn(`⚠ Geen ${PY_LOCK} gevonden: SBOM bevat enkel de directe deps uit requirements.txt.`);
    console.warn(`  Volledige boom? Draai: uv pip compile requirements.txt -o ${PY_LOCK}`);
  }
}
if (type === 'universal') {
  // Statische site zonder manifest: zorg dat de (lege) SBOM toch het project
  // benoemt, zodat hij als inventaris-record herkenbaar is. Zodra hier deps
  // bijkomen (bv. een CMS/aanmeldplatform), schakelt het script vanzelf over.
  extraArgs.push('--project-name', basename(root));
}

// cdxgen draaien naar een tijdelijke map.
const workdir = mkdtempSync(join(tmpdir(), 'sbom-'));
const rawFile = join(workdir, 'bom.json');
let bom;
try {
  execFileSync(
    'npx',
    ['-y', `@cyclonedx/cdxgen@${CDXGEN_VERSION}`, '-t', type, '--no-recurse', '--lifecycle', 'pre-build', ...extraArgs, '-o', rawFile, scanDir],
    { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 128 * 1024 * 1024 },
  );
  bom = JSON.parse(readFileSync(rawFile, 'utf8'));
} finally {
  rmSync(workdir, { recursive: true, force: true });
  if (srcTmp) rmSync(srcTmp, { recursive: true, force: true });
}

// Vluchtige top-level velden weg.
if (bom.metadata) delete bom.metadata.timestamp;
delete bom.serialNumber;
// annotations = menselijke beschrijving met datum + eigen timestamp: ruis.
delete bom.annotations;

// Diep opschonen: ruis-properties weg, elke timestamp weg, paden relatief.
function clean(node) {
  if (Array.isArray(node)) return node.map(clean);
  if (node && typeof node === 'object') {
    const out = {};
    for (let [k, v] of Object.entries(node)) {
      if (k === 'timestamp') continue;
      if (k === 'properties' && Array.isArray(v)) v = v.filter((p) => !DROP_PROPS.has(p.name));
      out[k] = clean(v);
    }
    return out;
  }
  if (typeof node === 'string') {
    let s = node.split(root).join('.');
    // De tijdelijke scan-map (Python-lock) mag niet in de output lekken.
    if (srcToken) s = s.split(`${srcToken}/requirements.txt`).join(PY_LOCK).split(srcToken).join('.');
    return s;
  }
  return node;
}
const srcToken = srcTmp ? basename(srcTmp) : null;
bom = clean(bom);

// Universele/statische projecten leveren soms geen root-component. Synthetiseer
// er dan één uit de mapnaam, zodat de SBOM zichzelf benoemt voor de inventaris.
bom.metadata = bom.metadata || {};
if (!bom.metadata.component || !bom.metadata.component.name) {
  const name = basename(root);
  bom.metadata.component = { type: 'application', name, version: '0.0.0', 'bom-ref': name };
}

// Extra componenten die niet uit een manifest komen (bv. via een CDN geladen
// libs, vendored tools): expliciet gepind in sbom.extra.json naast dit project.
// Formaat: een array van CycloneDX-componenten, of { "components": [...] }.
const extraFile = join(root, 'sbom.extra.json');
if (existsSync(extraFile)) {
  const parsed = JSON.parse(readFileSync(extraFile, 'utf8'));
  const extra = Array.isArray(parsed) ? parsed : parsed.components ?? [];
  if (extra.length) {
    bom.components = bom.components ?? [];
    const seen = new Set(bom.components.map((c) => c['bom-ref'] ?? c.purl));
    for (const c of extra) {
      const key = c['bom-ref'] ?? c.purl;
      if (!seen.has(key)) {
        bom.components.push(c);
        seen.add(key);
      }
    }
  }
}

// Stabiel sorteren, zodat de volgorde niet van run tot run verschilt.
const refOf = (c) => String(c['bom-ref'] ?? c.purl ?? `${c.group ?? ''}:${c.name ?? ''}@${c.version ?? ''}`);
if (Array.isArray(bom.components)) {
  bom.components.sort((a, b) => refOf(a).localeCompare(refOf(b)));
  for (const c of bom.components) {
    if (Array.isArray(c.properties)) c.properties.sort((a, b) => (a.name + a.value).localeCompare(b.name + b.value));
  }
}
if (Array.isArray(bom.dependencies)) {
  bom.dependencies.sort((a, b) => String(a.ref).localeCompare(String(b.ref)));
  for (const d of bom.dependencies) if (Array.isArray(d.dependsOn)) d.dependsOn.sort();
}

// serialNumber afgeleid van de inhoud: zelfde dependencies = zelfde id.
const hash = createHash('sha256').update(JSON.stringify(bom)).digest('hex');
const uuid = [
  hash.slice(0, 8),
  hash.slice(8, 12),
  `5${hash.slice(13, 16)}`,
  ((parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80).toString(16) + hash.slice(18, 20),
  hash.slice(20, 32),
].join('-');

const { bomFormat, specVersion, ...rest } = bom;
const output = `${JSON.stringify({ bomFormat, specVersion, serialNumber: `urn:uuid:${uuid}`, ...rest }, null, 2)}\n`;

const components = bom.components?.length ?? 0;

if (checkOnly) {
  const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
  if (current !== output) {
    console.error('✗ sbom.cdx.json is niet up-to-date. Draai: npm run sbom');
    process.exit(1);
  }
  console.log(`✓ sbom.cdx.json is up-to-date (${components} componenten)`);
} else {
  writeFileSync(outFile, output);
  console.log(`✓ sbom.cdx.json geschreven (${components} componenten, type: ${type})`);
}
