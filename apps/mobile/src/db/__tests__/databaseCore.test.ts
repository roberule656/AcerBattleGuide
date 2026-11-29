import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { ContentBundle } from '@acer/content-schema';
import bundledSeedPack from '../../../assets/packs/bundled-seed-pack.json';
import {
  createAsyncDatabaseService,
  type AsyncSQLiteDatabase,
  type AsyncSQLiteStatement,
  type SQLiteBindValue,
} from '../databaseCore';

function toNodeParams(params: SQLiteBindValue[]): SQLInputValue[] {
  return params.map((value) => (typeof value === 'boolean' ? (value ? 1 : 0) : value));
}

function createInMemoryAsyncDb() {
  const native = new DatabaseSync(':memory:');
  let inTransaction = false;
  let overlappingTransactions = 0;
  let unfinalizedStatements = 0;
  let readQueries = 0;
  let failNextRun = false;

  const db: AsyncSQLiteDatabase = {
    async execAsync(source: string): Promise<void> {
      await Promise.resolve();
      native.exec(source);
    },

    async runAsync(source: string, params: SQLiteBindValue[]): Promise<unknown> {
      await Promise.resolve();
      if (failNextRun) {
        failNextRun = false;
        throw new Error('Injected SQLite write failure');
      }
      return native.prepare(source).run(...toNodeParams(params));
    },

    async getAllAsync<T>(source: string, params: SQLiteBindValue[]): Promise<T[]> {
      await Promise.resolve();
      readQueries += 1;
      return native.prepare(source).all(...toNodeParams(params)) as T[];
    },

    async getFirstAsync<T>(source: string, params: SQLiteBindValue[]): Promise<T | null> {
      await Promise.resolve();
      readQueries += 1;
      const row = native.prepare(source).get(...toNodeParams(params));
      return (row ?? null) as T | null;
    },

    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      if (inTransaction) {
        overlappingTransactions += 1;
        throw new Error('cannot start a transaction within a transaction');
      }
      inTransaction = true;
      await Promise.resolve();
      native.exec('BEGIN');
      try {
        await task();
        native.exec('COMMIT');
      } catch (err) {
        try {
          native.exec('ROLLBACK');
        } catch {
          // Ignore rollback failure if already rolled back.
        }
        throw err;
      } finally {
        inTransaction = false;
      }
    },

    async prepareAsync(source: string): Promise<AsyncSQLiteStatement> {
      await Promise.resolve();
      const stmt = native.prepare(source);
      unfinalizedStatements += 1;
      let finalized = false;
      return {
        async executeAsync(params: SQLiteBindValue[]): Promise<unknown> {
          if (finalized) {
            throw new Error('Statement already finalized');
          }
          await Promise.resolve();
          return stmt.run(...toNodeParams(params));
        },
        async finalizeAsync(): Promise<void> {
          if (!finalized) {
            finalized = true;
            unfinalizedStatements -= 1;
          }
        },
      };
    },
  };

  return {
    db,
    native,
    getStats: () => ({
      overlappingTransactions,
      unfinalizedStatements,
      readQueries,
    }),
    resetReadCount: () => {
      readQueries = 0;
    },
    injectNextRunFailure: () => {
      failNextRun = true;
    },
  };
}

const seedBundle = bundledSeedPack as unknown as ContentBundle;

test('completing a 2-item lesson ending in match_pairs persists XP, FSRS cards, progress, and outbox asynchronously', async () => {
  const contentHandle = createInMemoryAsyncDb();
  const userHandle = createInMemoryAsyncDb();
  const service = createAsyncDatabaseService(contentHandle.db, userHandle.db);

  const bootTime = new Date('2026-11-29T14:00:00Z');
  await service.bootstrap(seedBundle, bootTime);
  assert.equal(contentHandle.getStats().unfinalizedStatements, 0);

  const before = await service.loadAppSnapshot(bootTime);
  assert.equal(before.totalAttempts, 0);
  assert.equal(before.totalSrsCards, 0);
  assert.equal(before.gamification.total_xp, 0);

  // Content is cached after initial load; completing a session and reloading snapshot must not re-read content.sqlite.
  contentHandle.resetReadCount();

  const finishTime = new Date('2026-11-29T14:03:00Z');
  const summary = await service.recordCompletedSession(
    {
      lessonId: 'bt-01',
      nodeId: 'node-battle-task-symbols',
      startedAtIso: '2026-11-29T14:00:30Z',
      results: [
        {
          exercise_id: 'bt-01-fc-01',
          concept_key: 'symbols.affiliation_frames_and_line_conventions',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: true,
          latencyMs: 3200,
        },
        {
          exercise_id: 'bt-01-mp-01',
          concept_key: 'symbols.five_colour_scheme',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: true,
          latencyMs: 4100,
        },
      ],
      isReviewSession: false,
    },
    finishTime,
  );

  assert.deepEqual(summary, { xpEarned: 25, scorePct: 100 });

  const after = await service.loadAppSnapshot(finishTime);
  assert.equal(contentHandle.getStats().readQueries, 0);
  assert.equal(after.totalAttempts, 1);
  assert.equal(after.totalSrsCards, 2);
  assert.equal(after.pendingOutboxCount, 1);
  assert.equal(after.gamification.total_xp, 25);
  assert.equal(after.gamification.req_credits, 5);
  assert.equal(after.gamification.current_streak_days, 1);
  assert.equal(after.gamification.longest_streak_days, 1);
  assert.ok(
    after.nodeProgress['node-battle-task-symbols']?.completed_lesson_ids.includes('bt-01'),
  );
  assert.equal(after.nodeProgress['node-battle-task-symbols']?.best_accuracy, 100);
});

test('repeat lesson completion, duplicate concept_keys, and review batches upsert cleanly without PK collisions', async () => {
  const contentHandle = createInMemoryAsyncDb();
  const userHandle = createInMemoryAsyncDb();
  const service = createAsyncDatabaseService(contentHandle.db, userHandle.db);

  await service.bootstrap(seedBundle, new Date('2026-11-29T14:00:00Z'));

  const firstSummary = await service.recordCompletedSession(
    {
      lessonId: 'bt-01',
      nodeId: 'node-battle-task-symbols',
      startedAtIso: '2026-11-29T14:01:00Z',
      results: [
        {
          exercise_id: 'bt-01-fc-01',
          concept_key: 'symbols.five_colour_scheme',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: true,
          latencyMs: 2500,
        },
        {
          exercise_id: 'bt-01-mp-01',
          concept_key: 'symbols.five_colour_scheme',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: false,
          latencyMs: 3100,
        },
      ],
    },
    new Date('2026-11-29T14:02:00Z'),
  );
  assert.deepEqual(firstSummary, { xpEarned: 20, scorePct: 50 });

  const reviewSummary = await service.recordCompletedSession(
    {
      lessonId: 'review_batch',
      nodeId: 'review_batch',
      startedAtIso: '2026-11-29T14:05:00Z',
      isReviewSession: true,
      results: [
        {
          exercise_id: 'bt-01-mp-01',
          concept_key: 'symbols.five_colour_scheme',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: true,
          latencyMs: 2100,
        },
      ],
    },
    new Date('2026-11-29T14:06:00Z'),
  );
  assert.deepEqual(reviewSummary, { xpEarned: 20, scorePct: 100 });

  const snapshot = await service.loadAppSnapshot(new Date('2026-11-29T14:06:00Z'));
  assert.equal(snapshot.totalAttempts, 2);
  assert.equal(snapshot.totalSrsCards, 1);
  assert.equal(snapshot.gamification.total_xp, 40);
  assert.equal(snapshot.nodeProgress['review_batch'], undefined);
  assert.equal(snapshot.pendingOutboxCount, 2);
});

test('concurrent user writes are serialized without overlapping transactions and failed transactions roll back cleanly', async () => {
  const contentHandle = createInMemoryAsyncDb();
  const userHandle = createInMemoryAsyncDb();
  const service = createAsyncDatabaseService(contentHandle.db, userHandle.db);

  await service.bootstrap(seedBundle, new Date('2026-11-29T14:00:00Z'));

  await Promise.all([
    service.recordCompletedSession(
      {
        lessonId: 'bt-01',
        nodeId: 'node-battle-task-symbols',
        startedAtIso: '2026-11-29T14:01:00Z',
        results: [
          {
            exercise_id: 'bt-01-mp-01',
            concept_key: 'symbols.five_colour_scheme',
            srs_profile: 'visual_symbol',
            content_version: 1,
            correct: true,
            latencyMs: 1800,
          },
        ],
      },
      new Date('2026-11-29T14:02:00Z'),
    ),
    service.setDailyXpGoal(50, new Date('2026-11-29T14:02:05Z')),
    service.toggleFieldExPause(7, new Date('2026-11-29T14:02:10Z')),
  ]);

  assert.equal(userHandle.getStats().overlappingTransactions, 0);

  const afterConcurrent = await service.loadAppSnapshot(new Date('2026-11-29T14:02:15Z'));
  assert.equal(afterConcurrent.totalAttempts, 1);
  assert.equal(afterConcurrent.profile.daily_xp_goal, 50);
  assert.ok(afterConcurrent.gamification.field_pause_start_date !== null);

  // Inject a write error mid-transaction and confirm rollback + clean retry recovery.
  userHandle.injectNextRunFailure();
  await assert.rejects(
    service.recordCompletedSession(
      {
        lessonId: 'bt-02',
        nodeId: 'node-battle-task-symbols',
        startedAtIso: '2026-11-29T14:03:00Z',
        results: [
          {
            exercise_id: 'bt-01-mp-01',
            concept_key: 'symbols.five_colour_scheme',
            srs_profile: 'visual_symbol',
            content_version: 1,
            correct: true,
            latencyMs: 1800,
          },
        ],
      },
      new Date('2026-11-29T14:03:30Z'),
    ),
    /Injected SQLite write failure/,
  );

  // Retrying after a failure must still succeed cleanly.
  const retrySummary = await service.recordCompletedSession(
    {
      lessonId: 'bt-02',
      nodeId: 'node-battle-task-symbols',
      startedAtIso: '2026-11-29T14:03:00Z',
      results: [
        {
          exercise_id: 'bt-01-mp-01',
          concept_key: 'symbols.five_colour_scheme',
          srs_profile: 'visual_symbol',
          content_version: 1,
          correct: true,
          latencyMs: 1800,
        },
      ],
    },
    new Date('2026-11-29T14:04:00Z'),
  );
  assert.deepEqual(retrySummary, { xpEarned: 25, scorePct: 100 });

  const afterRetry = await service.loadAppSnapshot(new Date('2026-11-29T14:04:00Z'));
  assert.equal(afterRetry.totalAttempts, 2);
});
