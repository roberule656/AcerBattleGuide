import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import type { ContentBundle } from '@acer/content-schema';
import bundledSeedPack from '../../assets/packs/bundled-seed-pack.json';
import {
  createAsyncDatabaseService,
  type AppSnapshot,
  type AsyncDatabaseService,
  type CompleteSessionInput,
  type DueReviewItem,
  type ExerciseAttemptRecord,
  type NodeProgressView,
} from './databaseCore';

export type {
  AppSnapshot,
  CompleteSessionInput,
  DueReviewItem,
  ExerciseAttemptRecord,
  NodeProgressView,
};

const CONTENT_DB_NAME = 'content.sqlite';
const USER_DB_NAME = 'user.sqlite';

let dbService: AsyncDatabaseService | null = null;
let initPromise: Promise<void> | null = null;

function getDbService(): AsyncDatabaseService {
  if (!dbService) {
    throw new Error('Local databases are not initialized. Call initializeDatabases() first.');
  }
  return dbService;
}

export async function initializeDatabases(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const webNavigator =
      typeof navigator !== 'undefined' ? (navigator as { storage?: unknown }) : undefined;
    if (Platform.OS === 'web' && !webNavigator?.storage) {
      throw new Error(
        'Web SQLite requires a secure HTTPS context with Origin Private File System (OPFS) support ' +
          '(navigator.storage unavailable). Serve the app over HTTPS (e.g. Tailscale Serve).',
      );
    }

    const openedContent = await SQLite.openDatabaseAsync(CONTENT_DB_NAME);
    const openedUser = await SQLite.openDatabaseAsync(USER_DB_NAME);
    const service = createAsyncDatabaseService(openedContent, openedUser);
    const seed = bundledSeedPack as unknown as ContentBundle;
    await service.bootstrap(seed);
    dbService = service;
  })().catch((err) => {
    initPromise = null;
    dbService = null;
    throw err;
  });

  return initPromise;
}

export async function loadAppSnapshot(): Promise<AppSnapshot> {
  return getDbService().loadAppSnapshot();
}

export async function recordCompletedSession(
  params: CompleteSessionInput,
): Promise<{ xpEarned: number; scorePct: number }> {
  return getDbService().recordCompletedSession(params);
}

export async function setDailyXpGoal(xpGoal: 15 | 30 | 50): Promise<void> {
  return getDbService().setDailyXpGoal(xpGoal);
}

export async function toggleFieldExPause(days = 7): Promise<void> {
  return getDbService().toggleFieldExPause(days);
}
