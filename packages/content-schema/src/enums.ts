import { z } from 'zod';

export const ClassificationAttestationSchema = z.literal('unclassified_public');
export type ClassificationAttestation = z.infer<typeof ClassificationAttestationSchema>;

export const VerificationStatusSchema = z.enum([
  'confirmed',
  'likely',
  'needs_official_confirmation',
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const ChangeSeveritySchema = z.enum(['typo', 'doctrine_update', 'deprecated']);
export type ChangeSeverity = z.infer<typeof ChangeSeveritySchema>;

export const DoctrineRefStatusSchema = z.enum(['active', 'superseded', 'archived']);
export type DoctrineRefStatus = z.infer<typeof DoctrineRefStatusSchema>;

export const ReleasePhaseSchema = z.enum(['phase_1_mvp_v1', 'phase_2_v1_1']);
export type ReleasePhase = z.infer<typeof ReleasePhaseSchema>;

export const NodeTypeSchema = z.enum(['core', 'drill', 'map_exercise', 'boss_check']);
export type NodeType = z.infer<typeof NodeTypeSchema>;

export const LessonModeSchema = z.enum(['memorize', 'apply']);
export type LessonMode = z.infer<typeof LessonModeSchema>;

export const SrsProfileSchema = z.enum([
  'numeric_fact',
  'visual_symbol',
  'procedural_sequence',
  'tactical_scenario',
]);
export type SrsProfile = z.infer<typeof SrsProfileSchema>;

export const MvpExerciseTypeSchema = z.enum([
  'flashcards',
  'mcq',
  'true_false_why',
  'match_pairs',
  'order_sequence',
  'short_scenario_drill',
  'map_identify',
]);
export type MvpExerciseType = z.infer<typeof MvpExerciseTypeSchema>;

export const Phase2ExerciseTypeSchema = z.enum([
  'map_place_symbol',
  'map_trace_draw',
  'map_draw_arc_zone',
]);
export type Phase2ExerciseType = z.infer<typeof Phase2ExerciseTypeSchema>;

export const ExerciseTypeSchema = z.union([MvpExerciseTypeSchema, Phase2ExerciseTypeSchema]);
export type ExerciseType = z.infer<typeof ExerciseTypeSchema>;

export const MasteryTierSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type MasteryTier = z.infer<typeof MasteryTierSchema>;

export const MASTERY_TIER_LABELS: Record<MasteryTier, string> = {
  0: 'Locked / Unstarted',
  1: 'Recall Verified',
  2: 'Field-Ready',
  3: 'Battle-Proven',
};

export const SRS_PROFILE_TARGETS: Record<
  SrsProfile,
  { requestRetention: number; variantRotation: boolean; criticalErrorClampDays?: number }
> = {
  numeric_fact: { requestRetention: 0.9, variantRotation: false },
  visual_symbol: { requestRetention: 0.9, variantRotation: false },
  procedural_sequence: {
    requestRetention: 0.92,
    variantRotation: false,
    criticalErrorClampDays: 2.0,
  },
  tactical_scenario: { requestRetention: 0.85, variantRotation: true },
};
