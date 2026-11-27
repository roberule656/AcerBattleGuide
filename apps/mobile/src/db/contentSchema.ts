import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Read-only curriculum database (`content.sqlite`) swapped atomically on content pack updates.
export const contentRelease = sqliteTable('content_release', {
  release_id: text('release_id').primaryKey(),
  doctrine_baseline: text('doctrine_baseline').notNull(),
  published_at: text('published_at').notNull(),
  min_app_version: text('min_app_version').notNull(),
  manifest_sha256: text('manifest_sha256').notNull(),
  changelog_md: text('changelog_md').notNull(),
});

export const doctrineReference = sqliteTable('doctrine_reference', {
  ref_id: text('ref_id').primaryKey(),
  publication_code: text('publication_code').notNull(),
  title_i18n: text('title_i18n').notNull(),
  chapter_section: text('chapter_section').notNull(),
  effective_date: text('effective_date').notNull(),
  status: text('status').notNull(),
  classification: text('classification').notNull(),
  public_url: text('public_url'),
});

export const unit = sqliteTable('unit', {
  unit_id: text('unit_id').primaryKey(),
  order_index: integer('order_index').notNull(),
  title_i18n: text('title_i18n').notNull(),
  description_i18n: text('description_i18n').notNull(),
  release_phase: text('release_phase').notNull(),
  bundled_in_binary: integer('bundled_in_binary').notNull(),
  prerequisite_unit_ids: text('prerequisite_unit_ids').notNull(),
  pack_id: text('pack_id').notNull(),
  capstone_node_id: text('capstone_node_id'),
});

export const skillNode = sqliteTable('skill_node', {
  node_id: text('node_id').primaryKey(),
  topic_id: text('topic_id').notNull(),
  unit_id: text('unit_id').notNull(),
  order_index: integer('order_index').notNull(),
  dag_tier: integer('dag_tier').notNull(),
  node_type: text('node_type').notNull(),
  title_i18n: text('title_i18n').notNull(),
  description_i18n: text('description_i18n'),
  prerequisite_node_ids: text('prerequisite_node_ids').notNull(),
  doctrine_ref_ids: text('doctrine_ref_ids').notNull(),
  xp_reward: integer('xp_reward').notNull(),
  max_mastery_level: integer('max_mastery_level').notNull(),
  is_deprecated: integer('is_deprecated').notNull(),
  replacement_node_id: text('replacement_node_id'),
  verification_json: text('verification_json').notNull(),
});

export const lesson = sqliteTable('lesson', {
  lesson_id: text('lesson_id').primaryKey(),
  node_id: text('node_id').notNull(),
  order_index: integer('order_index').notNull(),
  mode: text('mode').notNull(),
  srs_profile: text('srs_profile').notNull(),
  title_i18n: text('title_i18n').notNull(),
  doctrine_card_i18n: text('doctrine_card_i18n'),
  estimated_minutes: integer('estimated_minutes').notNull(),
  min_accuracy_pct: integer('min_accuracy_pct').notNull(),
  exercise_ids: text('exercise_ids').notNull(),
  content_hash: text('content_hash').notNull(),
  verification_json: text('verification_json').notNull(),
});

export const exercise = sqliteTable('exercise', {
  exercise_id: text('exercise_id').primaryKey(),
  content_version: integer('content_version').notNull(),
  change_severity: text('change_severity').notNull(),
  concept_key: text('concept_key').notNull(),
  srs_profile: text('srs_profile').notNull(),
  exercise_type: text('exercise_type').notNull(),
  difficulty: integer('difficulty').notNull(),
  skill_tags: text('skill_tags').notNull(),
  doctrine_ref_ids: text('doctrine_ref_ids').notNull(),
  classification_attestation: text('classification_attestation').notNull(),
  verification_json: text('verification_json').notNull(),
  prompt_i18n: text('prompt_i18n').notNull(),
  payload_json: text('payload_json').notNull(),
  grading_rubric_json: text('grading_rubric_json').notNull(),
  explanation_i18n: text('explanation_i18n').notNull(),
  asset_refs: text('asset_refs').notNull(),
  is_active: integer('is_active').notNull(),
});

export const mapAsset = sqliteTable('map_asset', {
  map_asset_id: text('map_asset_id').primaryKey(),
  pack_id: text('pack_id').notNull(),
  render_mode: text('render_mode').notNull(),
  base_image_path: text('base_image_path').notNull(),
  width_px: integer('width_px').notNull(),
  height_px: integer('height_px').notNull(),
  scale_m_per_px: real('scale_m_per_px').notNull(),
  grid_metadata_json: text('grid_metadata_json').notNull(),
  default_layers_json: text('default_layers_json').notNull(),
  sha256: text('sha256').notNull(),
});
