import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MASTERY_TIER_LABELS } from '@acer/content-schema';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES } from '../theme/tokens';

const GOAL_TIERS: Array<{ xp: 15 | 30 | 50; label: string; detail: string }> = [
  { xp: 15, label: 'Field Prep', detail: '~2-3 min · 15 XP' },
  { xp: 30, label: 'Daily Readiness', detail: '~5 min · 30 XP' },
  { xp: 50, label: 'Course Intensive', detail: '~10 min · 50 XP' },
];

export function ProgressScreen() {
  const snapshot = useAppStore((s) => s.snapshot);
  const themeMode = useAppStore((s) => s.themeMode);
  const tacticalMinimalMode = useAppStore((s) => s.tacticalMinimalMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const toggleTacticalMinimalMode = useAppStore((s) => s.toggleTacticalMinimalMode);
  const updateDailyGoal = useAppStore((s) => s.updateDailyGoal);
  const toggleFieldPause = useAppStore((s) => s.toggleFieldPause);
  const palette = THEME_PALETTES[themeMode];

  if (!snapshot) return null;

  const { profile, gamification } = snapshot;
  const isPaused = Boolean(gamification.field_pause_start_date);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.eyebrow, { color: palette.primary }]}>GUEST-FIRST LOCAL PROFILE</Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {profile.display_name} ({profile.auth_provider})
        </Text>
        <Text style={[styles.meta, { color: palette.textSecondary }]}>
          Local ID: {profile.user_id} · Zero login wall · Zero military PII or GPS collected.
        </Text>

        <View style={styles.statGrid}>
          <View style={[styles.statBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={[styles.statValue, { color: palette.textPrimary }]}>
              {gamification.current_streak_days}d
            </Text>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Current Streak</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={[styles.statValue, { color: palette.textPrimary }]}>
              {gamification.total_xp}
            </Text>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Total XP</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={[styles.statValue, { color: palette.textPrimary }]}>
              {gamification.streak_freezes_available}
            </Text>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
              Stand-Down Pass
            </Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={[styles.statValue, { color: palette.textPrimary }]}>
              {gamification.req_credits}
            </Text>
            <Text style={[styles.statLabel, { color: palette.textSecondary }]}>Req Credits</Text>
          </View>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Daily Goal</Text>
        <View style={styles.optionRow}>
          {GOAL_TIERS.map((tier) => {
            const active = profile.daily_xp_goal === tier.xp;
            return (
              <Pressable
                key={tier.xp}
                style={[
                  styles.goalChip,
                  {
                    borderColor: active ? palette.primary : palette.border,
                    backgroundColor: active ? palette.primary : palette.background,
                  },
                ]}
                onPress={() => updateDailyGoal(tier.xp)}
              >
                <Text
                  style={[
                    styles.goalTitle,
                    { color: active ? palette.primaryText : palette.textPrimary },
                  ]}
                >
                  {tier.label}
                </Text>
                <Text
                  style={[
                    styles.goalSub,
                    { color: active ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {tier.detail}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Field Ex Pause & Display Controls
        </Text>
        <Pressable
          style={[
            styles.toggleButton,
            {
              borderColor: isPaused ? palette.warning : palette.border,
              backgroundColor: palette.background,
            },
          ]}
          onPress={() => toggleFieldPause(7)}
        >
          <Text style={[styles.toggleLabel, { color: palette.textPrimary }]}>
            {isPaused
              ? `Field Ex Pause Active (${gamification.field_pause_start_date} -> ${gamification.field_pause_end_date}) · Tap to Resume`
              : 'Activate 7-Day Field Ex Pause (Freezes Streak & FSRS Decay)'}
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.toggleButton,
            { borderColor: palette.border, backgroundColor: palette.background },
          ]}
          onPress={() =>
            setThemeMode(themeMode === 'field_daylight' ? 'tactical_dark' : 'field_daylight')
          }
        >
          <Text style={[styles.toggleLabel, { color: palette.textPrimary }]}>
            Theme: {themeMode === 'field_daylight' ? 'Field Daylight (Light)' : 'Tactical Dark'}
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.toggleButton,
            { borderColor: palette.border, backgroundColor: palette.background },
          ]}
          onPress={toggleTacticalMinimalMode}
        >
          <Text style={[styles.toggleLabel, { color: palette.textPrimary }]}>
            Companion Mode:{' '}
            {tacticalMinimalMode
              ? 'Tactical Minimal (Acer Compass Only)'
              : 'Jack (Canada Jay) + Acer Emblem'}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Module Readiness (Tiers 0-3)
        </Text>
        {snapshot.totalAttempts === 0 ? (
          <Text style={[styles.meta, { color: palette.textSecondary }]}>
            Not yet assessed — complete your first Unit 1 drill to record local readiness metrics.
          </Text>
        ) : (
          snapshot.skillNodes
            .filter((n) => n.node_type !== 'boss_check')
            .map((node) => {
              const prog = snapshot.nodeProgress[node.node_id];
              const tier = (prog?.mastery_level ?? 0) as 0 | 1 | 2 | 3;
              return (
                <View
                  key={node.node_id}
                  style={[styles.readinessRow, { borderColor: palette.border }]}
                >
                  <Text style={[styles.readinessTitle, { color: palette.textPrimary }]}>
                    {node.title_i18n.en}
                  </Text>
                  <Text style={[styles.readinessMeta, { color: palette.textSecondary }]}>
                    Tier {tier} ({MASTERY_TIER_LABELS[tier]})
                    {prog ? ` · Best ${prog.best_accuracy}%` : ' · Not started'}
                  </Text>
                </View>
              );
            })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 18, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 18 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  statBox: { width: '47%', padding: 10, borderRadius: 8 },
  statValue: { fontSize: 20, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },
  optionRow: { gap: 8 },
  goalChip: { padding: 10, borderRadius: 8, borderWidth: 1 },
  goalTitle: { fontSize: 14, fontWeight: '700' },
  goalSub: { fontSize: 12, marginTop: 2 },
  toggleButton: { padding: 12, borderRadius: 8, borderWidth: 1 },
  toggleLabel: { fontSize: 13, fontWeight: '600' },
  readinessRow: { paddingTop: 8, borderTopWidth: 1, gap: 2 },
  readinessTitle: { fontSize: 13, fontWeight: '600' },
  readinessMeta: { fontSize: 12 },
});
