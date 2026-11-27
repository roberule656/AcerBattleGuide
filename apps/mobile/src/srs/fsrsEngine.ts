import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from 'ts-fsrs';
import { SRS_PROFILE_TARGETS, type SrsProfile } from '@acer/content-schema';

export type DecayUiBand = 'fresh' | 'fading' | 'cracked_rusty' | 'critical_drift';

export interface StoredSrsCard {
  concept_key: string;
  srs_profile: SrsProfile;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: 'new' | 'learning' | 'review' | 'relearning';
  due_at: string;
  last_review_at: string | null;
  last_rating: number | null;
  content_version_reviewed: number;
  doctrine_stale: boolean;
}

export interface ReviewOutcomeInput {
  correct: boolean;
  usedHint?: boolean;
  criticalSequenceError?: boolean;
  latencyMs: number;
  timedBenchmarkMs?: number;
  untimedMedianMs?: number;
  explicitRating?: 1 | 2 | 3 | 4;
}

const STATE_TO_STRING: Record<State, StoredSrsCard['state']> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
};

const STRING_TO_STATE: Record<StoredSrsCard['state'], State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

function getScheduler(profile: SrsProfile) {
  const { requestRetention } = SRS_PROFILE_TARGETS[profile];
  return fsrs(
    generatorParameters({
      request_retention: requestRetention,
      enable_fuzz: false,
      enable_short_term: true,
    }),
  );
}

export function deriveAutoRating(input: ReviewOutcomeInput): Grade {
  if (input.explicitRating) {
    return input.explicitRating as Grade;
  }
  if (!input.correct || input.criticalSequenceError) {
    return Rating.Again;
  }
  const timedSlip =
    input.timedBenchmarkMs !== undefined && input.latencyMs > input.timedBenchmarkMs * 1.75;
  const untimedSlip =
    input.untimedMedianMs !== undefined && input.latencyMs > input.untimedMedianMs * 2.5;
  if (input.usedHint || timedSlip || untimedSlip) {
    return Rating.Hard;
  }
  return Rating.Good;
}

export function createInitialSrsCard(
  conceptKey: string,
  profile: SrsProfile,
  contentVersion: number,
  now: Date = new Date(),
): StoredSrsCard {
  const card = createEmptyCard(now);
  return {
    concept_key: conceptKey,
    srs_profile: profile,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_TO_STRING[card.state],
    due_at: card.due.toISOString(),
    last_review_at: null,
    last_rating: null,
    content_version_reviewed: contentVersion,
    doctrine_stale: false,
  };
}

function toFsrsCard(stored: StoredSrsCard): Card {
  return {
    due: new Date(stored.due_at),
    stability: stored.stability,
    difficulty: stored.difficulty,
    elapsed_days: stored.elapsed_days,
    scheduled_days: stored.scheduled_days,
    learning_steps: 0,
    reps: stored.reps,
    lapses: stored.lapses,
    state: STRING_TO_STATE[stored.state],
    last_review: stored.last_review_at ? new Date(stored.last_review_at) : undefined,
  };
}

export function scheduleNextReview(
  existing: StoredSrsCard | null,
  conceptKey: string,
  profile: SrsProfile,
  contentVersion: number,
  outcome: ReviewOutcomeInput,
  now: Date = new Date(),
): { nextCard: StoredSrsCard; rating: Grade; scheduledDaysBefore: number } {
  const baseCard = existing ?? createInitialSrsCard(conceptKey, profile, contentVersion, now);
  const scheduler = getScheduler(profile);
  const rating = deriveAutoRating(outcome);
  const record = scheduler.next(toFsrsCard(baseCard), now, rating);
  const next = record.card;

  let stability = next.stability;
  let scheduledDays = next.scheduled_days;
  let dueDate = next.due;

  const clampDays = SRS_PROFILE_TARGETS[profile].criticalErrorClampDays;
  if (outcome.criticalSequenceError && clampDays !== undefined && stability > clampDays) {
    stability = clampDays;
    scheduledDays = Math.min(scheduledDays, clampDays);
    dueDate = new Date(now.getTime() + Math.max(scheduledDays, 1) * 86_400_000);
  }

  return {
    rating,
    scheduledDaysBefore: baseCard.scheduled_days,
    nextCard: {
      concept_key: conceptKey,
      srs_profile: profile,
      stability,
      difficulty: next.difficulty,
      elapsed_days: next.elapsed_days,
      scheduled_days: scheduledDays,
      reps: next.reps,
      lapses: next.lapses,
      state: STATE_TO_STRING[next.state],
      due_at: dueDate.toISOString(),
      last_review_at: now.toISOString(),
      last_rating: rating,
      content_version_reviewed: contentVersion,
      doctrine_stale: false,
    },
  };
}

export function computeRetrievability(
  stabilityDays: number,
  elapsedDays: number,
  pausedDays = 0,
): number {
  const effectiveElapsed = Math.max(0, elapsedDays - Math.max(0, pausedDays));
  if (stabilityDays <= 0) return 0;
  return 1 / (1 + effectiveElapsed / (9 * stabilityDays));
}

export function classifyDecayBand(retrievability: number, profile: SrsProfile): DecayUiBand {
  const target = SRS_PROFILE_TARGETS[profile].requestRetention;
  if (retrievability >= target) return 'fresh';
  if (retrievability >= 0.8) return 'fading';
  if (retrievability >= 0.65) return 'cracked_rusty';
  return 'critical_drift';
}
