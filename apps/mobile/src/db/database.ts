import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import type {
  ContentBundle,
  DoctrineReference,
  Exercise,
  Lesson,
  MapAsset,
  SkillNode,
  Unit,
} from '@acer/content-schema';
import bundledSeedPack from '../../assets/packs/bundled-seed-pack.json';
import * as contentSchema from './contentSchema';
import * as userSchema from './userSchema';
import {
  classifyDecayBand,
  computeRetrievability,
  scheduleNextReview,
  type DecayUiBand,
  type StoredSrsCard,
} from '../srs/fsrsEngine';

const CONTENT_DB_NAME = 'content.sqlite';
const USER_DB_NAME = 'user.sqlite';

const CONTENT_BOOTSTRAP_DDL = `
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

const USER_BOOTSTRAP_DDL = `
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

let contentSqlite: SQLite.SQLiteDatabase | null = null;
let userSqlite: SQLite.SQLiteDatabase | null = null;
let contentDbInstance: ReturnType<typeof drizzle<typeof contentSchema>> | null = null;
let userDbInstance: ReturnType<typeof drizzle<typeof userSchema>> | null = null;
let initPromise: Promise<void> | null = null;

function getContentHandles() {
  if (!contentSqlite || !contentDbInstance) {
    throw new Error('content.sqlite is not initialized. Call initializeDatabases() first.');
  }
  return { sqlite: contentSqlite, db: contentDbInstance };
}

function getUserHandles() {
  if (!userSqlite || !userDbInstance) {
    throw new Error('user.sqlite is not initialized. Call initializeDatabases() first.');
  }
  return { sqlite: userSqlite, db: userDbInstance };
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

export async function initializeDatabases(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    if (Platform.OS === 'web' && typeof SharedArrayBuffer === 'undefined') {
      throw new Error(
        'Web SQLite requires a cross-origin isolated HTTPS context (SharedArrayBuffer unavailable). ' +
          'Serve the app over HTTPS (e.g. Tailscale Serve) with Cross-Origin-Opener-Policy: same-origin ' +
          'and Cross-Origin-Embedder-Policy: require-corp.',
      );
    }

    const openedContent = await SQLite.openDatabaseAsync(CONTENT_DB_NAME);
    const openedUser = await SQLite.openDatabaseAsync(USER_DB_NAME);
    contentSqlite = openedContent;
    userSqlite = openedUser;
    contentDbInstance = drizzle(openedContent, { schema: contentSchema });
    userDbInstance = drizzle(openedUser, { schema: userSchema });

    const { db: contentDb } = getContentHandles();
    const { db: userDb } = getUserHandles();

    openedContent.execSync(CONTENT_BOOTSTRAP_DDL);
    openedUser.execSync(USER_BOOTSTRAP_DDL);

    const seed = bundledSeedPack as unknown as ContentBundle;
    const existingReleases = contentDb.select().from(contentSchema.contentRelease).all();
    const activeRelease = existingReleases[0];

    if (!activeRelease || activeRelease.release_id !== seed.release.release_id) {
      seedContentDatabase(seed);
    }

    const existingProfiles = userDb.select().from(userSchema.userProfile).all();
    const nowIso = new Date().toISOString();

    if (existingProfiles.length === 0) {
      const guestId = makeId('guest');
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto';
      userDb
        .insert(userSchema.userProfile)
        .values({
          user_id: guestId,
          auth_provider: 'guest',
          display_name: 'Candidate',
          preferred_language: 'en',
          daily_xp_goal: 30,
          timezone: tz,
          active_content_release_id: seed.release.release_id,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .run();

      userDb
        .insert(userSchema.gamificationState)
        .values({
          user_id: guestId,
          total_xp: 0,
          req_credits: 0,
          current_streak_days: 0,
          longest_streak_days: 0,
          last_active_local_date: null,
          streak_freezes_available: 1,
          field_pause_start_date: null,
          field_pause_end_date: null,
          recomputed_at: nowIso,
        })
        .run();
    }

    const existingPack = userDb
      .select()
      .from(userSchema.downloadedPack)
      .where(eq(userSchema.downloadedPack.pack_id, 'pack_unit_01'))
      .all();

    if (existingPack.length === 0) {
      userDb
        .insert(userSchema.downloadedPack)
        .values({
          pack_id: 'pack_unit_01',
          release_id: seed.release.release_id,
          size_bytes: JSON.stringify(seed).length,
          sha256: 'bundled_binary_seed',
          downloaded_at: nowIso,
          pinned_for_offline: 1,
        })
        .run();
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

function seedContentDatabase(bundle: ContentBundle): void {
  const { sqlite: contentSqlite, db: contentDb } = getContentHandles();
  contentSqlite.withTransactionSync(() => {
    contentSqlite.execSync(`
      DELETE FROM lesson;
      DELETE FROM exercise;
      DELETE FROM skill_node;
      DELETE FROM unit;
      DELETE FROM doctrine_reference;
      DELETE FROM map_asset;
      DELETE FROM content_release;
    `);

    contentDb
      .insert(contentSchema.contentRelease)
      .values({
        release_id: bundle.release.release_id,
        doctrine_baseline: bundle.release.doctrine_baseline,
        published_at: bundle.release.published_at,
        min_app_version: bundle.release.min_app_version,
        manifest_sha256: 'bundled_seed',
        changelog_md: bundle.release.changelog_md,
      })
      .run();

    for (const ref of bundle.doctrine_references) {
      contentDb
        .insert(contentSchema.doctrineReference)
        .values({
          ref_id: ref.ref_id,
          publication_code: ref.publication_code,
          title_i18n: JSON.stringify(ref.title_i18n),
          chapter_section: ref.chapter_section,
          effective_date: ref.effective_date,
          status: ref.status,
          classification: ref.classification,
          public_url: ref.public_url ?? null,
        })
        .run();
    }

    for (const u of bundle.units) {
      contentDb
        .insert(contentSchema.unit)
        .values({
          unit_id: u.unit_id,
          order_index: u.order_index,
          title_i18n: JSON.stringify(u.title_i18n),
          description_i18n: JSON.stringify(u.description_i18n),
          release_phase: u.release_phase,
          bundled_in_binary: u.bundled_in_binary ? 1 : 0,
          prerequisite_unit_ids: JSON.stringify(u.prerequisite_unit_ids),
          pack_id: u.pack_id,
          capstone_node_id: u.capstone_node_id ?? null,
        })
        .run();
    }

    for (const n of bundle.skill_nodes) {
      contentDb
        .insert(contentSchema.skillNode)
        .values({
          node_id: n.node_id,
          topic_id: n.topic_id,
          unit_id: n.unit_id,
          order_index: n.order_index,
          dag_tier: n.dag_tier,
          node_type: n.node_type,
          title_i18n: JSON.stringify(n.title_i18n),
          description_i18n: n.description_i18n ? JSON.stringify(n.description_i18n) : null,
          prerequisite_node_ids: JSON.stringify(n.prerequisite_node_ids),
          doctrine_ref_ids: JSON.stringify(n.doctrine_ref_ids),
          xp_reward: n.xp_reward,
          max_mastery_level: n.max_mastery_level,
          is_deprecated: n.is_deprecated ? 1 : 0,
          replacement_node_id: n.replacement_node_id ?? null,
          verification_json: JSON.stringify(n.verification),
        })
        .run();
    }

    for (const l of bundle.lessons) {
      contentDb
        .insert(contentSchema.lesson)
        .values({
          lesson_id: l.lesson_id,
          node_id: l.node_id,
          order_index: l.order_index,
          mode: l.mode,
          srs_profile: l.srs_profile,
          title_i18n: JSON.stringify(l.title_i18n),
          doctrine_card_i18n: l.doctrine_card_i18n ? JSON.stringify(l.doctrine_card_i18n) : null,
          estimated_minutes: l.estimated_minutes,
          min_accuracy_pct: l.min_accuracy_pct,
          exercise_ids: JSON.stringify(l.exercise_ids),
          content_hash: `${l.lesson_id}_v1`,
          verification_json: JSON.stringify(l.verification),
        })
        .run();
    }

    for (const ex of bundle.exercises) {
      contentDb
        .insert(contentSchema.exercise)
        .values({
          exercise_id: ex.exercise_id,
          content_version: ex.content_version,
          change_severity: ex.change_severity,
          concept_key: ex.concept_key,
          srs_profile: ex.srs_profile,
          exercise_type: ex.exercise_type,
          difficulty: ex.difficulty,
          skill_tags: JSON.stringify(ex.skill_tags),
          doctrine_ref_ids: JSON.stringify(ex.doctrine_ref_ids),
          classification_attestation: ex.classification_attestation,
          verification_json: JSON.stringify(ex.verification),
          prompt_i18n: JSON.stringify(ex.prompt_i18n),
          payload_json: JSON.stringify(ex.payload),
          grading_rubric_json: JSON.stringify(ex.grading_rubric),
          explanation_i18n: JSON.stringify(ex.explanation_i18n),
          asset_refs: JSON.stringify(ex.asset_refs),
          is_active: ex.is_active ? 1 : 0,
        })
        .run();
    }

    for (const m of bundle.map_assets) {
      contentDb
        .insert(contentSchema.mapAsset)
        .values({
          map_asset_id: m.map_asset_id,
          pack_id: m.pack_id,
          render_mode: m.render_mode,
          base_image_path: m.base_image_path,
          width_px: m.width_px,
          height_px: m.height_px,
          scale_m_per_px: m.scale_m_per_px,
          grid_metadata_json: JSON.stringify(m.grid_metadata),
          default_layers_json: JSON.stringify(m.default_layers),
          sha256: 'synthetic_plate_v1',
        })
        .run();
    }
  });
}

export function loadAppSnapshot(): AppSnapshot {
  const { db: contentDb } = getContentHandles();
  const { db: userDb } = getUserHandles();
  const releaseRow = contentDb.select().from(contentSchema.contentRelease).all()[0];
  if (!releaseRow) {
    throw new Error('content.sqlite is not initialized');
  }

  const refRows = contentDb.select().from(contentSchema.doctrineReference).all();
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

  const units: Unit[] = contentDb
    .select()
    .from(contentSchema.unit)
    .all()
    .map((u) => ({
      unit_id: u.unit_id,
      order_index: u.order_index,
      title_i18n: JSON.parse(u.title_i18n),
      description_i18n: JSON.parse(u.description_i18n),
      release_phase: u.release_phase as Unit['release_phase'],
      bundled_in_binary: u.bundled_in_binary === 1,
      prerequisite_unit_ids: JSON.parse(u.prerequisite_unit_ids),
      pack_id: u.pack_id,
      capstone_node_id: u.capstone_node_id,
    }))
    .sort((a, b) => a.order_index - b.order_index);

  const skillNodes: SkillNode[] = contentDb
    .select()
    .from(contentSchema.skillNode)
    .all()
    .map((n) => ({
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
    }))
    .sort((a, b) => a.order_index - b.order_index);

  const lessons: Lesson[] = contentDb
    .select()
    .from(contentSchema.lesson)
    .all()
    .map((l) => ({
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
    }))
    .sort((a, b) => a.order_index - b.order_index);

  const exercises: Record<string, Exercise> = {};
  const exerciseByConcept = new Map<string, Exercise>();
  for (const row of contentDb.select().from(contentSchema.exercise).all()) {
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
  for (const m of contentDb.select().from(contentSchema.mapAsset).all()) {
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

  const profileRow = userDb.select().from(userSchema.userProfile).all()[0];
  const gamificationRow = userDb.select().from(userSchema.gamificationState).all()[0];
  if (!profileRow || !gamificationRow) {
    throw new Error('user.sqlite is not initialized');
  }

  const nodeProgress: Record<string, NodeProgressView> = {};
  for (const row of userDb.select().from(userSchema.skillNodeProgress).all()) {
    nodeProgress[row.node_id] = {
      node_id: row.node_id,
      status: row.status,
      completed_lesson_ids: JSON.parse(row.completed_lesson_ids),
      mastery_level: row.mastery_level as 0 | 1 | 2 | 3,
      best_accuracy: row.best_accuracy,
      last_practiced_at: row.last_practiced_at,
    };
  }

  const srsRows = userDb.select().from(userSchema.srsCardState).all();
  const now = new Date();
  const isFieldPaused = Boolean(gamificationRow.field_pause_start_date);
  const dueReviews: DueReviewItem[] = [];

  for (const row of srsRows) {
    const linkedExercise = exerciseByConcept.get(row.concept_key);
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

  const downloadedPacks = userDb
    .select()
    .from(userSchema.downloadedPack)
    .all()
    .map((p) => ({
      pack_id: p.pack_id,
      release_id: p.release_id,
      size_bytes: p.size_bytes,
      pinned_for_offline: p.pinned_for_offline === 1,
    }));

  const pendingOutboxCount = userDb
    .select()
    .from(userSchema.syncOutbox)
    .all()
    .filter((row) => row.acked_at === null).length;

  const totalAttempts = userDb.select().from(userSchema.lessonAttempt).all().length;

  return {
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
    mapAssets,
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
    pendingOutboxCount,
    totalAttempts,
  };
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

export function recordCompletedSession(params: {
  lessonId: string;
  nodeId: string;
  startedAtIso: string;
  results: ExerciseAttemptRecord[];
  isReviewSession?: boolean;
}): { xpEarned: number; scorePct: number } {
  const snapshot = loadAppSnapshot();
  const userId = snapshot.profile.user_id;
  const now = new Date();
  const nowIso = now.toISOString();
  const today = getLocalCalendarDate(now);

  const correctCount = params.results.filter((r) => r.correct).length;
  const scorePct =
    params.results.length > 0 ? Math.round((correctCount / params.results.length) * 100) : 100;
  const baseXp = params.isReviewSession ? 15 : 20;
  const perfectBonus = scorePct === 100 ? 5 : 0;
  const xpEarned = baseXp + perfectBonus;
  const durationSec = Math.max(
    1,
    Math.round((now.getTime() - new Date(params.startedAtIso).getTime()) / 1000),
  );
  const attemptId = makeId('att');
  const { sqlite: userSqlite, db: userDb } = getUserHandles();

  userSqlite.withTransactionSync(() => {
    userDb
      .insert(userSchema.lessonAttempt)
      .values({
        attempt_id: attemptId,
        user_id: userId,
        lesson_id: params.lessonId,
        node_id: params.nodeId,
        content_release_id: snapshot.release.release_id,
        started_at: params.startedAtIso,
        completed_at: nowIso,
        local_calendar_date: today,
        score_pct: scorePct,
        xp_earned: xpEarned,
        duration_sec: durationSec,
        offline_recorded: 1,
        exercise_results_json: JSON.stringify(params.results),
      })
      .run();

    for (const item of params.results) {
      const existingRow = userDb
        .select()
        .from(userSchema.srsCardState)
        .where(eq(userSchema.srsCardState.concept_key, item.concept_key))
        .all()[0];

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

      if (existingRow) {
        userDb
          .update(userSchema.srsCardState)
          .set({
            stability: scheduled.nextCard.stability,
            difficulty: scheduled.nextCard.difficulty,
            elapsed_days: scheduled.nextCard.elapsed_days,
            scheduled_days: scheduled.nextCard.scheduled_days,
            reps: scheduled.nextCard.reps,
            lapses: scheduled.nextCard.lapses,
            state: scheduled.nextCard.state,
            due_at: scheduled.nextCard.due_at,
            last_review_at: scheduled.nextCard.last_review_at,
            last_rating: scheduled.nextCard.last_rating,
            content_version_reviewed: scheduled.nextCard.content_version_reviewed,
            doctrine_stale: 0,
          })
          .where(eq(userSchema.srsCardState.concept_key, item.concept_key))
          .run();
      } else {
        userDb
          .insert(userSchema.srsCardState)
          .values({
            user_id: userId,
            concept_key: scheduled.nextCard.concept_key,
            srs_profile: scheduled.nextCard.srs_profile,
            stability: scheduled.nextCard.stability,
            difficulty: scheduled.nextCard.difficulty,
            elapsed_days: scheduled.nextCard.elapsed_days,
            scheduled_days: scheduled.nextCard.scheduled_days,
            reps: scheduled.nextCard.reps,
            lapses: scheduled.nextCard.lapses,
            state: scheduled.nextCard.state,
            due_at: scheduled.nextCard.due_at,
            last_review_at: scheduled.nextCard.last_review_at,
            last_rating: scheduled.nextCard.last_rating,
            content_version_reviewed: scheduled.nextCard.content_version_reviewed,
            doctrine_stale: 0,
          })
          .run();
      }

      userDb
        .insert(userSchema.srsReviewLog)
        .values({
          review_id: makeId('rev'),
          user_id: userId,
          concept_key: item.concept_key,
          exercise_id: item.exercise_id,
          content_version: item.content_version,
          rating: scheduled.rating,
          reviewed_at: nowIso,
          duration_ms: item.latencyMs,
          scheduled_days_before: scheduled.scheduledDaysBefore,
          scheduled_days_after: scheduled.nextCard.scheduled_days,
        })
        .run();
    }

    if (!params.isReviewSession && params.nodeId !== 'review_batch') {
      const existingProgress = snapshot.nodeProgress[params.nodeId];
      const completedSet = new Set(existingProgress?.completed_lesson_ids ?? []);
      if (scorePct >= 75) {
        completedSet.add(params.lessonId);
      }
      const nodeLessons = snapshot.lessons.filter((l) => l.node_id === params.nodeId);
      const memorizeLessons = nodeLessons.filter((l) => l.mode === 'memorize');
      const applyLessons = nodeLessons.filter((l) => l.mode === 'apply');

      const allMemorizeDone =
        memorizeLessons.length > 0 && memorizeLessons.every((l) => completedSet.has(l.lesson_id));
      const allApplyDone =
        applyLessons.length === 0
          ? allMemorizeDone
          : applyLessons.every((l) => completedSet.has(l.lesson_id));

      let masteryLevel = existingProgress?.mastery_level ?? 0;
      if (allMemorizeDone && masteryLevel < 1) masteryLevel = 1;
      if (allMemorizeDone && allApplyDone && masteryLevel < 2) masteryLevel = 2;

      const bestAccuracy = Math.max(existingProgress?.best_accuracy ?? 0, scorePct);
      const status = masteryLevel >= 2 ? 'completed' : 'in_progress';

      if (existingProgress) {
        userDb
          .update(userSchema.skillNodeProgress)
          .set({
            status,
            completed_lesson_ids: JSON.stringify(Array.from(completedSet)),
            mastery_level: masteryLevel,
            best_accuracy: bestAccuracy,
            last_practiced_at: nowIso,
            updated_at: nowIso,
          })
          .where(eq(userSchema.skillNodeProgress.node_id, params.nodeId))
          .run();
      } else {
        userDb
          .insert(userSchema.skillNodeProgress)
          .values({
            user_id: userId,
            node_id: params.nodeId,
            status,
            completed_lesson_ids: JSON.stringify(Array.from(completedSet)),
            mastery_level: masteryLevel,
            best_accuracy: bestAccuracy,
            last_practiced_at: nowIso,
            content_version_seen: 1,
            updated_at: nowIso,
          })
          .run();
      }
    }

    const g = snapshot.gamification;
    const isNewDay = g.last_active_local_date !== today;
    const nextStreak = isNewDay ? g.current_streak_days + 1 : Math.max(1, g.current_streak_days);
    const nextLongest = Math.max(g.longest_streak_days, nextStreak);
    const creditBonus = scorePct === 100 ? 5 : 0;

    userDb
      .update(userSchema.gamificationState)
      .set({
        total_xp: g.total_xp + xpEarned,
        req_credits: g.req_credits + creditBonus,
        current_streak_days: nextStreak,
        longest_streak_days: nextLongest,
        last_active_local_date: today,
        recomputed_at: nowIso,
      })
      .where(eq(userSchema.gamificationState.user_id, userId))
      .run();

    userDb
      .insert(userSchema.syncOutbox)
      .values({
        event_id: makeId('evt'),
        event_type: params.isReviewSession ? 'srs_review_batch_completed' : 'lesson_attempt_recorded',
        payload_json: JSON.stringify({
          attempt_id: attemptId,
          lesson_id: params.lessonId,
          node_id: params.nodeId,
          local_calendar_date: today,
          score_pct: scorePct,
          xp_earned: xpEarned,
        }),
        created_at: nowIso,
        attempts: 0,
        last_error: null,
        acked_at: null,
      })
      .run();
  });

  return { xpEarned, scorePct };
}

export function setDailyXpGoal(xpGoal: 15 | 30 | 50): void {
  const { db: userDb } = getUserHandles();
  const snapshot = loadAppSnapshot();
  userDb
    .update(userSchema.userProfile)
    .set({
      daily_xp_goal: xpGoal,
      updated_at: new Date().toISOString(),
    })
    .where(eq(userSchema.userProfile.user_id, snapshot.profile.user_id))
    .run();
}

export function toggleFieldExPause(days = 7): void {
  const { db: userDb } = getUserHandles();
  const snapshot = loadAppSnapshot();
  const userId = snapshot.profile.user_id;
  const now = new Date();
  const isActive = Boolean(snapshot.gamification.field_pause_start_date);

  if (isActive) {
    userDb
      .update(userSchema.gamificationState)
      .set({
        field_pause_start_date: null,
        field_pause_end_date: null,
        recomputed_at: now.toISOString(),
      })
      .where(eq(userSchema.gamificationState.user_id, userId))
      .run();
    return;
  }

  const end = new Date(now.getTime() + days * 86_400_000);
  userDb
    .update(userSchema.gamificationState)
    .set({
      field_pause_start_date: getLocalCalendarDate(now),
      field_pause_end_date: getLocalCalendarDate(end),
      recomputed_at: now.toISOString(),
    })
    .where(eq(userSchema.gamificationState.user_id, userId))
    .run();
}
