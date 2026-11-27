import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import {
  scanTextForOpsecViolations,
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
  assert.ok(bundle.units.length >= 3, 'Expected MVP Units 1-3');
  assert.ok(bundle.exercises.length >= 10, 'Expected seeded Unit 1 exercises');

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
    } finally {
      db.close();
    }
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }
});
