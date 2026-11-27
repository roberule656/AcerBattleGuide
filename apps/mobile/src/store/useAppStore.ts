import { create } from 'zustand';
import {
  initializeDatabases,
  loadAppSnapshot,
  recordCompletedSession,
  setDailyXpGoal,
  toggleFieldExPause,
  type AppSnapshot,
  type ExerciseAttemptRecord,
} from '../db/database';
import type { ThemeMode } from '../theme/tokens';

interface AppStoreState {
  isReady: boolean;
  initError: string | null;
  snapshot: AppSnapshot | null;
  themeMode: ThemeMode;
  tacticalMinimalMode: boolean;
  fieldModeOffline: boolean;
  bootstrap: () => Promise<void>;
  refreshSnapshot: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTacticalMinimalMode: () => void;
  toggleFieldModeOffline: () => void;
  updateDailyGoal: (xpGoal: 15 | 30 | 50) => void;
  toggleFieldPause: (days?: number) => void;
  completeSession: (params: {
    lessonId: string;
    nodeId: string;
    startedAtIso: string;
    results: ExerciseAttemptRecord[];
    isReviewSession?: boolean;
  }) => { xpEarned: number; scorePct: number };
}

export const useAppStore = create<AppStoreState>((set) => ({
  isReady: false,
  initError: null,
  snapshot: null,
  themeMode: 'field_daylight',
  tacticalMinimalMode: false,
  fieldModeOffline: true,

  bootstrap: async () => {
    try {
      await initializeDatabases();
      const snapshot = loadAppSnapshot();
      set({ isReady: true, initError: null, snapshot });
    } catch (err) {
      set({
        isReady: false,
        initError: err instanceof Error ? err.message : String(err),
      });
    }
  },

  refreshSnapshot: () => {
    const snapshot = loadAppSnapshot();
    set({ snapshot });
  },

  setThemeMode: (themeMode) => set({ themeMode }),

  toggleTacticalMinimalMode: () =>
    set((state) => ({ tacticalMinimalMode: !state.tacticalMinimalMode })),

  toggleFieldModeOffline: () =>
    set((state) => ({ fieldModeOffline: !state.fieldModeOffline })),

  updateDailyGoal: (xpGoal) => {
    setDailyXpGoal(xpGoal);
    set({ snapshot: loadAppSnapshot() });
  },

  toggleFieldPause: (days = 7) => {
    toggleFieldExPause(days);
    set({ snapshot: loadAppSnapshot() });
  },

  completeSession: (params) => {
    const outcome = recordCompletedSession(params);
    set({ snapshot: loadAppSnapshot() });
    return outcome;
  },
}));
