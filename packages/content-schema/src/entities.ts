import { z } from 'zod';
import {
  ChangeSeveritySchema,
  ClassificationAttestationSchema,
  DoctrineRefStatusSchema,
  LessonModeSchema,
  NodeTypeSchema,
  ReleasePhaseSchema,
  SrsProfileSchema,
  VerificationStatusSchema,
} from './enums';

export const I18nTextSchema = z.object({
  en: z.string().min(1),
  fr: z.string().min(1).optional(),
});
export type I18nText = z.infer<typeof I18nTextSchema>;

export const VerificationMetadataSchema = z.object({
  status: VerificationStatusSchema,
  gate_ids: z.array(z.string().regex(/^V-\d{2}$/)).default([]),
  notes: z.string().optional(),
});
export type VerificationMetadata = z.infer<typeof VerificationMetadataSchema>;

export const NormalizedPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type NormalizedPoint = z.infer<typeof NormalizedPointSchema>;

export const ContentReleaseSchema = z.object({
  release_id: z.string().min(1),
  doctrine_baseline: z.string().min(1),
  published_at: z.string().min(1),
  min_app_version: z.string().min(1),
  changelog_md: z.string().min(1),
  classification_attestation: ClassificationAttestationSchema,
});
export type ContentRelease = z.infer<typeof ContentReleaseSchema>;

export const DoctrineReferenceSchema = z.object({
  ref_id: z.string().min(1),
  publication_code: z.string().min(1),
  title_i18n: I18nTextSchema,
  chapter_section: z.string().min(1),
  effective_date: z.string().min(1),
  status: DoctrineRefStatusSchema,
  classification: ClassificationAttestationSchema,
  public_url: z.string().url().nullable().optional(),
});
export type DoctrineReference = z.infer<typeof DoctrineReferenceSchema>;

export const UnitSchema = z.object({
  unit_id: z.string().min(1),
  order_index: z.number().int().min(1),
  title_i18n: I18nTextSchema,
  description_i18n: I18nTextSchema,
  release_phase: ReleasePhaseSchema,
  bundled_in_binary: z.boolean(),
  prerequisite_unit_ids: z.array(z.string()).default([]),
  pack_id: z.string().min(1),
  capstone_node_id: z.string().min(1).nullable().optional(),
});
export type Unit = z.infer<typeof UnitSchema>;

export const SkillNodeSchema = z.object({
  node_id: z.string().min(1),
  topic_id: z.string().min(1),
  unit_id: z.string().min(1),
  order_index: z.number().int().min(1),
  dag_tier: z.number().int().min(1).max(5),
  node_type: NodeTypeSchema,
  title_i18n: I18nTextSchema,
  description_i18n: I18nTextSchema.optional(),
  prerequisite_node_ids: z.array(z.string()).default([]),
  doctrine_ref_ids: z.array(z.string()).min(1),
  xp_reward: z.number().int().min(10).default(20),
  max_mastery_level: z.number().int().min(1).max(3).default(3),
  is_deprecated: z.boolean().default(false),
  replacement_node_id: z.string().nullable().optional(),
  verification: VerificationMetadataSchema,
});
export type SkillNode = z.infer<typeof SkillNodeSchema>;

export const LessonSchema = z.object({
  lesson_id: z.string().min(1),
  node_id: z.string().min(1),
  order_index: z.number().int().min(1),
  mode: LessonModeSchema,
  srs_profile: SrsProfileSchema,
  title_i18n: I18nTextSchema,
  doctrine_card_i18n: I18nTextSchema.optional(),
  estimated_minutes: z.number().int().min(1).max(10),
  min_accuracy_pct: z.number().int().min(70).max(100).default(85),
  exercise_ids: z.array(z.string()).default([]),
  verification: VerificationMetadataSchema,
});
export type Lesson = z.infer<typeof LessonSchema>;

const ExerciseBaseSchema = z.object({
  exercise_id: z.string().min(1),
  content_version: z.number().int().min(1),
  change_severity: ChangeSeveritySchema,
  concept_key: z.string().min(1),
  srs_profile: SrsProfileSchema,
  difficulty: z.number().int().min(1).max(5),
  skill_tags: z.array(z.string()).min(1),
  doctrine_ref_ids: z.array(z.string()).min(1),
  classification_attestation: ClassificationAttestationSchema,
  verification: VerificationMetadataSchema,
  prompt_i18n: I18nTextSchema,
  explanation_i18n: I18nTextSchema,
  asset_refs: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
});

export const FlashcardImageSchema = z.object({
  asset_id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9_-]+$/, 'asset_id must use lowercase letters, digits, underscores, or hyphens'),
  alt_i18n: I18nTextSchema,
  caption_i18n: I18nTextSchema.optional(),
});
export type FlashcardImage = z.infer<typeof FlashcardImageSchema>;

export const FlashcardsExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('flashcards'),
  payload: z.object({
    cards: z
      .array(
        z.object({
          card_id: z.string().min(1),
          front_i18n: I18nTextSchema,
          back_i18n: I18nTextSchema,
          cue_i18n: I18nTextSchema.optional(),
          front_image: FlashcardImageSchema.optional(),
          back_image: FlashcardImageSchema.optional(),
        }),
      )
      .min(1),
  }),
  grading_rubric: z.object({
    min_self_verified_ratio: z.number().min(0.5).max(1).default(1),
  }),
});

export const McqExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('mcq'),
  payload: z.object({
    options: z
      .array(
        z.object({
          id: z.string().min(1),
          label_i18n: I18nTextSchema,
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    correct_option_id: z.string().min(1),
    is_safety_critical: z.boolean().default(false),
  }),
});

export const TrueFalseWhyExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('true_false_why'),
  payload: z.object({
    statement_i18n: I18nTextSchema,
    rationale_options: z
      .array(
        z.object({
          id: z.string().min(1),
          label_i18n: I18nTextSchema,
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    correct_verdict: z.boolean(),
    correct_rationale_id: z.string().min(1),
    is_safety_critical: z.boolean().default(false),
  }),
});

export const MatchPairsExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('match_pairs'),
  payload: z.object({
    pairs: z
      .array(
        z.object({
          pair_id: z.string().min(1),
          left_i18n: I18nTextSchema,
          right_i18n: I18nTextSchema,
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    require_exact_all: z.boolean().default(true),
  }),
});

export const OrderSequenceExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('order_sequence'),
  payload: z.object({
    items: z
      .array(
        z.object({
          id: z.string().min(1),
          label_i18n: I18nTextSchema,
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    correct_order: z.array(z.string().min(1)).min(2),
    critical_step_ids: z.array(z.string()).default([]),
  }),
});

export const ShortScenarioDrillExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('short_scenario_drill'),
  payload: z.object({
    vignette_i18n: I18nTextSchema,
    time_limit_sec: z.number().int().min(15).max(120).default(45),
    options: z
      .array(
        z.object({
          id: z.string().min(1),
          label_i18n: I18nTextSchema,
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    correct_option_id: z.string().min(1),
    is_safety_critical: z.boolean().default(false),
  }),
});

export const MapIdentifyExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('map_identify'),
  payload: z.object({
    map_asset_id: z.string().min(1),
    mission_directive_i18n: I18nTextSchema,
    candidate_regions: z
      .array(
        z.object({
          region_id: z.string().min(1),
          label_i18n: I18nTextSchema,
          center: NormalizedPointSchema,
          radius: z.number().min(0.02).max(0.4),
        }),
      )
      .min(2),
  }),
  grading_rubric: z.object({
    valid_region_ids: z.array(z.string().min(1)).min(1),
    model_callout_i18n: I18nTextSchema,
  }),
});

// Phase 2 map primitives (Workstream D / Workstream E) — backward-compatible with full Skia
// gesture editors and scaffolded mobile stub renderers.
export const MapColourCodeSchema = z.enum(['blue', 'red', 'green', 'yellow', 'black']);
export type MapColourCode = z.infer<typeof MapColourCodeSchema>;

export const MapPlaceSymbolExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('map_place_symbol'),
  payload: z.object({
    map_asset_id: z.string().min(1),
    mission_directive_i18n: I18nTextSchema.optional(),
    symbol_id: z.string().min(1),
    symbol_label_i18n: I18nTextSchema.optional(),
    colour_code: MapColourCodeSchema.default('black'),
    requires_orientation_deg: z.boolean().default(false),
    candidate_anchors: z
      .array(
        z.object({
          anchor_id: z.string().min(1),
          label_i18n: I18nTextSchema,
          center: NormalizedPointSchema,
        }),
      )
      .optional(),
  }),
  grading_rubric: z.object({
    target_center: NormalizedPointSchema,
    tolerance_radius: z.number().min(0.02).max(0.5),
    target_orientation_deg: z.number().min(0).max(360).optional(),
    orientation_tolerance_deg: z.number().min(5).max(180).optional(),
    valid_anchor_ids: z.array(z.string().min(1)).optional(),
    model_callout_i18n: I18nTextSchema.optional(),
  }),
});

export const MapTraceDrawExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('map_trace_draw'),
  payload: z.object({
    map_asset_id: z.string().min(1),
    mission_directive_i18n: I18nTextSchema.optional(),
    line_type: z.string().min(1),
    line_label_i18n: I18nTextSchema.optional(),
    colour_code: MapColourCodeSchema.default('black'),
    line_style: z.enum(['solid', 'dashed']).default('solid'),
    label_tag: z.string().min(1).optional(),
    candidate_traces: z
      .array(
        z.object({
          trace_id: z.string().min(1),
          label_i18n: I18nTextSchema,
          waypoints: z.array(NormalizedPointSchema).min(2),
        }),
      )
      .optional(),
  }),
  grading_rubric: z.object({
    corridor_waypoints: z.array(NormalizedPointSchema).min(2),
    buffer_radius: z.number().min(0.01).max(0.3),
    require_direction_order: z.boolean().default(false),
    valid_trace_ids: z.array(z.string().min(1)).optional(),
    model_callout_i18n: I18nTextSchema.optional(),
  }),
});

export const MapDrawArcZoneExerciseSchema = ExerciseBaseSchema.extend({
  exercise_type: z.literal('map_draw_arc_zone'),
  payload: z.object({
    map_asset_id: z.string().min(1),
    mission_directive_i18n: I18nTextSchema.optional(),
    zone_kind: z.enum([
      'killing_zone',
      'fire_arc',
      'vital_ground',
      'key_terrain',
      'range_fan',
      'enfilade_fixed_line',
    ]),
    zone_label_i18n: I18nTextSchema.optional(),
    colour_code: MapColourCodeSchema.default('black'),
    origin: NormalizedPointSchema.optional(),
    left_arc_deg: z.number().min(0).max(360).optional(),
    right_arc_deg: z.number().min(0).max(360).optional(),
    range_m: z.number().positive().optional(),
    dead_ground_polygons: z.array(z.array(NormalizedPointSchema).min(3)).default([]),
    candidate_zones: z
      .array(
        z.object({
          zone_id: z.string().min(1),
          label_i18n: I18nTextSchema,
          polygon: z.array(NormalizedPointSchema).min(3),
          origin: NormalizedPointSchema.optional(),
        }),
      )
      .optional(),
  }),
  grading_rubric: z.object({
    target_polygon: z.array(NormalizedPointSchema).min(3),
    min_iou: z.number().min(0.3).max(1).default(0.6),
    target_origin: NormalizedPointSchema.optional(),
    target_bearing_deg: z.number().min(0).max(360).optional(),
    bearing_tolerance_deg: z.number().min(1).max(90).optional(),
    valid_zone_ids: z.array(z.string().min(1)).optional(),
    model_callout_i18n: I18nTextSchema.optional(),
  }),
});

export const ExerciseSchema = z.discriminatedUnion('exercise_type', [
  FlashcardsExerciseSchema,
  McqExerciseSchema,
  TrueFalseWhyExerciseSchema,
  MatchPairsExerciseSchema,
  OrderSequenceExerciseSchema,
  ShortScenarioDrillExerciseSchema,
  MapIdentifyExerciseSchema,
  MapPlaceSymbolExerciseSchema,
  MapTraceDrawExerciseSchema,
  MapDrawArcZoneExerciseSchema,
]);
export type Exercise = z.infer<typeof ExerciseSchema>;

export const MapAssetSchema = z.object({
  map_asset_id: z.string().min(1),
  pack_id: z.string().min(1),
  render_mode: z.enum(['static_annotated', 'interactive_vector']),
  base_image_path: z.string().min(1),
  width_px: z.number().int().positive(),
  height_px: z.number().int().positive(),
  scale_m_per_px: z.number().positive(),
  synthetic_terrain_attestation: z.literal(true),
  grid_metadata: z.object({
    scale_label: z.string().min(1),
    north_deg: z.number().default(0),
    simulated_grid_prefix: z.string().min(1),
    source_attribution: z.string().min(1).optional(),
    attribution_notice: z.string().min(1).optional(),
  }),
  default_layers: z.object({
    contours: z.boolean().default(true),
    grid: z.boolean().default(true),
    features: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          kind: z.enum([
            'ridge',
            'woodline',
            'road',
            'water',
            'objective',
            'crossing',
            'defile',
          ]),
          center: NormalizedPointSchema,
        }),
      )
      .default([]),
  }),
});
export type MapAsset = z.infer<typeof MapAssetSchema>;

export const ContentBundleSchema = z.object({
  release: ContentReleaseSchema,
  doctrine_references: z.array(DoctrineReferenceSchema),
  units: z.array(UnitSchema),
  skill_nodes: z.array(SkillNodeSchema),
  lessons: z.array(LessonSchema),
  exercises: z.array(ExerciseSchema),
  map_assets: z.array(MapAssetSchema),
});
export type ContentBundle = z.infer<typeof ContentBundleSchema>;

export const PackManifestSchema = z.object({
  release_id: z.string().min(1),
  doctrine_baseline: z.string().min(1),
  published_at: z.string().min(1),
  min_app_version: z.string().min(1),
  sqlite_filename: z.string().min(1),
  sqlite_sha256: z.string().length(64),
  sqlite_size_bytes: z.number().int().nonnegative(),
  seed_json_sha256: z.string().length(64),
  signature_status: z.enum(['signed_ed25519', 'unsigned_dev_build']),
  signature_base64: z.string().nullable(),
  counts: z.object({
    doctrine_references: z.number().int(),
    units: z.number().int(),
    skill_nodes: z.number().int(),
    lessons: z.number().int(),
    exercises: z.number().int(),
    map_assets: z.number().int(),
    flagged_verification_items: z.number().int(),
  }),
});
export type PackManifest = z.infer<typeof PackManifestSchema>;
