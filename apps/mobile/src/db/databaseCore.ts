import type {
  ContentBundle,
  DoctrineReference,
  Exercise,
  Lesson,
  MapAsset,
  SkillNode,
  Unit,
} from '@acer/content-schema';
import {
  classifyDecayBand,
  computeRetrievability,
  scheduleNextReview,
  type DecayUiBand,
  type StoredSrsCard,
} from '../srs/fsrsEngine';

export type SQLiteBindValue = string | number | null | Uint8Array | boolean;

export interface AsyncSQLiteStatement {
  executeAsync(params: SQLiteBindValue[]): Promise<unknown>;
  finalizeAsync(): Promise<void>;
}

export interface AsyncSQLiteDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SQLiteBindValue[]): Promise<unknown>;
  getAllAsync<T>(source: string, params: SQLiteBindValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SQLiteBindValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  prepareAsync(source: string): Promise<AsyncSQLiteStatement>;
}

export const CONTENT_BOOTSTRAP_DDL = `
CREATE TABLE IF NOT EXISTS content_release (
  release_id TEXT PRIMARY KEY NOT NULL,
  doctrine_baseline TEXT NOT NULL,
  published_at TEXT NOT NULL,
  min_app_version TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  changelog_md TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS doctrine_reference (
  ref_id TEXT PRIMARY KEY NOT NULL,
  publication_code TEXT NOT NULL,
  title_i18n TEXT NOT NULL,
  chapter_section TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL,
  classification TEXT NOT NULL,
  public_url TEXT
);
CREATE TABLE IF NOT EXISTS unit (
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
CREATE TABLE IF NOT EXISTS skill_node (
  node_id TEXT PRIMARY KEY NOT NULL,
  topic_id TEXT NOT NULL,
  unit_id TEXT NOT NULL,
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
CREATE TABLE IF NOT EXISTS lesson (
  lesson_id TEXT PRIMARY KEY NOT NULL,
  node_id TEXT NOT NULL,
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
CREATE TABLE IF NOT EXISTS exercise (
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
CREATE TABLE IF NOT EXISTS map_asset (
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
`;

export const USER_BOOTSTRAP_DDL = `
CREATE TABLE IF NOT EXISTS user_profile (
  user_id TEXT PRIMARY KEY NOT NULL,
  auth_provider TEXT NOT NULL,
  display_name TEXT NOT NULL,
  preferred_language TEXT NOT NULL,
  daily_xp_goal INTEGER NOT NULL,
  timezone TEXT NOT NULL,
  active_content_release_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lesson_attempt (
  attempt_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  content_release_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  local_calendar_date TEXT NOT NULL,
  score_pct REAL NOT NULL,
  xp_earned INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  offline_recorded INTEGER NOT NULL,
  exercise_results_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS skill_node_progress (
  user_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  status TEXT NOT NULL,
  completed_lesson_ids TEXT NOT NULL,
  mastery_level INTEGER NOT NULL,
  best_accuracy REAL NOT NULL,
  last_practiced_at TEXT,
  content_version_seen INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, node_id)
);
CREATE TABLE IF NOT EXISTS gamification_state (
  user_id TEXT PRIMARY KEY NOT NULL,
  total_xp INTEGER NOT NULL,
  req_credits INTEGER NOT NULL,
  current_streak_days INTEGER NOT NULL,
  longest_streak_days INTEGER NOT NULL,
  last_active_local_date TEXT,
  streak_freezes_available INTEGER NOT NULL,
  field_pause_start_date TEXT,
  field_pause_end_date TEXT,
  recomputed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS achievement_unlock (
  user_id TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlock_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  source_attempt_id TEXT,
  PRIMARY KEY (user_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS downloaded_pack (
  pack_id TEXT PRIMARY KEY NOT NULL,
  release_id TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  downloaded_at TEXT NOT NULL,
  pinned_for_offline INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_outbox (
  event_id TEXT PRIMARY KEY NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  last_error TEXT,
  acked_at TEXT
);
CREATE TABLE IF NOT EXISTS srs_card_state (
  user_id TEXT NOT NULL,
  concept_key TEXT NOT NULL,
  srs_profile TEXT NOT NULL,
  stability REAL NOT NULL,
  difficulty REAL NOT NULL,
  elapsed_days REAL NOT NULL,
  scheduled_days REAL NOT NULL,
  reps INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  state TEXT NOT NULL,
  due_at TEXT NOT NULL,
  last_review_at TEXT,
  last_rating INTEGER,
  content_version_reviewed INTEGER NOT NULL,
  doctrine_stale INTEGER NOT NULL,
  PRIMARY KEY (user_id, concept_key)
);
CREATE TABLE IF NOT EXISTS srs_review_log (
  review_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  concept_key TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  content_version INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  scheduled_days_before REAL NOT NULL,
  scheduled_days_after REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_srs_due ON srs_card_state (user_id, doctrine_stale DESC, due_at ASC);
`;

export interface NodeProgressView {
  node_id: string;
  status: string;
  completed_lesson_ids: string[];
  mastery_level: 0 | 1 | 2 | 3;
  best_accuracy: number;
  last_practiced_at: string | null;
}

export interface DueReviewItem {
  card: StoredSrsCard;
  exercise: Exercise;
  retrievability: number;
  decayBand: DecayUiBand;
}

export interface AppSnapshot {
  release: ContentBundle['release'];
  doctrineReferences: Record<string, DoctrineReference>;
  units: Unit[];
  skillNodes: SkillNode[];
  lessons: Lesson[];
  exercises: Record<string, Exercise>;
  mapAssets: Record<string, MapAsset>;
  profile: {
    user_id: string;
    auth_provider: string;
    display_name: string;
    daily_xp_goal: number;
    active_content_release_id: string;
  };
  gamification: {
    total_xp: number;
    req_credits: number;
    current_streak_days: number;
    longest_streak_days: number;
    last_active_local_date: string | null;
    streak_freezes_available: number;
    field_pause_start_date: string | null;
    field_pause_end_date: string | null;
  };
  nodeProgress: Record<string, NodeProgressView>;
  dueReviews: DueReviewItem[];
  totalSrsCards: number;
  downloadedPacks: Array<{
    pack_id: string;
    release_id: string;
    size_bytes: number;
    pinned_for_offline: boolean;
  }>;
  pendingOutboxCount: number;
  totalAttempts: number;
}

export interface ExerciseAttemptRecord {
  exercise_id: string;
  concept_key: string;
  srs_profile: Exercise['srs_profile'];
  content_version: number;
  correct: boolean;
  criticalSequenceError?: boolean;
  latencyMs: number;
}

export interface CompleteSessionInput {
  lessonId: string;
  nodeId: string;
  startedAtIso: string;
  results: ExerciseAttemptRecord[];
  isReviewSession?: boolean;
}

interface ContentReleaseRow {
  release_id: string;
  doctrine_baseline: string;
  published_at: string;
  min_app_version: string;
  manifest_sha256: string;
  changelog_md: string;
}

interface DoctrineReferenceRow {
  ref_id: string;
  publication_code: string;
  title_i18n: string;
  chapter_section: string;
  effective_date: string;
  status: string;
  classification: string;
  public_url: string | null;
}

interface UnitRow {
  unit_id: string;
  order_index: number;
  title_i18n: string;
  description_i18n: string;
  release_phase: string;
  bundled_in_binary: number;
  prerequisite_unit_ids: string;
  pack_id: string;
  capstone_node_id: string | null;
}

interface SkillNodeRow {
  node_id: string;
  topic_id: string;
  unit_id: string;
  order_index: number;
  dag_tier: number;
  node_type: string;
  title_i18n: string;
  description_i18n: string | null;
  prerequisite_node_ids: string;
  doctrine_ref_ids: string;
  xp_reward: number;
  max_mastery_level: number;
  is_deprecated: number;
  replacement_node_id: string | null;
  verification_json: string;
}

interface LessonRow {
  lesson_id: string;
  node_id: string;
  order_index: number;
  mode: string;
  srs_profile: string;
  title_i18n: string;
  doctrine_card_i18n: string | null;
  estimated_minutes: number;
  min_accuracy_pct: number;
  exercise_ids: string;
  content_hash: string;
  verification_json: string;
}

interface ExerciseRow {
  exercise_id: string;
  content_version: number;
  change_severity: string;
  concept_key: string;
  srs_profile: string;
  exercise_type: string;
  difficulty: number;
  skill_tags: string;
  doctrine_ref_ids: string;
  classification_attestation: string;
  verification_json: string;
  prompt_i18n: string;
  payload_json: string;
  grading_rubric_json: string;
  explanation_i18n: string;
  asset_refs: string;
  is_active: number;
}

interface MapAssetRow {
  map_asset_id: string;
  pack_id: string;
  render_mode: string;
  base_image_path: string;
  width_px: number;
  height_px: number;
  scale_m_per_px: number;
  grid_metadata_json: string;
  default_layers_json: string;
  sha256: string;
}

interface UserProfileRow {
  user_id: string;
  auth_provider: string;
  display_name: string;
  preferred_language: string;
  daily_xp_goal: number;
  timezone: string;
  active_content_release_id: string;
  created_at: string;
  updated_at: string;
}

interface GamificationStateRow {
  user_id: string;
  total_xp: number;
  req_credits: number;
  current_streak_days: number;
  longest_streak_days: number;
  last_active_local_date: string | null;
  streak_freezes_available: number;
  field_pause_start_date: string | null;
  field_pause_end_date: string | null;
  recomputed_at: string;
}

interface SkillNodeProgressRow {
  user_id: string;
  node_id: string;
  status: string;
  completed_lesson_ids: string;
  mastery_level: number;
  best_accuracy: number;
  last_practiced_at: string | null;
  content_version_seen: number;
  updated_at: string;
}

interface SrsCardStateRow {
  user_id: string;
  concept_key: string;
  srs_profile: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: string;
  due_at: string;
  last_review_at: string | null;
  last_rating: number | null;
  content_version_reviewed: number;
  doctrine_stale: number;
}

interface DownloadedPackRow {
  pack_id: string;
  release_id: string;
  size_bytes: number;
  sha256: string;
  downloaded_at: string;
  pinned_for_offline: number;
}

interface CountRow {
  count: number;
}

interface ContentSnapshotCache {
  release: ContentBundle['release'];
  doctrineReferences: Record<string, DoctrineReference>;
  units: Unit[];
  skillNodes: SkillNode[];
  lessons: Lesson[];
  exercises: Record<string, Exercise>;
  exerciseByConcept: Map<string, Exercise>;
  mapAssets: Record<string, MapAsset>;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getLocalCalendarDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function runBatchPrepared(
  db: AsyncSQLiteDatabase,
  sql: string,
  rows: SQLiteBindValue[][],
): Promise<void> {
  if (rows.length === 0) return;
  const stmt = await db.prepareAsync(sql);
  try {
    for (const params of rows) {
      await stmt.executeAsync(params);
    }
  } finally {
    await stmt.finalizeAsync();
  }
}

export interface AsyncDatabaseService {
  bootstrap(seed: ContentBundle, now?: Date): Promise<void>;
  loadAppSnapshot(now?: Date): Promise<AppSnapshot>;
  recordCompletedSession(
    params: CompleteSessionInput,
    now?: Date,
  ): Promise<{ xpEarned: number; scorePct: number }>;
  setDailyXpGoal(xpGoal: 15 | 30 | 50, now?: Date): Promise<void>;
  toggleFieldExPause(days?: number, now?: Date): Promise<void>;
}

export function createAsyncDatabaseService(
  contentDb: AsyncSQLiteDatabase,
  userDb: AsyncSQLiteDatabase,
): AsyncDatabaseService {
  let contentCache: ContentSnapshotCache | null = null;
  // Serialize user.sqlite write transactions so withTransactionAsync calls never interleave.
  let userWriteQueue: Promise<void> = Promise.resolve();

  const enqueueUserWrite = <T>(work: () => Promise<T>): Promise<T> => {
    const next = userWriteQueue.then(work, work);
    userWriteQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const seedContentDatabase = async (bundle: ContentBundle): Promise<void> => {
    await contentDb.withTransactionAsync(async () => {
      await contentDb.execAsync(`
        DELETE FROM lesson;
        DELETE FROM exercise;
        DELETE FROM skill_node;
        DELETE FROM unit;
        DELETE FROM doctrine_reference;
        DELETE FROM map_asset;
        DELETE FROM content_release;
      `);

      await contentDb.runAsync(
        `INSERT INTO content_release (
          release_id, doctrine_baseline, published_at, min_app_version, manifest_sha256, changelog_md
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          bundle.release.release_id,
          bundle.release.doctrine_baseline,
          bundle.release.published_at,
          bundle.release.min_app_version,
          'bundled_seed',
          bundle.release.changelog_md,
        ],
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO doctrine_reference (
          ref_id, publication_code, title_i18n, chapter_section, effective_date, status, classification, public_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.doctrine_references.map((ref) => [
          ref.ref_id,
          ref.publication_code,
          JSON.stringify(ref.title_i18n),
          ref.chapter_section,
          ref.effective_date,
          ref.status,
          ref.classification,
          ref.public_url ?? null,
        ]),
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO unit (
          unit_id, order_index, title_i18n, description_i18n, release_phase, bundled_in_binary,
          prerequisite_unit_ids, pack_id, capstone_node_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.units.map((u) => [
          u.unit_id,
          u.order_index,
          JSON.stringify(u.title_i18n),
          JSON.stringify(u.description_i18n),
          u.release_phase,
          u.bundled_in_binary ? 1 : 0,
          JSON.stringify(u.prerequisite_unit_ids),
          u.pack_id,
          u.capstone_node_id ?? null,
        ]),
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO skill_node (
          node_id, topic_id, unit_id, order_index, dag_tier, node_type, title_i18n, description_i18n,
          prerequisite_node_ids, doctrine_ref_ids, xp_reward, max_mastery_level, is_deprecated,
          replacement_node_id, verification_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.skill_nodes.map((n) => [
          n.node_id,
          n.topic_id,
          n.unit_id,
          n.order_index,
          n.dag_tier,
          n.node_type,
          JSON.stringify(n.title_i18n),
          n.description_i18n ? JSON.stringify(n.description_i18n) : null,
          JSON.stringify(n.prerequisite_node_ids),
          JSON.stringify(n.doctrine_ref_ids),
          n.xp_reward,
          n.max_mastery_level,
          n.is_deprecated ? 1 : 0,
          n.replacement_node_id ?? null,
          JSON.stringify(n.verification),
        ]),
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO lesson (
          lesson_id, node_id, order_index, mode, srs_profile, title_i18n, doctrine_card_i18n,
          estimated_minutes, min_accuracy_pct, exercise_ids, content_hash, verification_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.lessons.map((l) => [
          l.lesson_id,
          l.node_id,
          l.order_index,
          l.mode,
          l.srs_profile,
          JSON.stringify(l.title_i18n),
          l.doctrine_card_i18n ? JSON.stringify(l.doctrine_card_i18n) : null,
          l.estimated_minutes,
          l.min_accuracy_pct,
          JSON.stringify(l.exercise_ids),
          `${l.lesson_id}_v1`,
          JSON.stringify(l.verification),
        ]),
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO exercise (
          exercise_id, content_version, change_severity, concept_key, srs_profile, exercise_type,
          difficulty, skill_tags, doctrine_ref_ids, classification_attestation, verification_json,
          prompt_i18n, payload_json, grading_rubric_json, explanation_i18n, asset_refs, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.exercises.map((ex) => [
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
        ]),
      );

      await runBatchPrepared(
        contentDb,
        `INSERT INTO map_asset (
          map_asset_id, pack_id, render_mode, base_image_path, width_px, height_px,
          scale_m_per_px, grid_metadata_json, default_layers_json, sha256
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bundle.map_assets.map((m) => [
          m.map_asset_id,
          m.pack_id,
          m.render_mode,
          m.base_image_path,
          m.width_px,
          m.height_px,
          m.scale_m_per_px,
          JSON.stringify(m.grid_metadata),
          JSON.stringify(m.default_layers),
          'synthetic_plate_v1',
        ]),
      );
    });
    contentCache = null;
  };

  const loadContentSnapshot = async (): Promise<ContentSnapshotCache> => {
    if (contentCache) {
      return contentCache;
    }

    const releaseRow = await contentDb.getFirstAsync<ContentReleaseRow>(
      'SELECT * FROM content_release LIMIT 1',
      [],
    );
    if (!releaseRow) {
      throw new Error('content.sqlite is not initialized');
    }

    const [refRows, unitRows, nodeRows, lessonRows, exerciseRows, mapAssetRows] = await Promise.all([
      contentDb.getAllAsync<DoctrineReferenceRow>('SELECT * FROM doctrine_reference', []),
      contentDb.getAllAsync<UnitRow>('SELECT * FROM unit ORDER BY order_index ASC', []),
      contentDb.getAllAsync<SkillNodeRow>('SELECT * FROM skill_node ORDER BY order_index ASC', []),
      contentDb.getAllAsync<LessonRow>('SELECT * FROM lesson ORDER BY order_index ASC', []),
      contentDb.getAllAsync<ExerciseRow>('SELECT * FROM exercise', []),
      contentDb.getAllAsync<MapAssetRow>('SELECT * FROM map_asset', []),
    ]);

    const doctrineReferences: Record<string, DoctrineReference> = {};
    for (const r of refRows) {
      doctrineReferences[r.ref_id] = {
        ref_id: r.ref_id,
        publication_code: r.publication_code,
        title_i18n: JSON.parse(r.title_i18n),
        chapter_section: r.chapter_section,
        effective_date: r.effective_date,
        status: r.status as DoctrineReference['status'],
        classification: 'unclassified_public',
        public_url: r.public_url,
      };
    }

    const units: Unit[] = unitRows.map((u) => ({
      unit_id: u.unit_id,
      order_index: u.order_index,
      title_i18n: JSON.parse(u.title_i18n),
      description_i18n: JSON.parse(u.description_i18n),
      release_phase: u.release_phase as Unit['release_phase'],
      bundled_in_binary: u.bundled_in_binary === 1,
      prerequisite_unit_ids: JSON.parse(u.prerequisite_unit_ids),
      pack_id: u.pack_id,
      capstone_node_id: u.capstone_node_id,
    }));

    const skillNodes: SkillNode[] = nodeRows.map((n) => ({
      node_id: n.node_id,
      topic_id: n.topic_id,
      unit_id: n.unit_id,
      order_index: n.order_index,
      dag_tier: n.dag_tier,
      node_type: n.node_type as SkillNode['node_type'],
      title_i18n: JSON.parse(n.title_i18n),
      description_i18n: n.description_i18n ? JSON.parse(n.description_i18n) : undefined,
      prerequisite_node_ids: JSON.parse(n.prerequisite_node_ids),
      doctrine_ref_ids: JSON.parse(n.doctrine_ref_ids),
      xp_reward: n.xp_reward,
      max_mastery_level: n.max_mastery_level,
      is_deprecated: n.is_deprecated === 1,
      replacement_node_id: n.replacement_node_id,
      verification: JSON.parse(n.verification_json),
    }));

    const lessons: Lesson[] = lessonRows.map((l) => ({
      lesson_id: l.lesson_id,
      node_id: l.node_id,
      order_index: l.order_index,
      mode: l.mode as Lesson['mode'],
      srs_profile: l.srs_profile as Lesson['srs_profile'],
      title_i18n: JSON.parse(l.title_i18n),
      doctrine_card_i18n: l.doctrine_card_i18n ? JSON.parse(l.doctrine_card_i18n) : undefined,
      estimated_minutes: l.estimated_minutes,
      min_accuracy_pct: l.min_accuracy_pct,
      exercise_ids: JSON.parse(l.exercise_ids),
      verification: JSON.parse(l.verification_json),
    }));

    const exercises: Record<string, Exercise> = {};
    const exerciseByConcept = new Map<string, Exercise>();
    for (const row of exerciseRows) {
      const parsed = {
        exercise_id: row.exercise_id,
        content_version: row.content_version,
        change_severity: row.change_severity,
        concept_key: row.concept_key,
        srs_profile: row.srs_profile,
        exercise_type: row.exercise_type,
        difficulty: row.difficulty,
        skill_tags: JSON.parse(row.skill_tags),
        doctrine_ref_ids: JSON.parse(row.doctrine_ref_ids),
        classification_attestation: 'unclassified_public',
        verification: JSON.parse(row.verification_json),
        prompt_i18n: JSON.parse(row.prompt_i18n),
        payload: JSON.parse(row.payload_json),
        grading_rubric: JSON.parse(row.grading_rubric_json),
        explanation_i18n: JSON.parse(row.explanation_i18n),
        asset_refs: JSON.parse(row.asset_refs),
        is_active: row.is_active === 1,
      } as Exercise;
      exercises[row.exercise_id] = parsed;
      if (parsed.is_active && !exerciseByConcept.has(parsed.concept_key)) {
        exerciseByConcept.set(parsed.concept_key, parsed);
      }
    }

    const mapAssets: Record<string, MapAsset> = {};
    for (const m of mapAssetRows) {
      mapAssets[m.map_asset_id] = {
        map_asset_id: m.map_asset_id,
        pack_id: m.pack_id,
        render_mode: m.render_mode as MapAsset['render_mode'],
        base_image_path: m.base_image_path,
        width_px: m.width_px,
        height_px: m.height_px,
        scale_m_per_px: m.scale_m_per_px,
        synthetic_terrain_attestation: true,
        grid_metadata: JSON.parse(m.grid_metadata_json),
        default_layers: JSON.parse(m.default_layers_json),
      };
    }

    contentCache = {
      release: {
        release_id: releaseRow.release_id,
        doctrine_baseline: releaseRow.doctrine_baseline,
        published_at: releaseRow.published_at,
        min_app_version: releaseRow.min_app_version,
        changelog_md: releaseRow.changelog_md,
        classification_attestation: 'unclassified_public',
      },
      doctrineReferences,
      units,
      skillNodes,
      lessons,
      exercises,
      exerciseByConcept,
      mapAssets,
    };

    return contentCache;
  };

  return {
    async bootstrap(seed: ContentBundle, now: Date = new Date()): Promise<void> {
      await contentDb.execAsync(CONTENT_BOOTSTRAP_DDL);
      await userDb.execAsync(USER_BOOTSTRAP_DDL);

      const activeRelease = await contentDb.getFirstAsync<ContentReleaseRow>(
        'SELECT * FROM content_release LIMIT 1',
        [],
      );

      if (!activeRelease || activeRelease.release_id !== seed.release.release_id) {
        await seedContentDatabase(seed);
      }

      await enqueueUserWrite(async () => {
        const existingProfile = await userDb.getFirstAsync<UserProfileRow>(
          'SELECT * FROM user_profile LIMIT 1',
          [],
        );
        const nowIso = now.toISOString();

        if (!existingProfile) {
          const guestId = makeId('guest');
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto';
          await userDb.withTransactionAsync(async () => {
            await userDb.runAsync(
              `INSERT INTO user_profile (
                user_id, auth_provider, display_name, preferred_language, daily_xp_goal,
                timezone, active_content_release_id, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                guestId,
                'guest',
                'Candidate',
                'en',
                30,
                tz,
                seed.release.release_id,
                nowIso,
                nowIso,
              ],
            );

            await userDb.runAsync(
              `INSERT INTO gamification_state (
                user_id, total_xp, req_credits, current_streak_days, longest_streak_days,
                last_active_local_date, streak_freezes_available, field_pause_start_date,
                field_pause_end_date, recomputed_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [guestId, 0, 0, 0, 0, null, 1, null, null, nowIso],
            );
          });
        }

        const existingPack = await userDb.getFirstAsync<DownloadedPackRow>(
          'SELECT * FROM downloaded_pack WHERE pack_id = ? LIMIT 1',
          ['pack_unit_01'],
        );

        if (!existingPack) {
          await userDb.runAsync(
            `INSERT INTO downloaded_pack (
              pack_id, release_id, size_bytes, sha256, downloaded_at, pinned_for_offline
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
              'pack_unit_01',
              seed.release.release_id,
              JSON.stringify(seed).length,
              'bundled_binary_seed',
              nowIso,
              1,
            ],
          );
        }
      });
    },

    async loadAppSnapshot(now: Date = new Date()): Promise<AppSnapshot> {
      const content = await loadContentSnapshot();
      const [
        profileRow,
        gamificationRow,
        progressRows,
        srsRows,
        packRows,
        outboxCountRow,
        attemptCountRow,
      ] = await Promise.all([
        userDb.getFirstAsync<UserProfileRow>('SELECT * FROM user_profile LIMIT 1', []),
        userDb.getFirstAsync<GamificationStateRow>('SELECT * FROM gamification_state LIMIT 1', []),
        userDb.getAllAsync<SkillNodeProgressRow>('SELECT * FROM skill_node_progress', []),
        userDb.getAllAsync<SrsCardStateRow>('SELECT * FROM srs_card_state', []),
        userDb.getAllAsync<DownloadedPackRow>('SELECT * FROM downloaded_pack', []),
        userDb.getFirstAsync<CountRow>(
          'SELECT COUNT(*) as count FROM sync_outbox WHERE acked_at IS NULL',
          [],
        ),
        userDb.getFirstAsync<CountRow>('SELECT COUNT(*) as count FROM lesson_attempt', []),
      ]);

      if (!profileRow || !gamificationRow) {
        throw new Error('user.sqlite is not initialized');
      }

      const nodeProgress: Record<string, NodeProgressView> = {};
      for (const row of progressRows) {
        nodeProgress[row.node_id] = {
          node_id: row.node_id,
          status: row.status,
          completed_lesson_ids: JSON.parse(row.completed_lesson_ids),
          mastery_level: row.mastery_level as 0 | 1 | 2 | 3,
          best_accuracy: row.best_accuracy,
          last_practiced_at: row.last_practiced_at,
        };
      }

      const isFieldPaused = Boolean(gamificationRow.field_pause_start_date);
      const dueReviews: DueReviewItem[] = [];

      for (const row of srsRows) {
        const linkedExercise = content.exerciseByConcept.get(row.concept_key);
        if (!linkedExercise) continue;

        const card: StoredSrsCard = {
          concept_key: row.concept_key,
          srs_profile: row.srs_profile as StoredSrsCard['srs_profile'],
          stability: row.stability,
          difficulty: row.difficulty,
          elapsed_days: row.elapsed_days,
          scheduled_days: row.scheduled_days,
          reps: row.reps,
          lapses: row.lapses,
          state: row.state as StoredSrsCard['state'],
          due_at: row.due_at,
          last_review_at: row.last_review_at,
          last_rating: row.last_rating,
          content_version_reviewed: row.content_version_reviewed,
          doctrine_stale: row.doctrine_stale === 1,
        };

        const elapsedDays = card.last_review_at
          ? Math.max(0, (now.getTime() - new Date(card.last_review_at).getTime()) / 86_400_000)
          : 0;
        const retrievability = computeRetrievability(
          Math.max(card.stability, 1),
          elapsedDays,
          isFieldPaused ? elapsedDays : 0,
        );
        const decayBand = classifyDecayBand(retrievability, card.srs_profile);
        const isDue = card.doctrine_stale || new Date(card.due_at).getTime() <= now.getTime();

        if (isDue) {
          dueReviews.push({ card, exercise: linkedExercise, retrievability, decayBand });
        }
      }

      dueReviews.sort((a, b) => {
        if (a.card.doctrine_stale !== b.card.doctrine_stale) {
          return a.card.doctrine_stale ? -1 : 1;
        }
        return new Date(a.card.due_at).getTime() - new Date(b.card.due_at).getTime();
      });

      const downloadedPacks = packRows.map((p) => ({
        pack_id: p.pack_id,
        release_id: p.release_id,
        size_bytes: p.size_bytes,
        pinned_for_offline: p.pinned_for_offline === 1,
      }));

      return {
        release: content.release,
        doctrineReferences: content.doctrineReferences,
        units: content.units,
        skillNodes: content.skillNodes,
        lessons: content.lessons,
        exercises: content.exercises,
        mapAssets: content.mapAssets,
        profile: {
          user_id: profileRow.user_id,
          auth_provider: profileRow.auth_provider,
          display_name: profileRow.display_name,
          daily_xp_goal: profileRow.daily_xp_goal,
          active_content_release_id: profileRow.active_content_release_id,
        },
        gamification: {
          total_xp: gamificationRow.total_xp,
          req_credits: gamificationRow.req_credits,
          current_streak_days: gamificationRow.current_streak_days,
          longest_streak_days: gamificationRow.longest_streak_days,
          last_active_local_date: gamificationRow.last_active_local_date,
          streak_freezes_available: gamificationRow.streak_freezes_available,
          field_pause_start_date: gamificationRow.field_pause_start_date,
          field_pause_end_date: gamificationRow.field_pause_end_date,
        },
        nodeProgress,
        dueReviews,
        totalSrsCards: srsRows.length,
        downloadedPacks,
        pendingOutboxCount: Number(outboxCountRow?.count ?? 0),
        totalAttempts: Number(attemptCountRow?.count ?? 0),
      };
    },

    async recordCompletedSession(
      params: CompleteSessionInput,
      now: Date = new Date(),
    ): Promise<{ xpEarned: number; scorePct: number }> {
      const content = await loadContentSnapshot();
      const nowIso = now.toISOString();
      const today = getLocalCalendarDate(now);

      const correctCount = params.results.filter((r) => r.correct).length;
      const scorePct =
        params.results.length > 0 ? Math.round((correctCount / params.results.length) * 100) : 100;
      const baseXp = params.isReviewSession ? 15 : 20;
      const perfectBonus = scorePct === 100 ? 5 : 0;
      const xpEarned = baseXp + perfectBonus;
      const startedMs = new Date(params.startedAtIso).getTime();
      const durationSec = Number.isFinite(startedMs)
        ? Math.max(1, Math.round((now.getTime() - startedMs) / 1000))
        : 1;
      const attemptId = makeId('att');

      await enqueueUserWrite(async () => {
        await userDb.withTransactionAsync(async () => {
          const profileRow = await userDb.getFirstAsync<UserProfileRow>(
            'SELECT * FROM user_profile LIMIT 1',
            [],
          );
          const gamificationRow = await userDb.getFirstAsync<GamificationStateRow>(
            'SELECT * FROM gamification_state LIMIT 1',
            [],
          );
          if (!profileRow || !gamificationRow) {
            throw new Error('user.sqlite is not initialized');
          }
          const userId = profileRow.user_id;

          await userDb.runAsync(
            `INSERT INTO lesson_attempt (
              attempt_id, user_id, lesson_id, node_id, content_release_id, started_at,
              completed_at, local_calendar_date, score_pct, xp_earned, duration_sec,
              offline_recorded, exercise_results_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              attemptId,
              userId,
              params.lessonId,
              params.nodeId,
              content.release.release_id,
              params.startedAtIso,
              nowIso,
              today,
              scorePct,
              xpEarned,
              durationSec,
              1,
              JSON.stringify(params.results),
            ],
          );

          for (const item of params.results) {
            const existingRow = await userDb.getFirstAsync<SrsCardStateRow>(
              'SELECT * FROM srs_card_state WHERE user_id = ? AND concept_key = ? LIMIT 1',
              [userId, item.concept_key],
            );

            const existingCard: StoredSrsCard | null = existingRow
              ? {
                  concept_key: existingRow.concept_key,
                  srs_profile: existingRow.srs_profile as StoredSrsCard['srs_profile'],
                  stability: existingRow.stability,
                  difficulty: existingRow.difficulty,
                  elapsed_days: existingRow.elapsed_days,
                  scheduled_days: existingRow.scheduled_days,
                  reps: existingRow.reps,
                  lapses: existingRow.lapses,
                  state: existingRow.state as StoredSrsCard['state'],
                  due_at: existingRow.due_at,
                  last_review_at: existingRow.last_review_at,
                  last_rating: existingRow.last_rating,
                  content_version_reviewed: existingRow.content_version_reviewed,
                  doctrine_stale: existingRow.doctrine_stale === 1,
                }
              : null;

            const scheduled = scheduleNextReview(
              existingCard,
              item.concept_key,
              item.srs_profile,
              item.content_version,
              {
                correct: item.correct,
                criticalSequenceError: item.criticalSequenceError,
                latencyMs: item.latencyMs,
              },
              now,
            );

            await userDb.runAsync(
              `INSERT INTO srs_card_state (
                user_id, concept_key, srs_profile, stability, difficulty, elapsed_days,
                scheduled_days, reps, lapses, state, due_at, last_review_at, last_rating,
                content_version_reviewed, doctrine_stale
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
              ON CONFLICT(user_id, concept_key) DO UPDATE SET
                srs_profile = excluded.srs_profile,
                stability = excluded.stability,
                difficulty = excluded.difficulty,
                elapsed_days = excluded.elapsed_days,
                scheduled_days = excluded.scheduled_days,
                reps = excluded.reps,
                lapses = excluded.lapses,
                state = excluded.state,
                due_at = excluded.due_at,
                last_review_at = excluded.last_review_at,
                last_rating = excluded.last_rating,
                content_version_reviewed = excluded.content_version_reviewed,
                doctrine_stale = 0`,
              [
                userId,
                scheduled.nextCard.concept_key,
                scheduled.nextCard.srs_profile,
                scheduled.nextCard.stability,
                scheduled.nextCard.difficulty,
                scheduled.nextCard.elapsed_days,
                scheduled.nextCard.scheduled_days,
                scheduled.nextCard.reps,
                scheduled.nextCard.lapses,
                scheduled.nextCard.state,
                scheduled.nextCard.due_at,
                scheduled.nextCard.last_review_at,
                scheduled.nextCard.last_rating,
                scheduled.nextCard.content_version_reviewed,
              ],
            );

            await userDb.runAsync(
              `INSERT INTO srs_review_log (
                review_id, user_id, concept_key, exercise_id, content_version, rating,
                reviewed_at, duration_ms, scheduled_days_before, scheduled_days_after
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                makeId('rev'),
                userId,
                item.concept_key,
                item.exercise_id,
                item.content_version,
                scheduled.rating,
                nowIso,
                item.latencyMs,
                scheduled.scheduledDaysBefore,
                scheduled.nextCard.scheduled_days,
              ],
            );
          }

          if (!params.isReviewSession && params.nodeId !== 'review_batch') {
            const existingProgressRow = await userDb.getFirstAsync<SkillNodeProgressRow>(
              'SELECT * FROM skill_node_progress WHERE user_id = ? AND node_id = ? LIMIT 1',
              [userId, params.nodeId],
            );
            const existingCompleted: string[] = existingProgressRow
              ? JSON.parse(existingProgressRow.completed_lesson_ids)
              : [];
            const completedSet = new Set(existingCompleted);
            if (scorePct >= 75) {
              completedSet.add(params.lessonId);
            }

            const nodeLessons = content.lessons.filter((l) => l.node_id === params.nodeId);
            const memorizeLessons = nodeLessons.filter((l) => l.mode === 'memorize');
            const applyLessons = nodeLessons.filter((l) => l.mode === 'apply');

            const allMemorizeDone =
              memorizeLessons.length > 0 &&
              memorizeLessons.every((l) => completedSet.has(l.lesson_id));
            const allApplyDone =
              applyLessons.length === 0
                ? allMemorizeDone
                : applyLessons.every((l) => completedSet.has(l.lesson_id));

            let masteryLevel = existingProgressRow?.mastery_level ?? 0;
            if (allMemorizeDone && masteryLevel < 1) masteryLevel = 1;
            if (allMemorizeDone && allApplyDone && masteryLevel < 2) masteryLevel = 2;

            const bestAccuracy = Math.max(existingProgressRow?.best_accuracy ?? 0, scorePct);
            const status = masteryLevel >= 2 ? 'completed' : 'in_progress';

            await userDb.runAsync(
              `INSERT INTO skill_node_progress (
                user_id, node_id, status, completed_lesson_ids, mastery_level,
                best_accuracy, last_practiced_at, content_version_seen, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
              ON CONFLICT(user_id, node_id) DO UPDATE SET
                status = excluded.status,
                completed_lesson_ids = excluded.completed_lesson_ids,
                mastery_level = excluded.mastery_level,
                best_accuracy = excluded.best_accuracy,
                last_practiced_at = excluded.last_practiced_at,
                updated_at = excluded.updated_at`,
              [
                userId,
                params.nodeId,
                status,
                JSON.stringify(Array.from(completedSet)),
                masteryLevel,
                bestAccuracy,
                nowIso,
                nowIso,
              ],
            );
          }

          const isNewDay = gamificationRow.last_active_local_date !== today;
          const nextStreak = isNewDay
            ? gamificationRow.current_streak_days + 1
            : Math.max(1, gamificationRow.current_streak_days);
          const nextLongest = Math.max(gamificationRow.longest_streak_days, nextStreak);
          const creditBonus = scorePct === 100 ? 5 : 0;

          await userDb.runAsync(
            `UPDATE gamification_state
             SET total_xp = ?, req_credits = ?, current_streak_days = ?, longest_streak_days = ?,
                 last_active_local_date = ?, recomputed_at = ?
             WHERE user_id = ?`,
            [
              gamificationRow.total_xp + xpEarned,
              gamificationRow.req_credits + creditBonus,
              nextStreak,
              nextLongest,
              today,
              nowIso,
              userId,
            ],
          );

          await userDb.runAsync(
            `INSERT INTO sync_outbox (
              event_id, event_type, payload_json, created_at, attempts, last_error, acked_at
            ) VALUES (?, ?, ?, ?, 0, NULL, NULL)`,
            [
              makeId('evt'),
              params.isReviewSession ? 'srs_review_batch_completed' : 'lesson_attempt_recorded',
              JSON.stringify({
                attempt_id: attemptId,
                lesson_id: params.lessonId,
                node_id: params.nodeId,
                local_calendar_date: today,
                score_pct: scorePct,
                xp_earned: xpEarned,
              }),
              nowIso,
            ],
          );
        });
      });

      return { xpEarned, scorePct };
    },

    async setDailyXpGoal(xpGoal: 15 | 30 | 50, now: Date = new Date()): Promise<void> {
      await enqueueUserWrite(async () => {
        const profileRow = await userDb.getFirstAsync<UserProfileRow>(
          'SELECT * FROM user_profile LIMIT 1',
          [],
        );
        if (!profileRow) {
          throw new Error('user.sqlite is not initialized');
        }
        await userDb.runAsync(
          'UPDATE user_profile SET daily_xp_goal = ?, updated_at = ? WHERE user_id = ?',
          [xpGoal, now.toISOString(), profileRow.user_id],
        );
      });
    },

    async toggleFieldExPause(days = 7, now: Date = new Date()): Promise<void> {
      await enqueueUserWrite(async () => {
        const gamificationRow = await userDb.getFirstAsync<GamificationStateRow>(
          'SELECT * FROM gamification_state LIMIT 1',
          [],
        );
        if (!gamificationRow) {
          throw new Error('user.sqlite is not initialized');
        }
        const isActive = Boolean(gamificationRow.field_pause_start_date);
        if (isActive) {
          await userDb.runAsync(
            `UPDATE gamification_state
             SET field_pause_start_date = NULL, field_pause_end_date = NULL, recomputed_at = ?
             WHERE user_id = ?`,
            [now.toISOString(), gamificationRow.user_id],
          );
          return;
        }
        const end = new Date(now.getTime() + days * 86_400_000);
        await userDb.runAsync(
          `UPDATE gamification_state
           SET field_pause_start_date = ?, field_pause_end_date = ?, recomputed_at = ?
           WHERE user_id = ?`,
          [
            getLocalCalendarDate(now),
            getLocalCalendarDate(end),
            now.toISOString(),
            gamificationRow.user_id,
          ],
        );
      });
    },
  };
}
