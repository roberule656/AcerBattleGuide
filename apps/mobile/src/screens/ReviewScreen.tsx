import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES } from '../theme/tokens';

export function ReviewScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const snapshot = useAppStore((s) => s.snapshot);
  const themeMode = useAppStore((s) => s.themeMode);
  const palette = THEME_PALETTES[themeMode];

  if (!snapshot) return null;

  const due = snapshot.dueReviews;
  const fieldPaused = Boolean(snapshot.gamification.field_pause_start_date);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
    >
      {fieldPaused ? (
        <View
          style={[styles.card, { backgroundColor: palette.surfaceMuted, borderColor: palette.warning }]}
        >
          <Text style={[styles.title, { color: palette.warning }]}>Field Ex Pause Active</Text>
          <Text style={[styles.body, { color: palette.textSecondary }]}>
            Paused {snapshot.gamification.field_pause_start_date} to{' '}
            {snapshot.gamification.field_pause_end_date}. FSRS-5 decay clocks and streak
            requirements are frozen until you resume.
          </Text>
        </View>
      ) : null}

      {due.length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.eyebrow, { color: palette.primary }]}>SECTOR QUIET</Text>
          <Text style={[styles.title, { color: palette.textPrimary }]}>
            No spaced-repetition cards due right now
          </Text>
          <Text style={[styles.body, { color: palette.textSecondary }]}>
            Tracked FSRS-5 concepts in user.sqlite: {snapshot.totalSrsCards}. Complete a Unit 1
            lesson on the Learn tab to schedule concepts into your local review queue.
          </Text>
        </View>
      ) : (
        <>
          <View
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.primary }]}
          >
            <Text style={[styles.eyebrow, { color: palette.primary }]}>FSRS-5 DUE QUEUE</Text>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              {due.length} concept{due.length === 1 ? '' : 's'} due for review
            </Text>
            <Text style={[styles.body, { color: palette.textSecondary }]}>
              Batched to max 5 items per quick rep so backlogs stay manageable.
            </Text>
            <Pressable
              style={[styles.primaryButton, { backgroundColor: palette.primary }]}
              onPress={() =>
                navigation.navigate('LessonPlayer', {
                  mode: 'review',
                  exerciseIds: due.slice(0, 5).map((item) => item.exercise.exercise_id),
                })
              }
            >
              <Text style={[styles.primaryButtonText, { color: palette.primaryText }]}>
                Start Quick Review ({Math.min(5, due.length)} items)
              </Text>
            </Pressable>
          </View>

          {due.map((item) => (
            <View
              key={item.card.concept_key}
              style={[styles.rowCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.rowTop}>
                <Text style={[styles.conceptKey, { color: palette.textPrimary }]}>
                  {item.card.concept_key}
                </Text>
                <Text
                  style={[
                    styles.bandBadge,
                    {
                      color:
                        item.card.doctrine_stale || item.decayBand === 'critical_drift'
                          ? palette.danger
                          : palette.warning,
                    },
                  ]}
                >
                  {item.card.doctrine_stale ? 'DOCTRINE UPDATED' : item.decayBand.toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                Profile: {item.card.srs_profile} · R={Math.round(item.retrievability * 100)}% ·
                Stability={item.card.stability.toFixed(1)}d
              </Text>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12 },
  card: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 8 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 13, lineHeight: 19 },
  primaryButton: { marginTop: 6, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  primaryButtonText: { fontSize: 15, fontWeight: '700' },
  rowCard: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 4 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  conceptKey: { fontSize: 13, fontWeight: '700', flex: 1 },
  bandBadge: { fontSize: 11, fontWeight: '700' },
  meta: { fontSize: 12 },
});
