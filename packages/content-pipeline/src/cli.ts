import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContentPack } from './buildSqlite';
import { loadAndValidateContent } from './loadContent';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const contentRoot = resolve(repoRoot, 'content');
const outputDir = resolve(repoRoot, 'dist/packs');
const mobileSeedOutputPath = resolve(
  repoRoot,
  'apps/mobile/assets/packs/bundled-seed-pack.json',
);

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'validate';
  const { bundle, issues } = loadAndValidateContent(contentRoot);

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  for (const warning of warnings) {
    console.warn(`[WARN] ${warning.code}${warning.source ? ` (${warning.source})` : ''}: ${warning.message}`);
  }
  for (const error of errors) {
    console.error(`[ERROR] ${error.code}${error.source ? ` (${error.source})` : ''}: ${error.message}`);
  }

  if (errors.length > 0 || !bundle) {
    console.error(`\nContent validation failed with ${errors.length} error(s).`);
    process.exit(1);
  }

  console.log(
    `Validated content release "${bundle.release.release_id}": ` +
      `${bundle.doctrine_references.length} doctrine refs, ` +
      `${bundle.units.length} units, ` +
      `${bundle.skill_nodes.length} skill nodes, ` +
      `${bundle.lessons.length} lessons, ` +
      `${bundle.exercises.length} exercises, ` +
      `${bundle.map_assets.length} map assets.`,
  );

  if (command === 'validate') {
    return;
  }

  if (command === 'build') {
    const result = await buildContentPack({
      bundle,
      outputDir,
      mobileSeedOutputPath,
      signingPrivateKeyPem: process.env.CONTENT_SIGNING_PRIVATE_KEY_PEM,
    });
    console.log(`\nBuilt versioned content pack:`);
    console.log(`  SQLite DB:   ${result.sqlitePath} (${result.manifest.sqlite_size_bytes} bytes)`);
    console.log(`  SHA-256:     ${result.manifest.sqlite_sha256}`);
    console.log(`  Manifest:    ${result.manifestPath}`);
    console.log(`  Mobile Seed: ${result.seedJsonPath}`);
    console.log(`  Signature:   ${result.manifest.signature_status}`);
    console.log(
      `  Flagged verification items (V-01..V-14): ${result.manifest.counts.flagged_verification_items}`,
    );
    return;
  }

  console.error(`Unknown command "${command}". Expected "validate" or "build".`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
