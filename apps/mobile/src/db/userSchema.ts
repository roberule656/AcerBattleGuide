import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Read/write learner database (`user.sqlite`), durable across app & content pack swaps.
// Strictly pseudonymous guest-first profile: zero DWAN, Service Number, unit, or GPS fields.
export const userProfile = sqliteTable('user_profile', {
  user_id: text('user_id').primaryKey(),
  auth_provider: text('auth_provider').notNull(),
  display_name: text('display_name').notNull(),
  preferred_language: text('preferred_language').notNull(),
  daily_xp_goal: integer('daily_xp_goal').notNull(),
  timezone: text('timezone').notNull(),
  active_content_release_id: text('active_content_release_id').notNull(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const lessonAttempt = sqliteTable('lesson_attempt', {
  attempt_id: text('attempt_id').primaryKey(),
  user_id: text('user_id').notNull(),
  lesson_id: text('lesson_id').notNull(),
  node_id: text('node_id').notNull(),
  content_release_id: text('content_release_id').notNull(),
  started_at: text('started_at').notNull(),
  completed_at: text('completed_at').notNull(),
  local_calendar_date: text('local_calendar_date').notNull(),
  score_pct: real('score_pct').notNull(),
  xp_earned: integer('xp_earned').notNull(),
  duration_sec: integer('duration_sec').notNull(),
  offline_recorded: integer('offline_recorded').notNull(),
  exercise_results_json: text('exercise_results_json').notNull(),
});

export const skillNodeProgress = sqliteTable(
  'skill_node_progress',
  {
    user_id: text('user_id').notNull(),
    node_id: text('node_id').notNull(),
    status: text('status').notNull(),
    completed_lesson_ids: text('completed_lesson_ids').notNull(),
    mastery_level: integer('mastery_level').notNull(),
    best_accuracy: real('best_accuracy').notNull(),
    last_practiced_at: text('last_practiced_at'),
    content_version_seen: integer('content_version_seen').notNull(),
    updated_at: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.user_id, table.node_id] })],
);

export const gamificationState = sqliteTable('gamification_state', {
  user_id: text('user_id').primaryKey(),
  total_xp: integer('total_xp').notNull(),
  req_credits: integer('req_credits').notNull(),
  current_streak_days: integer('current_streak_days').notNull(),
  longest_streak_days: integer('longest_streak_days').notNull(),
  last_active_local_date: text('last_active_local_date'),
  streak_freezes_available: integer('streak_freezes_available').notNull(),
  field_pause_start_date: text('field_pause_start_date'),
  field_pause_end_date: text('field_pause_end_date'),
  recomputed_at: text('recomputed_at').notNull(),
});

export const achievementUnlock = sqliteTable(
  'achievement_unlock',
  {
    user_id: text('user_id').notNull(),
    achievement_id: text('achievement_id').notNull(),
    unlock_id: text('unlock_id').notNull(),
    unlocked_at: text('unlocked_at').notNull(),
    source_attempt_id: text('source_attempt_id'),
  },
  (table) => [primaryKey({ columns: [table.user_id, table.achievement_id] })],
);

export const downloadedPack = sqliteTable('downloaded_pack', {
  pack_id: text('pack_id').primaryKey(),
  release_id: text('release_id').notNull(),
  size_bytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  downloaded_at: text('downloaded_at').notNull(),
  pinned_for_offline: integer('pinned_for_offline').notNull(),
});

export const syncOutbox = sqliteTable('sync_outbox', {
  event_id: text('event_id').primaryKey(),
  event_type: text('event_type').notNull(),
  payload_json: text('payload_json').notNull(),
  created_at: text('created_at').notNull(),
  attempts: integer('attempts').notNull(),
  last_error: text('last_error'),
  acked_at: text('acked_at'),
});

export const srsCardState = sqliteTable(
  'srs_card_state',
  {
    user_id: text('user_id').notNull(),
    concept_key: text('concept_key').notNull(),
    srs_profile: text('srs_profile').notNull(),
    stability: real('stability').notNull(),
    difficulty: real('difficulty').notNull(),
    elapsed_days: real('elapsed_days').notNull(),
    scheduled_days: real('scheduled_days').notNull(),
    reps: integer('reps').notNull(),
    lapses: integer('lapses').notNull(),
    state: text('state').notNull(),
    due_at: text('due_at').notNull(),
    last_review_at: text('last_review_at'),
    last_rating: integer('last_rating'),
    content_version_reviewed: integer('content_version_reviewed').notNull(),
    doctrine_stale: integer('doctrine_stale').notNull(),
  },
  (table) => [primaryKey({ columns: [table.user_id, table.concept_key] })],
);

export const srsReviewLog = sqliteTable('srs_review_log', {
  review_id: text('review_id').primaryKey(),
  user_id: text('user_id').notNull(),
  concept_key: text('concept_key').notNull(),
  exercise_id: text('exercise_id').notNull(),
  content_version: integer('content_version').notNull(),
  rating: integer('rating').notNull(),
  reviewed_at: text('reviewed_at').notNull(),
  duration_ms: integer('duration_ms').notNull(),
  scheduled_days_before: real('scheduled_days_before').notNull(),
  scheduled_days_after: real('scheduled_days_after').notNull(),
});
