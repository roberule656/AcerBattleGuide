import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import {
  scanTextForOpsecViolations,
  validateReferentialIntegrity,
  validateSkillTreeDag,
  type SkillNode,
} from '@acer/content-schema';
import { buildContentPack } from '../buildSqlite';
import { loadAndValidateContent } from '../loadContent';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../../..');
const contentRoot = resolve(repoRoot, 'content');

test('OPSEC scanner rejects classification banners, forces.gc.ca emails, and service numbers', () => {
  const issues = scanTextForOpsecViolations(
    'Marked PROTECTED B by j.doe@forces.gc.ca SN A12 345 678',
    'test.yaml',
  );
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has('OPSEC_CLASSIFICATION_MARKING'));
  assert.ok(codes.has('OPSEC_MILITARY_EMAIL'));
  assert.ok(codes.has('OPSEC_SERVICE_NUMBER'));
});

test('DAG validator detects cycles in skill_node prerequisites', () => {
  const mkNode = (id: string, prereqs: string[]): SkillNode => ({
    node_id: id,
    topic_id: id,
    unit_id: 'u1',
    order_index: 1,
    dag_tier: 1,
    node_type: 'core',
    title_i18n: { en: id },
    prerequisite_node_ids: prereqs,
    doctrine_ref_ids: ['ref-1'],
    xp_reward: 20,
    max_mastery_level: 3,
    is_deprecated: false,
    verification: { status: 'confirmed', gate_ids: [] },
  });

  const issues = validateSkillTreeDag([mkNode('a', ['b']), mkNode('b', ['a'])]);
  assert.ok(issues.some((i) => i.code === 'SKILL_TREE_CYCLE'));
});

test('Content repository validates cleanly and builds a queryable SQLite content pack', async () => {
  const { bundle, issues } = loadAndValidateContent(contentRoot);
  const errors = issues.filter((i) => i.severity === 'error');
  assert.equal(errors.length, 0, `Unexpected validation errors: ${JSON.stringify(errors)}`);
  assert.ok(bundle, 'Expected valid bundle');
  assert.equal(bundle.units.length, 5, 'Expected full Units 1-5');
  assert.ok(bundle.exercises.length >= 200, 'Expected Units 1-5 exercises');

  const exerciseTypes = new Set(bundle.exercises.map((e) => e.exercise_type));
  assert.ok(exerciseTypes.has('map_place_symbol'), 'Expected Phase 2 map_place_symbol exercise');
  assert.ok(exerciseTypes.has('map_trace_draw'), 'Expected Phase 2 map_trace_draw exercise');
  assert.ok(exerciseTypes.has('map_draw_arc_zone'), 'Expected Phase 2 map_draw_arc_zone exercise');

  const unit5Nodes = bundle.skill_nodes.filter(
    (n) => n.unit_id === 'unit_05_recce_and_operations',
  );
  assert.equal(unit5Nodes.length, 5, 'Expected 4 Unit 5 modules + Unit 5 capstone');

  const bd2Exercise = bundle.exercises.find((e) => e.exercise_id === 'ha-01-os-01');
  assert.ok(bd2Exercise && bd2Exercise.exercise_type === 'order_sequence');
  assert.deepEqual(bd2Exercise.grading_rubric.correct_order, [
    'bd2_s1_double_tap',
    'bd2_s2_dash',
    'bd2_s3_down',
    'bd2_s4_crawl',
    'bd2_s5_observe',
    'bd2_s6_communicate',
  ]);

  const gateIds = new Set([
    ...bundle.skill_nodes.flatMap((n) => n.verification.gate_ids),
    ...bundle.lessons.flatMap((l) => l.verification.gate_ids),
    ...bundle.exercises.flatMap((e) => e.verification.gate_ids),
  ]);
  assert.equal(
    gateIds.size,
    0,
    `Expected all Units 1-5 verification gates cleared, found: ${[...gateIds].join(', ')}`,
  );

  const nonConfirmed = [
    ...bundle.skill_nodes.filter((n) => n.verification.status !== 'confirmed').map((n) => n.node_id),
    ...bundle.lessons.filter((l) => l.verification.status !== 'confirmed').map((l) => l.lesson_id),
    ...bundle.exercises
      .filter((e) => e.verification.status !== 'confirmed')
      .map((e) => e.exercise_id),
  ];
  assert.equal(
    nonConfirmed.length,
    0,
    `Expected all Units 1-5 items confirmed, found: ${nonConfirmed.join(', ')}`,
  );

  const tmpOut = mkdtempSync(join(tmpdir(), 'acer-pack-'));
  try {
    const built = await buildContentPack({
      bundle,
      outputDir: tmpOut,
    });

    const SQL = await initSqlJs();
    const dbBytes = readFileSync(built.sqlitePath);
    const db = new SQL.Database(dbBytes);
    try {
      const releaseRow = db.exec('SELECT release_id FROM content_release');
      assert.equal(releaseRow[0]?.values[0]?.[0], bundle.release.release_id);

      const exCount = db.exec('SELECT COUNT(*) FROM exercise');
      assert.equal(exCount[0]?.values[0]?.[0], bundle.exercises.length);

      const nodeCount = db.exec('SELECT COUNT(*) FROM skill_node');
      assert.equal(nodeCount[0]?.values[0]?.[0], bundle.skill_nodes.length);

      const hsRow = db.exec(
        "SELECT payload_json, asset_refs FROM exercise WHERE exercise_id = 'hs-01-fc-01'",
      );
      const hsPayload = JSON.parse(String(hsRow[0]?.values[0]?.[0] ?? '{}'));
      const hsRefs = JSON.parse(String(hsRow[0]?.values[0]?.[1] ?? '[]')) as string[];
      assert.equal(hsPayload.cards[0]?.back_image?.asset_id, 'hs_acknowledge');
      assert.ok(hsPayload.cards[0]?.back_image?.alt_i18n?.en?.length > 0);
      assert.ok(hsRefs.includes('hs_acknowledge'));
    } finally {
      db.close();
    }
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('Flashcard visual assets resolve in mobile bundle and validator enforces asset_refs parity', () => {
  const { bundle, issues } = loadAndValidateContent(contentRoot);
  assert.equal(issues.filter((i) => i.severity === 'error').length, 0);
  assert.ok(bundle);

  const flashcardsAssetsDir = resolve(repoRoot, 'apps/mobile/assets/flashcards');
  const registrySource = readFileSync(
    resolve(repoRoot, 'apps/mobile/src/assets/flashcardAssets.ts'),
    'utf8',
  );

  const referencedIds = new Set<string>();
  for (const ex of bundle.exercises) {
    if (ex.exercise_type !== 'flashcards') continue;
    for (const card of ex.payload.cards) {
      for (const img of [card.front_image, card.back_image]) {
        if (!img) continue;
        referencedIds.add(img.asset_id);
        const hasAssetFile =
          existsSync(join(flashcardsAssetsDir, `${img.asset_id}.jpg`)) ||
          existsSync(join(flashcardsAssetsDir, `${img.asset_id}.png`));
        assert.ok(
          hasAssetFile,
          `Missing raster asset for flashcard image "${img.asset_id}" in apps/mobile/assets/flashcards/`,
        );
        assert.ok(
          registrySource.includes(`${img.asset_id}:`),
          `Flashcard image "${img.asset_id}" is not registered in flashcardAssets.ts`,
        );
      }
    }
  }
  assert.ok(referencedIds.size >= 30, `Expected >= 30 flashcard visual assets, got ${referencedIds.size}`);

  // Verify missing asset_refs is caught by referential integrity validator
  const brokenBundle = structuredClone(bundle);
  const hsExercise = brokenBundle.exercises.find((e) => e.exercise_id === 'hs-01-fc-01');
  assert.ok(hsExercise && hsExercise.exercise_type === 'flashcards');
  hsExercise.asset_refs = [];
  const brokenIssues = validateReferentialIntegrity(brokenBundle);
  assert.ok(brokenIssues.some((i) => i.code === 'FLASHCARD_IMAGE_MISSING_ASSET_REF'));
});
