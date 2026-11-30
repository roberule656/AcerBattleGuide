import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Exercise } from '@acer/content-schema';
import { resolveFlashcardAsset } from '../assets/flashcardAssets';
import type { ExerciseAttemptRecord } from '../db/database';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES } from '../theme/tokens';

export function LessonPlayerScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'LessonPlayer'>>();
  const snapshot = useAppStore((s) => s.snapshot);
  const themeMode = useAppStore((s) => s.themeMode);
  const completeSession = useAppStore((s) => s.completeSession);
  const palette = THEME_PALETTES[themeMode];
  const insets = useSafeAreaInsets();

  const [startedAtIso] = useState(() => new Date().toISOString());
  const [itemStartedAt, setItemStartedAt] = useState(() => Date.now());
  const [showDoctrineCard, setShowDoctrineCard] = useState(route.params.mode === 'lesson');
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<ExerciseAttemptRecord[]>([]);
  const resultsRef = useRef<ExerciseAttemptRecord[]>([]);
  const [submittedFeedback, setSubmittedFeedback] = useState<{
    correct: boolean;
    criticalSequenceError?: boolean;
  } | null>(null);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [sessionSaveError, setSessionSaveError] = useState<string | null>(null);
  const [sessionSummary, setSessionSummary] = useState<{
    xpEarned: number;
    scorePct: number;
  } | null>(null);

  // Per-exercise local interaction states
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [selectedVerdict, setSelectedVerdict] = useState<boolean | null>(null);
  const [selectedRationaleId, setSelectedRationaleId] = useState<string | null>(null);
  const [selectedLeftPairId, setSelectedLeftPairId] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [orderedStepIds, setOrderedStepIds] = useState<string[]>([]);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);

  const lesson = useMemo(() => {
    if (!snapshot || route.params.mode !== 'lesson') return null;
    const targetId = route.params.lessonId;
    return snapshot.lessons.find((l) => l.lesson_id === targetId) ?? null;
  }, [snapshot, route.params]);

  const exercises: Exercise[] = useMemo(() => {
    if (!snapshot) return [];
    const ids =
      route.params.mode === 'lesson'
        ? lesson?.exercise_ids ?? []
        : route.params.exerciseIds;
    return ids
      .map((id) => snapshot.exercises[id])
      .filter((e): e is Exercise => Boolean(e));
  }, [snapshot, route.params, lesson]);

  const currentExercise = exercises[index];

  const resetExerciseInput = () => {
    setCardIndex(0);
    setCardFlipped(false);
    setSelectedOptionId(null);
    setSelectedVerdict(null);
    setSelectedRationaleId(null);
    setSelectedLeftPairId(null);
    setMatchedPairs({});
    setOrderedStepIds([]);
    setSelectedRegionId(null);
    setSubmittedFeedback(null);
    setSessionSaveError(null);
    setItemStartedAt(Date.now());
  };

  const navigateBackToPath = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('MainTabs');
  };

  const footerSafeAreaStyle =
    Platform.OS === 'web'
      ? ({ paddingBottom: 'max(20px, calc(16px + env(safe-area-inset-bottom, 0px)))' } as any)
      : { paddingBottom: Math.max(16, insets.bottom + 8) };

  if (!snapshot) return null;

  if (sessionSummary) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
        <View style={styles.summaryWrap}>
          <Text style={[styles.eyebrow, { color: palette.primary }]}>
            SAVED ON DEVICE · USER.SQLITE
          </Text>
          <Text style={[styles.summaryTitle, { color: palette.textPrimary }]}>
            Rep Complete
          </Text>
          <Text style={[styles.summaryStat, { color: palette.textPrimary }]}>
            Accuracy: {sessionSummary.scorePct}% · +{sessionSummary.xpEarned} XP
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            FSRS-5 intervals updated locally and queued in sync_outbox (zero network required).
          </Text>
          <Pressable
            accessibilityRole="button"
            style={[styles.primaryButton, { backgroundColor: palette.primary }]}
            onPress={navigateBackToPath}
          >
            <Text selectable={false} style={[styles.primaryButtonText, { color: palette.primaryText }]}>
              Back to Path
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (showDoctrineCard && lesson?.doctrine_card_i18n) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" onPress={navigateBackToPath}>
            <Text selectable={false} style={[styles.closeLink, { color: palette.textSecondary }]}>
              Close
            </Text>
          </Pressable>
          <Text style={[styles.progressLabel, { color: palette.textPrimary }]}>Doctrine Card</Text>
          <View style={{ width: 42 }} />
        </View>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.bodyWrap}>
          <Text style={[styles.eyebrow, { color: palette.primary }]}>
            {lesson.mode.toUpperCase()} · {lesson.srs_profile}
          </Text>
          <Text style={[styles.exercisePrompt, { color: palette.textPrimary }]}>
            {lesson.title_i18n.en}
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
              {lesson.doctrine_card_i18n.en}
            </Text>
          </View>
          {lesson.verification.gate_ids.length > 0 ? (
            <Text style={[styles.flagNotice, { color: palette.warning }]}>
              Verification Gate(s): {lesson.verification.gate_ids.join(', ')} —{' '}
              {lesson.verification.notes ?? 'Pending SME review before v1.0 launch.'}
            </Text>
          ) : null}
        </ScrollView>
        <View
          style={[
            styles.footer,
            footerSafeAreaStyle,
            { borderColor: palette.border, backgroundColor: palette.background },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            style={[styles.primaryButton, { backgroundColor: palette.primary }]}
            onPress={() => {
              setShowDoctrineCard(false);
              setItemStartedAt(Date.now());
            }}
          >
            <Text selectable={false} style={[styles.primaryButtonText, { color: palette.primaryText }]}>
              Begin Recall ({exercises.length} items)
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!currentExercise) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
        <View style={styles.summaryWrap}>
          <Text style={[styles.summaryTitle, { color: palette.textPrimary }]}>
            No exercises authored for this stub yet
          </Text>
          <Pressable
            accessibilityRole="button"
            style={[styles.primaryButton, { backgroundColor: palette.primary }]}
            onPress={navigateBackToPath}
          >
            <Text selectable={false} style={[styles.primaryButtonText, { color: palette.primaryText }]}>
              Go Back
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const evaluateCurrentExercise = (): { correct: boolean; criticalSequenceError?: boolean } => {
    switch (currentExercise.exercise_type) {
      case 'flashcards':
        return { correct: true };
      case 'mcq':
      case 'short_scenario_drill':
        return {
          correct: selectedOptionId === currentExercise.grading_rubric.correct_option_id,
        };
      case 'true_false_why':
        return {
          correct:
            selectedVerdict === currentExercise.grading_rubric.correct_verdict &&
            selectedRationaleId === currentExercise.grading_rubric.correct_rationale_id,
        };
      case 'match_pairs': {
        const allCorrect = currentExercise.payload.pairs.every(
          (p) => matchedPairs[p.pair_id] === p.pair_id,
        );
        return { correct: allCorrect };
      }
      case 'order_sequence': {
        const expected = currentExercise.grading_rubric.correct_order;
        const exact =
          orderedStepIds.length === expected.length &&
          expected.every((stepId, idx) => orderedStepIds[idx] === stepId);
        const criticalBroken =
          !exact &&
          currentExercise.grading_rubric.critical_step_ids.some((critId) => {
            const expectedIdx = expected.indexOf(critId);
            return orderedStepIds[expectedIdx] !== critId;
          });
        return { correct: exact, criticalSequenceError: criticalBroken };
      }
      case 'map_identify':
        return {
          correct:
            selectedRegionId !== null &&
            currentExercise.grading_rubric.valid_region_ids.includes(selectedRegionId),
        };
      case 'map_place_symbol': {
        if (selectedRegionId === null) return { correct: false };
        if (currentExercise.grading_rubric.valid_anchor_ids) {
          return {
            correct: currentExercise.grading_rubric.valid_anchor_ids.includes(selectedRegionId),
          };
        }
        const anchor = (currentExercise.payload.candidate_anchors ?? []).find(
          (a) => a.anchor_id === selectedRegionId,
        );
        if (!anchor) return { correct: false };
        const dx = anchor.center.x - currentExercise.grading_rubric.target_center.x;
        const dy = anchor.center.y - currentExercise.grading_rubric.target_center.y;
        return {
          correct: Math.hypot(dx, dy) <= currentExercise.grading_rubric.tolerance_radius,
        };
      }
      case 'map_trace_draw': {
        if (selectedRegionId === null) return { correct: false };
        if (currentExercise.grading_rubric.valid_trace_ids) {
          return {
            correct: currentExercise.grading_rubric.valid_trace_ids.includes(selectedRegionId),
          };
        }
        const trace = (currentExercise.payload.candidate_traces ?? []).find(
          (t) => t.trace_id === selectedRegionId,
        );
        if (!trace) return { correct: false };
        const target = currentExercise.grading_rubric.corridor_waypoints;
        if (target.length === 0) return { correct: false };
        const avgDist =
          trace.waypoints.reduce((acc, pt, idx) => {
            const ref = target[Math.min(idx, target.length - 1)] ?? target[0];
            if (!ref) return acc;
            return acc + Math.hypot(pt.x - ref.x, pt.y - ref.y);
          }, 0) / trace.waypoints.length;
        return { correct: avgDist <= currentExercise.grading_rubric.buffer_radius };
      }
      case 'map_draw_arc_zone': {
        if (selectedRegionId === null) return { correct: false };
        if (currentExercise.grading_rubric.valid_zone_ids) {
          return {
            correct: currentExercise.grading_rubric.valid_zone_ids.includes(selectedRegionId),
          };
        }
        return { correct: false };
      }
      default:
        return { correct: false };
    }
  };

  const canCheck = (): boolean => {
    switch (currentExercise.exercise_type) {
      case 'flashcards':
        return cardIndex >= currentExercise.payload.cards.length - 1 && cardFlipped;
      case 'mcq':
      case 'short_scenario_drill':
        return selectedOptionId !== null;
      case 'true_false_why':
        return selectedVerdict !== null && selectedRationaleId !== null;
      case 'match_pairs':
        return Object.keys(matchedPairs).length === currentExercise.payload.pairs.length;
      case 'order_sequence':
        return orderedStepIds.length === currentExercise.payload.items.length;
      case 'map_identify':
      case 'map_place_symbol':
      case 'map_trace_draw':
      case 'map_draw_arc_zone':
        return selectedRegionId !== null;
      default:
        return false;
    }
  };

  const handleCheck = () => {
    if (submittedFeedback) return;
    const verdict = evaluateCurrentExercise();
    setSubmittedFeedback(verdict);
    setSessionSaveError(null);
    const latencyMs = Math.max(250, Date.now() - itemStartedAt);
    const entry: ExerciseAttemptRecord = {
      exercise_id: currentExercise.exercise_id,
      concept_key: currentExercise.concept_key,
      srs_profile: currentExercise.srs_profile,
      content_version: currentExercise.content_version,
      correct: verdict.correct,
      criticalSequenceError: verdict.criticalSequenceError,
      latencyMs,
    };
    const nextResults = [...resultsRef.current, entry];
    resultsRef.current = nextResults;
    setResults(nextResults);
  };

  const handleContinue = async () => {
    if (index + 1 < exercises.length) {
      setIndex(index + 1);
      resetExerciseInput();
      return;
    }

    if (isSavingSession) return;
    setIsSavingSession(true);
    setSessionSaveError(null);
    try {
      const attemptResults = resultsRef.current.length > 0 ? resultsRef.current : results;
      const summary = await completeSession({
        lessonId: route.params.mode === 'lesson' ? route.params.lessonId : 'review_batch',
        nodeId: route.params.mode === 'lesson' ? route.params.nodeId : 'review_batch',
        startedAtIso,
        results: attemptResults,
        isReviewSession: route.params.mode === 'review',
      });
      setSessionSummary(summary);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Failed to complete lesson session:', err);
      setSessionSaveError(`Could not save session locally: ${message}`);
    } finally {
      setIsSavingSession(false);
    }
  };

  const refLabels = currentExercise.doctrine_ref_ids
    .map((id) => snapshot.doctrineReferences[id]?.publication_code ?? id)
    .join(', ');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={navigateBackToPath}>
          <Text selectable={false} style={[styles.closeLink, { color: palette.textSecondary }]}>
            Exit
          </Text>
        </Pressable>
        <Text style={[styles.progressLabel, { color: palette.textPrimary }]}>
          Item {index + 1} / {exercises.length} · {currentExercise.exercise_type}
        </Text>
        <Text style={[styles.shieldLabel, { color: palette.primary }]}>No Hearts</Text>
      </View>

      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.bodyWrap}>
        <Text style={[styles.exercisePrompt, { color: palette.textPrimary }]}>
          {currentExercise.prompt_i18n.en}
        </Text>

        {currentExercise.exercise_type === 'flashcards' ? (
          <View style={styles.sectionGap}>
            {(() => {
              const card = currentExercise.payload.cards[cardIndex];
              if (!card) return null;
              const activeImage = cardFlipped ? card.back_image : card.front_image;
              const activeImageSource = activeImage
                ? resolveFlashcardAsset(activeImage.asset_id)
                : null;
              return (
                <>
                  <Pressable
                    style={[
                      styles.flashcard,
                      { backgroundColor: palette.surface, borderColor: palette.primary },
                    ]}
                    onPress={() => setCardFlipped((prev) => !prev)}
                  >
                    <Text style={[styles.eyebrow, { color: palette.primary }]}>
                      CARD {cardIndex + 1} OF {currentExercise.payload.cards.length} ·{' '}
                      {cardFlipped ? 'ANSWER' : 'TAP TO FLIP'}
                    </Text>
                    {activeImage && activeImageSource ? (
                      <View
                        style={[
                          styles.flashcardImageWrap,
                          { borderColor: palette.border },
                        ]}
                      >
                        <Image
                          source={activeImageSource}
                          style={styles.flashcardImage}
                          resizeMode="contain"
                          accessible
                          accessibilityLabel={activeImage.alt_i18n.en}
                        />
                        {activeImage.caption_i18n ? (
                          <Text style={styles.flashcardImageCaption}>
                            {activeImage.caption_i18n.en}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    <Text style={[styles.flashcardText, { color: palette.textPrimary }]}>
                      {cardFlipped ? card.back_i18n.en : card.front_i18n.en}
                    </Text>
                    {cardFlipped && card.cue_i18n ? (
                      <Text style={[styles.meta, { color: palette.textSecondary }]}>
                        Ref: {card.cue_i18n.en}
                      </Text>
                    ) : null}
                  </Pressable>
                  <View style={styles.rowButtons}>
                    <Pressable
                      disabled={cardIndex === 0}
                      style={[styles.smallBtn, { borderColor: palette.border }]}
                      onPress={() => {
                        setCardIndex((i) => Math.max(0, i - 1));
                        setCardFlipped(false);
                      }}
                    >
                      <Text style={{ color: palette.textPrimary }}>Prev Card</Text>
                    </Pressable>
                    <Pressable
                      disabled={cardIndex >= currentExercise.payload.cards.length - 1}
                      style={[styles.smallBtn, { borderColor: palette.border }]}
                      onPress={() => {
                        setCardIndex((i) =>
                          Math.min(currentExercise.payload.cards.length - 1, i + 1),
                        );
                        setCardFlipped(false);
                      }}
                    >
                      <Text style={{ color: palette.textPrimary }}>Next Card</Text>
                    </Pressable>
                  </View>
                </>
              );
            })()}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'mcq' ||
        currentExercise.exercise_type === 'short_scenario_drill' ? (
          <View style={styles.sectionGap}>
            {currentExercise.exercise_type === 'short_scenario_drill' ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.eyebrow, { color: palette.primary }]}>
                  SCENARIO VIGNETTE · PAR {currentExercise.payload.time_limit_sec}s
                </Text>
                <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                  {currentExercise.payload.vignette_i18n.en}
                </Text>
              </View>
            ) : null}

            {currentExercise.payload.options.map((opt) => {
              const selected = selectedOptionId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  disabled={Boolean(submittedFeedback)}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: selected ? palette.primary : palette.surface,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}
                  onPress={() => setSelectedOptionId(opt.id)}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      { color: selected ? palette.primaryText : palette.textPrimary },
                    ]}
                  >
                    {opt.label_i18n.en}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'true_false_why' ? (
          <View style={styles.sectionGap}>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                "{currentExercise.payload.statement_i18n.en}"
              </Text>
            </View>
            <View style={styles.rowButtons}>
              {[true, false].map((val) => {
                const active = selectedVerdict === val;
                return (
                  <Pressable
                    key={String(val)}
                    disabled={Boolean(submittedFeedback)}
                    style={[
                      styles.choiceButton,
                      {
                        flex: 1,
                        backgroundColor: active ? palette.primary : palette.surface,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedVerdict(val)}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        {
                          textAlign: 'center',
                          color: active ? palette.primaryText : palette.textPrimary,
                        },
                      ]}
                    >
                      {val ? 'TRUE' : 'FALSE'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.eyebrow, { color: palette.textSecondary }]}>
              SELECT DOCTRINAL RATIONALE
            </Text>
            {currentExercise.payload.rationale_options.map((opt) => {
              const active = selectedRationaleId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  disabled={Boolean(submittedFeedback)}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: active ? palette.primary : palette.surface,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                  onPress={() => setSelectedRationaleId(opt.id)}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      { color: active ? palette.primaryText : palette.textPrimary },
                    ]}
                  >
                    {opt.label_i18n.en}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'match_pairs' ? (
          <View style={styles.sectionGap}>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Tap a term on top, then tap its matching definition below.
            </Text>
            {currentExercise.payload.pairs.map((p) => {
              const isSelected = selectedLeftPairId === p.pair_id;
              const matchedRightId = matchedPairs[p.pair_id];
              return (
                <Pressable
                  key={p.pair_id}
                  disabled={Boolean(submittedFeedback)}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: isSelected ? palette.primary : palette.surface,
                      borderColor: matchedRightId ? palette.success : palette.border,
                    },
                  ]}
                  onPress={() => setSelectedLeftPairId(p.pair_id)}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      { color: isSelected ? palette.primaryText : palette.textPrimary },
                    ]}
                  >
                    {p.left_i18n.en} {matchedRightId ? '-> [Paired]' : ''}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={[styles.eyebrow, { color: palette.textSecondary }]}>DEFINITIONS</Text>
            {[...currentExercise.payload.pairs].reverse().map((p) => (
              <Pressable
                key={`r_${p.pair_id}`}
                disabled={Boolean(submittedFeedback) || !selectedLeftPairId}
                style={[
                  styles.choiceButton,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
                onPress={() => {
                  if (!selectedLeftPairId) return;
                  setMatchedPairs((prev) => ({
                    ...prev,
                    [selectedLeftPairId]: p.pair_id,
                  }));
                  setSelectedLeftPairId(null);
                }}
              >
                <Text style={[styles.choiceText, { color: palette.textPrimary }]}>
                  {p.right_i18n.en}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'order_sequence' ? (
          <View style={styles.sectionGap}>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Tap steps in exact doctrinal order ({orderedStepIds.length}/
              {currentExercise.payload.items.length} selected). Tap Clear to reset.
            </Text>
            {[...currentExercise.payload.items].reverse().map((step) => {
              const orderIdx = orderedStepIds.indexOf(step.id);
              const picked = orderIdx !== -1;
              return (
                <Pressable
                  key={step.id}
                  disabled={Boolean(submittedFeedback) || picked}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: picked ? palette.surfaceMuted : palette.surface,
                      borderColor: picked ? palette.primary : palette.border,
                    },
                  ]}
                  onPress={() => setOrderedStepIds((prev) => [...prev, step.id])}
                >
                  <Text style={[styles.choiceText, { color: palette.textPrimary }]}>
                    {picked ? `#${orderIdx + 1} · ` : ''}
                    {step.label_i18n.en}
                  </Text>
                </Pressable>
              );
            })}
            {!submittedFeedback && orderedStepIds.length > 0 ? (
              <Pressable
                style={[styles.smallBtn, { borderColor: palette.border }]}
                onPress={() => setOrderedStepIds([])}
              >
                <Text style={{ color: palette.textPrimary }}>Clear Order</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'map_identify' ? (
          <View style={styles.sectionGap}>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.eyebrow, { color: palette.primary }]}>
                SYNTHETIC MAP PLATE · {currentExercise.payload.map_asset_id}
              </Text>
              <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                {currentExercise.payload.mission_directive_i18n.en}
              </Text>
            </View>

            <View
              style={[
                styles.mapCanvasStub,
                { backgroundColor: palette.surface, borderColor: palette.primary },
              ]}
            >
              <Text style={[styles.mapCornerLabel, { color: palette.textSecondary }]}>
                N ↑ · 1:50,000 SYNTHETIC (NO GPS)
              </Text>
              {currentExercise.payload.candidate_regions.map((region) => {
                const selected = selectedRegionId === region.region_id;
                const isModel =
                  Boolean(submittedFeedback) &&
                  currentExercise.grading_rubric.valid_region_ids.includes(region.region_id);
                return (
                  <Pressable
                    key={region.region_id}
                    disabled={Boolean(submittedFeedback)}
                    style={[
                      styles.mapPin,
                      {
                        left: `${Math.max(4, Math.min(62, region.center.x * 100 - 16))}%`,
                        top: `${Math.max(12, Math.min(78, region.center.y * 100 - 8))}%`,
                        backgroundColor: isModel
                          ? palette.success
                          : selected
                            ? palette.primary
                            : palette.surfaceMuted,
                        borderColor: selected || isModel ? palette.textPrimary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedRegionId(region.region_id)}
                  >
                    <Text
                      style={[
                        styles.mapPinLabel,
                        { color: selected || isModel ? palette.primaryText : palette.textPrimary },
                      ]}
                    >
                      {region.label_i18n.en}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {currentExercise.exercise_type === 'map_place_symbol' ? (
          <View style={styles.sectionGap}>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.eyebrow, { color: palette.primary }]}>
                PHASE 2 MAP PLACE SYMBOL · {currentExercise.payload.map_asset_id} ·{' '}
                {currentExercise.payload.symbol_id} ({currentExercise.payload.colour_code.toUpperCase()})
              </Text>
              {currentExercise.payload.mission_directive_i18n ? (
                <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                  {currentExercise.payload.mission_directive_i18n.en}
                </Text>
              ) : null}
            </View>

            <View
              style={[
                styles.mapCanvasStub,
                { backgroundColor: palette.surface, borderColor: palette.primary },
              ]}
            >
              <Text style={[styles.mapCornerLabel, { color: palette.textSecondary }]}>
                N ↑ · 1:50,000 NEUTRAL PLATE (NO GPS · SKIA DRAG STUB)
              </Text>
              {(currentExercise.payload.candidate_anchors ?? []).map((anchor) => {
                const selected = selectedRegionId === anchor.anchor_id;
                const isModel =
                  Boolean(submittedFeedback) &&
                  (currentExercise.grading_rubric.valid_anchor_ids?.includes(anchor.anchor_id) ??
                    Math.hypot(
                      anchor.center.x - currentExercise.grading_rubric.target_center.x,
                      anchor.center.y - currentExercise.grading_rubric.target_center.y,
                    ) <= currentExercise.grading_rubric.tolerance_radius);
                return (
                  <Pressable
                    key={anchor.anchor_id}
                    disabled={Boolean(submittedFeedback)}
                    style={[
                      styles.mapPin,
                      {
                        left: `${Math.max(4, Math.min(60, anchor.center.x * 100 - 16))}%`,
                        top: `${Math.max(12, Math.min(78, anchor.center.y * 100 - 8))}%`,
                        backgroundColor: isModel
                          ? palette.success
                          : selected
                            ? palette.primary
                            : palette.surfaceMuted,
                        borderColor: selected || isModel ? palette.textPrimary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedRegionId(anchor.anchor_id)}
                  >
                    <Text
                      style={[
                        styles.mapPinLabel,
                        { color: selected || isModel ? palette.primaryText : palette.textPrimary },
                      ]}
                    >
                      {anchor.label_i18n.en}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {currentExercise.exercise_type === 'map_trace_draw' ? (
          <View style={styles.sectionGap}>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.eyebrow, { color: palette.primary }]}>
                PHASE 2 MAP TRACE DRAW · {currentExercise.payload.line_type.toUpperCase()} ·{' '}
                {currentExercise.payload.colour_code.toUpperCase()} ({currentExercise.payload.line_style})
              </Text>
              {currentExercise.payload.mission_directive_i18n ? (
                <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                  {currentExercise.payload.mission_directive_i18n.en}
                </Text>
              ) : null}
            </View>

            {(currentExercise.payload.candidate_traces ?? []).map((trace) => {
              const selected = selectedRegionId === trace.trace_id;
              const isModel =
                Boolean(submittedFeedback) &&
                (currentExercise.grading_rubric.valid_trace_ids?.includes(trace.trace_id) ?? false);
              return (
                <Pressable
                  key={trace.trace_id}
                  disabled={Boolean(submittedFeedback)}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: isModel
                        ? palette.success
                        : selected
                          ? palette.primary
                          : palette.surface,
                      borderColor: selected || isModel ? palette.textPrimary : palette.border,
                    },
                  ]}
                  onPress={() => setSelectedRegionId(trace.trace_id)}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      { color: selected || isModel ? palette.primaryText : palette.textPrimary },
                    ]}
                  >
                    {trace.label_i18n.en} ({trace.waypoints.length} pts)
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {currentExercise.exercise_type === 'map_draw_arc_zone' ? (
          <View style={styles.sectionGap}>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.eyebrow, { color: palette.primary }]}>
                PHASE 2 MAP ARC / ZONE · {currentExercise.payload.zone_kind.toUpperCase()} ·{' '}
                {currentExercise.payload.map_asset_id}
                {currentExercise.payload.range_m ? ` · ${currentExercise.payload.range_m} m` : ''}
              </Text>
              {currentExercise.payload.mission_directive_i18n ? (
                <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
                  {currentExercise.payload.mission_directive_i18n.en}
                </Text>
              ) : null}
            </View>

            {(currentExercise.payload.candidate_zones ?? []).map((zone) => {
              const selected = selectedRegionId === zone.zone_id;
              const isModel =
                Boolean(submittedFeedback) &&
                (currentExercise.grading_rubric.valid_zone_ids?.includes(zone.zone_id) ?? false);
              return (
                <Pressable
                  key={zone.zone_id}
                  disabled={Boolean(submittedFeedback)}
                  style={[
                    styles.choiceButton,
                    {
                      backgroundColor: isModel
                        ? palette.success
                        : selected
                          ? palette.primary
                          : palette.surface,
                      borderColor: selected || isModel ? palette.textPrimary : palette.border,
                    },
                  ]}
                  onPress={() => setSelectedRegionId(zone.zone_id)}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      { color: selected || isModel ? palette.primaryText : palette.textPrimary },
                    ]}
                  >
                    {zone.label_i18n.en}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {submittedFeedback ? (
          <View
            style={[
              styles.feedbackCard,
              {
                backgroundColor: palette.surface,
                borderColor: submittedFeedback.correct ? palette.success : palette.danger,
              },
            ]}
          >
            <Text
              style={[
                styles.feedbackHeading,
                { color: submittedFeedback.correct ? palette.success : palette.danger },
              ]}
            >
              {submittedFeedback.correct
                ? 'Correct'
                : submittedFeedback.criticalSequenceError
                  ? 'Critical Sequence Slip (FSRS Stability Clamped)'
                  : 'Not Quite — Review Doctrine'}
            </Text>
            <Text style={[styles.bodyText, { color: palette.textPrimary }]}>
              {currentExercise.explanation_i18n.en}
            </Text>
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              Source: {refLabels}
            </Text>
            {currentExercise.verification.gate_ids.length > 0 ? (
              <Text style={[styles.flagNotice, { color: palette.warning }]}>
                Flagged for SME check: {currentExercise.verification.gate_ids.join(', ')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          footerSafeAreaStyle,
          { borderColor: palette.border, backgroundColor: palette.background },
        ]}
      >
        {sessionSaveError ? (
          <Text style={[styles.errorNotice, { color: palette.danger }]}>{sessionSaveError}</Text>
        ) : null}
        {submittedFeedback ? (
          <Pressable
            key={index + 1 < exercises.length ? 'continue-action' : 'finish-session-action'}
            accessibilityRole="button"
            disabled={isSavingSession}
            style={[
              styles.primaryButton,
              { backgroundColor: isSavingSession ? palette.surfaceMuted : palette.primary },
            ]}
            onPress={() => {
              void handleContinue();
            }}
          >
            <Text
              selectable={false}
              style={[
                styles.primaryButtonText,
                { color: isSavingSession ? palette.textSecondary : palette.primaryText },
              ]}
            >
              {index + 1 < exercises.length
                ? 'Continue'
                : isSavingSession
                  ? 'Saving Session...'
                  : sessionSaveError
                    ? 'Retry Finish Session'
                    : 'Finish Session'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            key="check-answer-action"
            accessibilityRole="button"
            disabled={!canCheck()}
            style={[
              styles.primaryButton,
              {
                backgroundColor: canCheck() ? palette.primary : palette.surfaceMuted,
              },
            ]}
            onPress={handleCheck}
          >
            <Text
              selectable={false}
              style={[
                styles.primaryButtonText,
                { color: canCheck() ? palette.primaryText : palette.textSecondary },
              ]}
            >
              Check Answer
            </Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollArea: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  closeLink: { fontSize: 14, fontWeight: '600' },
  progressLabel: { fontSize: 13, fontWeight: '700' },
  shieldLabel: { fontSize: 11, fontWeight: '700' },
  bodyWrap: { padding: 16, gap: 14, paddingBottom: 32 },
  sectionGap: { gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  exercisePrompt: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  bodyText: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 12, lineHeight: 17 },
  flagNotice: { fontSize: 11, fontWeight: '600' },
  card: { padding: 14, borderRadius: 10, borderWidth: 1, gap: 6 },
  flashcard: {
    minHeight: 160,
    padding: 20,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: 'center',
    gap: 10,
  },
  flashcardImageWrap: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: '#F7F6F1',
    overflow: 'hidden',
    padding: 6,
    gap: 4,
  },
  flashcardImage: {
    width: '100%',
    height: 215,
  },
  flashcardImageCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4E5A54',
    textAlign: 'center',
  },
  flashcardText: { fontSize: 17, fontWeight: '600', lineHeight: 24 },
  rowButtons: { flexDirection: 'row', gap: 10 },
  smallBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  choiceButton: { padding: 14, borderRadius: 10, borderWidth: 1 },
  choiceText: { fontSize: 14, fontWeight: '600', lineHeight: 19 },
  mapCanvasStub: {
    height: 260,
    borderRadius: 12,
    borderWidth: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  mapCornerLabel: { position: 'absolute', top: 8, left: 10, fontSize: 10, fontWeight: '700' },
  mapPin: {
    position: 'absolute',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: 150,
  },
  mapPinLabel: { fontSize: 11, fontWeight: '700' },
  feedbackCard: { padding: 14, borderRadius: 10, borderWidth: 2, gap: 6 },
  feedbackHeading: { fontSize: 15, fontWeight: '700' },
  footer: { padding: 16, borderTopWidth: 1, gap: 8 },
  errorNotice: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  primaryButton: { paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  primaryButtonText: { fontSize: 15, fontWeight: '700' },
  summaryWrap: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  summaryTitle: { fontSize: 24, fontWeight: '700' },
  summaryStat: { fontSize: 17, fontWeight: '600' },
});
