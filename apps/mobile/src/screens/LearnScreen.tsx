import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MASTERY_TIER_LABELS } from '@acer/content-schema';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES, UNOFFICIAL_DISCLAIMER } from '../theme/tokens';

export function LearnScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const snapshot = useAppStore((s) => s.snapshot);
  const themeMode = useAppStore((s) => s.themeMode);
  const fieldModeOffline = useAppStore((s) => s.fieldModeOffline);
  const tacticalMinimalMode = useAppStore((s) => s.tacticalMinimalMode);
  const palette = THEME_PALETTES[themeMode];

  if (!snapshot) return null;

  const nextLesson =
    snapshot.lessons.find((lesson) => {
      const prog = snapshot.nodeProgress[lesson.node_id];
      return !prog?.completed_lesson_ids.includes(lesson.lesson_id);
    }) ?? snapshot.lessons[0];

  const isNodeUnlocked = (prereqIds: string[]) =>
    prereqIds.every((id) => (snapshot.nodeProgress[id]?.mastery_level ?? 0) >= 2);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.banner,
          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.bannerText, { color: palette.textSecondary }]}>
          {UNOFFICIAL_DISCLAIMER}
        </Text>
      </View>

      <View style={styles.statusRow}>
        <View
          style={[styles.pill, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.pillText, { color: palette.textPrimary }]}>
            Streak: {snapshot.gamification.current_streak_days}d
          </Text>
        </View>
        <View
          style={[styles.pill, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.pillText, { color: palette.textPrimary }]}>
            XP: {snapshot.gamification.total_xp} / {snapshot.profile.daily_xp_goal}
          </Text>
        </View>
        <View
          style={[styles.pill, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.pillText, { color: palette.primary }]}>
            {fieldModeOffline ? 'Field Mode · Offline' : 'Local Only'}
          </Text>
        </View>
      </View>

      {nextLesson ? (
        <View
          style={[
            styles.heroCard,
            { backgroundColor: palette.surface, borderColor: palette.primary },
          ]}
        >
          <Text style={[styles.eyebrow, { color: palette.primary }]}>
            {tacticalMinimalMode ? 'ACER COMPASS · NEXT REP' : 'JACK · NEXT RECOMMENDED REP'}
          </Text>
          <Text style={[styles.heroTitle, { color: palette.textPrimary }]}>
            {nextLesson.title_i18n.en}
          </Text>
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            Mode: {nextLesson.mode.toUpperCase()} · ~{nextLesson.estimated_minutes} min ·{' '}
            {nextLesson.exercise_ids.length} items
          </Text>
          <Pressable
            style={[styles.primaryButton, { backgroundColor: palette.primary }]}
            onPress={() =>
              navigation.navigate('LessonPlayer', {
                mode: 'lesson',
                lessonId: nextLesson.lesson_id,
                nodeId: nextLesson.node_id,
              })
            }
          >
            <Text style={[styles.primaryButtonText, { color: palette.primaryText }]}>
              Continue · ~{nextLesson.estimated_minutes} min
            </Text>
          </Pressable>
        </View>
      ) : null}

      {snapshot.units.map((unit) => {
        const unitNodes = snapshot.skillNodes.filter((n) => n.unit_id === unit.unit_id);
        return (
          <View key={unit.unit_id} style={styles.unitSection}>
            <View
              style={[
                styles.unitHeader,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.unitTitle, { color: palette.textPrimary }]}>
                {unit.title_i18n.en}
              </Text>
              <Text style={[styles.unitDesc, { color: palette.textSecondary }]}>
                {unit.description_i18n.en}
              </Text>
              <Text style={[styles.metaSmall, { color: palette.primary }]}>
                {unit.bundled_in_binary
                  ? 'Bundled offline in binary (Unit 1 seed)'
                  : unit.release_phase === 'phase_2_v1_1'
                    ? 'Phase 2 (v1.1) module pack · Interactive map stubs active'
                    : 'MVP v1.0 module slot · Pack download stub'}
              </Text>
            </View>

            {unitNodes.map((node) => {
              const nodeLessons = snapshot.lessons.filter((l) => l.node_id === node.node_id);
              const prog = snapshot.nodeProgress[node.node_id];
              const masteryTier = (prog?.mastery_level ?? 0) as 0 | 1 | 2 | 3;
              const unlocked = isNodeUnlocked(node.prerequisite_node_ids);
              const memorizeLessons = nodeLessons.filter((l) => l.mode === 'memorize');
              const recallVerified =
                memorizeLessons.length > 0 &&
                memorizeLessons.every((l) => prog?.completed_lesson_ids.includes(l.lesson_id));

              return (
                <View
                  key={node.node_id}
                  style={[
                    styles.nodeCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: unlocked ? palette.border : palette.surfaceMuted,
                      opacity: unlocked ? 1 : 0.72,
                    },
                  ]}
                >
                  <View style={styles.nodeHeaderRow}>
                    <Text style={[styles.nodeTitle, { color: palette.textPrimary }]}>
                      {node.title_i18n.en}
                    </Text>
                    <Text style={[styles.badge, { color: palette.primary }]}>
                      Tier {masteryTier} · {MASTERY_TIER_LABELS[masteryTier]}
                    </Text>
                  </View>

                  {node.description_i18n ? (
                    <Text style={[styles.nodeDesc, { color: palette.textSecondary }]}>
                      {node.description_i18n.en}
                    </Text>
                  ) : null}

                  {node.verification.gate_ids.length > 0 ? (
                    <Text style={[styles.flagText, { color: palette.warning }]}>
                      SME Verification Flag: {node.verification.gate_ids.join(', ')} (
                      {node.verification.status})
                    </Text>
                  ) : null}

                  {!unlocked ? (
                    <Text style={[styles.metaSmall, { color: palette.textSecondary }]}>
                      Locked · Requires Field-Ready (Tier 2):{' '}
                      {node.prerequisite_node_ids.join(', ')}
                    </Text>
                  ) : nodeLessons.length === 0 ? (
                    <Text style={[styles.emptyStubText, { color: palette.textSecondary }]}>
                      Empty stub — ready for YAML lesson authoring in content/units/{unit.unit_id}/
                    </Text>
                  ) : (
                    <View style={styles.lessonList}>
                      {nodeLessons.map((lesson) => {
                        const completed = prog?.completed_lesson_ids.includes(lesson.lesson_id);
                        const applyLocked = lesson.mode === 'apply' && !recallVerified;
                        return (
                          <Pressable
                            key={lesson.lesson_id}
                            disabled={applyLocked}
                            style={[
                              styles.lessonRow,
                              {
                                borderColor: palette.border,
                                backgroundColor: applyLocked
                                  ? palette.surfaceMuted
                                  : palette.background,
                              },
                            ]}
                            onPress={() =>
                              navigation.navigate('LessonPlayer', {
                                mode: 'lesson',
                                lessonId: lesson.lesson_id,
                                nodeId: node.node_id,
                              })
                            }
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.lessonTitle, { color: palette.textPrimary }]}>
                                {completed ? '[Done] ' : ''}
                                {lesson.title_i18n.en}
                              </Text>
                              <Text style={[styles.metaSmall, { color: palette.textSecondary }]}>
                                {lesson.mode.toUpperCase()} · {lesson.srs_profile} · ~
                                {lesson.estimated_minutes}m
                                {applyLocked ? ' · Complete Memorize lessons to unlock' : ''}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.startLink,
                                { color: applyLocked ? palette.textSecondary : palette.primary },
                              ]}
                            >
                              {applyLocked ? 'Locked' : 'Start'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  banner: { padding: 10, borderRadius: 8, borderWidth: 1 },
  bannerText: { fontSize: 12, lineHeight: 17 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
  pillText: { fontSize: 12, fontWeight: '600' },
  heroCard: { padding: 16, borderRadius: 12, borderWidth: 2, gap: 6 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  heroTitle: { fontSize: 18, fontWeight: '700' },
  metaText: { fontSize: 13 },
  primaryButton: { marginTop: 8, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  primaryButtonText: { fontSize: 15, fontWeight: '700' },
  unitSection: { gap: 10, marginTop: 4 },
  unitHeader: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 4 },
  unitTitle: { fontSize: 16, fontWeight: '700' },
  unitDesc: { fontSize: 13, lineHeight: 18 },
  nodeCard: { padding: 14, borderRadius: 10, borderWidth: 1, gap: 8 },
  nodeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  nodeTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  badge: { fontSize: 11, fontWeight: '700' },
  nodeDesc: { fontSize: 12, lineHeight: 17 },
  flagText: { fontSize: 11, fontWeight: '600' },
  emptyStubText: { fontSize: 12, fontStyle: 'italic' },
  lessonList: { gap: 8, marginTop: 4 },
  lessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
  },
  lessonTitle: { fontSize: 14, fontWeight: '600' },
  metaSmall: { fontSize: 11, marginTop: 2 },
  startLink: { fontSize: 13, fontWeight: '700' },
});
