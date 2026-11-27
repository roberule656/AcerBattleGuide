import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES } from '../theme/tokens';

export function OfflineScreen() {
  const snapshot = useAppStore((s) => s.snapshot);
  const themeMode = useAppStore((s) => s.themeMode);
  const fieldModeOffline = useAppStore((s) => s.fieldModeOffline);
  const toggleFieldModeOffline = useAppStore((s) => s.toggleFieldModeOffline);
  const palette = THEME_PALETTES[themeMode];

  if (!snapshot) return null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.primary }]}>
        <Text style={[styles.eyebrow, { color: palette.primary }]}>
          SPLIT SQLITE ARCHITECTURE (WORKSTREAM E)
        </Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {fieldModeOffline ? 'Offline · Field Mode Active' : 'Local-Only MVP Mode'}
        </Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          1. content.sqlite (read-only curriculum): release {snapshot.release.release_id} —{' '}
          {snapshot.units.length} units, {snapshot.skillNodes.length} nodes,{' '}
          {snapshot.lessons.length} lessons, {Object.keys(snapshot.exercises).length} exercises.
        </Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          2. user.sqlite (durable read/write): {snapshot.totalAttempts} local attempts,{' '}
          {snapshot.totalSrsCards} FSRS-5 cards, {snapshot.pendingOutboxCount} queued sync_outbox
          event(s) ready for Phase 3 cloud sync.
        </Text>
        <Pressable
          style={[styles.secondaryBtn, { borderColor: palette.border }]}
          onPress={toggleFieldModeOffline}
        >
          <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
            Toggle Field Mode Banner ({fieldModeOffline ? 'Offline' : 'Local'})
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Unit Offline Packs (Make Field-Ready Stub)
        </Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          CDN pack downloads (Cloudflare R2 + Ed25519 signature verification) wire in during Phase 1
          delivery. Unit 1 is bundled directly in the binary for zero-network first launch.
        </Text>

        {snapshot.units.map((u) => {
          const downloaded = snapshot.downloadedPacks.find((p) => p.pack_id === u.pack_id);
          return (
            <View key={u.unit_id} style={[styles.packRow, { borderColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.packTitle, { color: palette.textPrimary }]}>
                  {u.title_i18n.en}
                </Text>
                <Text style={[styles.packMeta, { color: palette.textSecondary }]}>
                  Pack ID: {u.pack_id} · {u.release_phase}
                </Text>
              </View>
              <Text
                style={[
                  styles.packBadge,
                  { color: downloaded ? palette.success : palette.textSecondary },
                ]}
              >
                {downloaded ? 'Bundled Offline' : 'Stub (Not Downloaded)'}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Doctrine Baseline & Release Notes
        </Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          {snapshot.release.doctrine_baseline}
        </Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          {snapshot.release.changelog_md.trim()}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 8 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 17, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  body: { fontSize: 12, lineHeight: 18 },
  secondaryBtn: {
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '600' },
  packRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  packTitle: { fontSize: 13, fontWeight: '600' },
  packMeta: { fontSize: 11, marginTop: 2 },
  packBadge: { fontSize: 11, fontWeight: '700' },
});
