import { createHash, sign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import initSqlJs from 'sql.js';
import type { ContentBundle, PackManifest } from '@acer/content-schema';

export const CONTENT_DB_DDL = `
PRAGMA foreign_keys = ON;

CREATE TABLE content_release (
  release_id TEXT PRIMARY KEY NOT NULL,
  doctrine_baseline TEXT NOT NULL,
  published_at TEXT NOT NULL,
  min_app_version TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  changelog_md TEXT NOT NULL
);

CREATE TABLE doctrine_reference (
  ref_id TEXT PRIMARY KEY NOT NULL,
  publication_code TEXT NOT NULL,
  title_i18n TEXT NOT NULL,
  chapter_section TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL,
  classification TEXT NOT NULL,
  public_url TEXT
);

CREATE TABLE unit (
  unit_id TEXT PRIMARY KEY NOT NULL,
  order_index INTEGER NOT NULL,
  title_i18n TEXT NOT NULL,
  description_i18n TEXT NOT NULL,
  release_phase TEXT NOT NULL,
  bundled_in_binary INTEGER NOT NULL,
  prerequisite_unit_ids TEXT NOT NULL,
  pack_id TEXT NOT NULL,
  capstone_node_id TEXT
);

CREATE TABLE skill_node (
  node_id TEXT PRIMARY KEY NOT NULL,
  topic_id TEXT NOT NULL,
  unit_id TEXT NOT NULL REFERENCES unit(unit_id),
  order_index INTEGER NOT NULL,
  dag_tier INTEGER NOT NULL,
  node_type TEXT NOT NULL,
  title_i18n TEXT NOT NULL,
  description_i18n TEXT,
  prerequisite_node_ids TEXT NOT NULL,
  doctrine_ref_ids TEXT NOT NULL,
  xp_reward INTEGER NOT NULL,
  max_mastery_level INTEGER NOT NULL,
  is_deprecated INTEGER NOT NULL,
  replacement_node_id TEXT,
  verification_json TEXT NOT NULL
);

CREATE TABLE lesson (
  lesson_id TEXT PRIMARY KEY NOT NULL,
  node_id TEXT NOT NULL REFERENCES skill_node(node_id),
  order_index INTEGER NOT NULL,
  mode TEXT NOT NULL,
  srs_profile TEXT NOT NULL,
  title_i18n TEXT NOT NULL,
  doctrine_card_i18n TEXT,
  estimated_minutes INTEGER NOT NULL,
  min_accuracy_pct INTEGER NOT NULL,
  exercise_ids TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  verification_json TEXT NOT NULL
);

CREATE TABLE exercise (
  exercise_id TEXT PRIMARY KEY NOT NULL,
  content_version INTEGER NOT NULL,
  change_severity TEXT NOT NULL,
  concept_key TEXT NOT NULL,
  srs_profile TEXT NOT NULL,
  exercise_type TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  skill_tags TEXT NOT NULL,
  doctrine_ref_ids TEXT NOT NULL,
  classification_attestation TEXT NOT NULL,
  verification_json TEXT NOT NULL,
  prompt_i18n TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  grading_rubric_json TEXT NOT NULL,
  explanation_i18n TEXT NOT NULL,
  asset_refs TEXT NOT NULL,
  is_active INTEGER NOT NULL
);

CREATE TABLE map_asset (
  map_asset_id TEXT PRIMARY KEY NOT NULL,
  pack_id TEXT NOT NULL,
  render_mode TEXT NOT NULL,
  base_image_path TEXT NOT NULL,
  width_px INTEGER NOT NULL,
  height_px INTEGER NOT NULL,
  scale_m_per_px REAL NOT NULL,
  grid_metadata_json TEXT NOT NULL,
  default_layers_json TEXT NOT NULL,
  sha256 TEXT NOT NULL
);

CREATE INDEX idx_skill_node_unit ON skill_node(unit_id, order_index);
CREATE INDEX idx_lesson_node ON lesson(node_id, order_index);
CREATE INDEX idx_exercise_concept_key ON exercise(concept_key);
`;

function sha256Hex(data: Buffer | Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

export interface BuildPackOptions {
  bundle: ContentBundle;
  outputDir: string;
  mobileSeedOutputPath?: string;
  signingPrivateKeyPem?: string;
}

export interface BuildPackOutput {
  sqlitePath: string;
  manifestPath: string;
  seedJsonPath?: string;
  manifest: PackManifest;
}

export async function buildContentPack(options: BuildPackOptions): Promise<BuildPackOutput> {
  const { bundle, outputDir, mobileSeedOutputPath, signingPrivateKeyPem } = options;
  const SQL = await initSqlJs();
  const db = new SQL.Database();

  try {
    db.run(CONTENT_DB_DDL);

    const seedJsonString = `${JSON.stringify(bundle, null, 2)}\n`;
    const seedJsonSha256 = sha256Hex(seedJsonString);

    db.run(
      `INSERT INTO content_release (release_id, doctrine_baseline, published_at, min_app_version, manifest_sha256, changelog_md)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        bundle.release.release_id,
        bundle.release.doctrine_baseline,
        bundle.release.published_at,
        bundle.release.min_app_version,
        seedJsonSha256,
        bundle.release.changelog_md,
      ],
    );

    for (const ref of bundle.doctrine_references) {
      db.run(
        `INSERT INTO doctrine_reference (ref_id, publication_code, title_i18n, chapter_section, effective_date, status, classification, public_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ref.ref_id,
          ref.publication_code,
          JSON.stringify(ref.title_i18n),
          ref.chapter_section,
          ref.effective_date,
          ref.status,
          ref.classification,
          ref.public_url ?? null,
        ],
      );
    }

    for (const unit of bundle.units) {
      db.run(
        `INSERT INTO unit (unit_id, order_index, title_i18n, description_i18n, release_phase, bundled_in_binary, prerequisite_unit_ids, pack_id, capstone_node_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          unit.unit_id,
          unit.order_index,
          JSON.stringify(unit.title_i18n),
          JSON.stringify(unit.description_i18n),
          unit.release_phase,
          unit.bundled_in_binary ? 1 : 0,
          JSON.stringify(unit.prerequisite_unit_ids),
          unit.pack_id,
          unit.capstone_node_id ?? null,
        ],
      );
    }

    for (const node of bundle.skill_nodes) {
      db.run(
        `INSERT INTO skill_node (node_id, topic_id, unit_id, order_index, dag_tier, node_type, title_i18n, description_i18n, prerequisite_node_ids, doctrine_ref_ids, xp_reward, max_mastery_level, is_deprecated, replacement_node_id, verification_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          node.node_id,
          node.topic_id,
          node.unit_id,
          node.order_index,
          node.dag_tier,
          node.node_type,
          JSON.stringify(node.title_i18n),
          node.description_i18n ? JSON.stringify(node.description_i18n) : null,
          JSON.stringify(node.prerequisite_node_ids),
          JSON.stringify(node.doctrine_ref_ids),
          node.xp_reward,
          node.max_mastery_level,
          node.is_deprecated ? 1 : 0,
          node.replacement_node_id ?? null,
          JSON.stringify(node.verification),
        ],
      );
    }

    for (const lesson of bundle.lessons) {
      const lessonHash = sha256Hex(JSON.stringify(lesson));
      db.run(
        `INSERT INTO lesson (lesson_id, node_id, order_index, mode, srs_profile, title_i18n, doctrine_card_i18n, estimated_minutes, min_accuracy_pct, exercise_ids, content_hash, verification_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          lesson.lesson_id,
          lesson.node_id,
          lesson.order_index,
          lesson.mode,
          lesson.srs_profile,
          JSON.stringify(lesson.title_i18n),
          lesson.doctrine_card_i18n ? JSON.stringify(lesson.doctrine_card_i18n) : null,
          lesson.estimated_minutes,
          lesson.min_accuracy_pct,
          JSON.stringify(lesson.exercise_ids),
          lessonHash,
          JSON.stringify(lesson.verification),
        ],
      );
    }

    for (const ex of bundle.exercises) {
      db.run(
        `INSERT INTO exercise (exercise_id, content_version, change_severity, concept_key, srs_profile, exercise_type, difficulty, skill_tags, doctrine_ref_ids, classification_attestation, verification_json, prompt_i18n, payload_json, grading_rubric_json, explanation_i18n, asset_refs, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ex.exercise_id,
          ex.content_version,
          ex.change_severity,
          ex.concept_key,
          ex.srs_profile,
          ex.exercise_type,
          ex.difficulty,
          JSON.stringify(ex.skill_tags),
          JSON.stringify(ex.doctrine_ref_ids),
          ex.classification_attestation,
          JSON.stringify(ex.verification),
          JSON.stringify(ex.prompt_i18n),
          JSON.stringify(ex.payload),
          JSON.stringify(ex.grading_rubric),
          JSON.stringify(ex.explanation_i18n),
          JSON.stringify(ex.asset_refs),
          ex.is_active ? 1 : 0,
        ],
      );
    }

    for (const asset of bundle.map_assets) {
      const assetHash = sha256Hex(JSON.stringify(asset));
      db.run(
        `INSERT INTO map_asset (map_asset_id, pack_id, render_mode, base_image_path, width_px, height_px, scale_m_per_px, grid_metadata_json, default_layers_json, sha256)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asset.map_asset_id,
          asset.pack_id,
          asset.render_mode,
          asset.base_image_path,
          asset.width_px,
          asset.height_px,
          asset.scale_m_per_px,
          JSON.stringify(asset.grid_metadata),
          JSON.stringify(asset.default_layers),
          assetHash,
        ],
      );
    }

    const sqliteBytes = Buffer.from(db.export());
    const sqliteSha256 = sha256Hex(sqliteBytes);
    const releaseDir = join(outputDir, bundle.release.release_id);
    mkdirSync(releaseDir, { recursive: true });

    const sqliteFilename = `content-${bundle.release.release_id}.sqlite`;
    const sqlitePath = join(releaseDir, sqliteFilename);
    writeFileSync(sqlitePath, sqliteBytes);

    const flaggedCount =
      bundle.skill_nodes.filter((n) => n.verification.gate_ids.length > 0).length +
      bundle.lessons.filter((l) => l.verification.gate_ids.length > 0).length +
      bundle.exercises.filter((e) => e.verification.gate_ids.length > 0).length;

    let signatureBase64: string | null = null;
    let signatureStatus: PackManifest['signature_status'] = 'unsigned_dev_build';

    if (signingPrivateKeyPem) {
      const payloadToSign = Buffer.from(
        `${bundle.release.release_id}:${sqliteSha256}:${seedJsonSha256}`,
        'utf8',
      );
      signatureBase64 = sign(null, payloadToSign, signingPrivateKeyPem).toString('base64');
      signatureStatus = 'signed_ed25519';
    }

    const manifest: PackManifest = {
      release_id: bundle.release.release_id,
      doctrine_baseline: bundle.release.doctrine_baseline,
      published_at: bundle.release.published_at,
      min_app_version: bundle.release.min_app_version,
      sqlite_filename: sqliteFilename,
      sqlite_sha256: sqliteSha256,
      sqlite_size_bytes: sqliteBytes.byteLength,
      seed_json_sha256: seedJsonSha256,
      signature_status: signatureStatus,
      signature_base64: signatureBase64,
      counts: {
        doctrine_references: bundle.doctrine_references.length,
        units: bundle.units.length,
        skill_nodes: bundle.skill_nodes.length,
        lessons: bundle.lessons.length,
        exercises: bundle.exercises.length,
        map_assets: bundle.map_assets.length,
        flagged_verification_items: flaggedCount,
      },
    };

    const manifestPath = join(releaseDir, 'manifest.json');
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    if (mobileSeedOutputPath) {
      mkdirSync(join(mobileSeedOutputPath, '..'), { recursive: true });
      writeFileSync(mobileSeedOutputPath, seedJsonString);
    }

    return {
      sqlitePath,
      manifestPath,
      seedJsonPath: mobileSeedOutputPath,
      manifest,
    };
  } finally {
    db.close();
  }
}
