import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  ContentBundleSchema,
  ContentReleaseSchema,
  DoctrineReferenceSchema,
  ExerciseSchema,
  LessonSchema,
  MapAssetSchema,
  SkillNodeSchema,
  UnitSchema,
  scanTextForOpsecViolations,
  validateReferentialIntegrity,
  type ContentBundle,
  type DoctrineReference,
  type Exercise,
  type Lesson,
  type MapAsset,
  type SkillNode,
  type Unit,
  type ValidationIssue,
} from '@acer/content-schema';
import type { ZodTypeAny } from 'zod';

const DATA_EXTS = new Set(['.yaml', '.yml', '.json']);

function listDataFiles(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }

  const results: string[] = [];
  for (const entry of entries.sort()) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...listDataFiles(fullPath));
    } else if (DATA_EXTS.has(extname(entry).toLowerCase())) {
      results.push(fullPath);
    }
  }
  return results;
}

function parseDataFile<T>(
  filePath: string,
  contentRoot: string,
  schema: ZodTypeAny,
  issues: ValidationIssue[],
): T | null {
  const relPath = relative(contentRoot, filePath);
  const raw = readFileSync(filePath, 'utf8');

  issues.push(...scanTextForOpsecViolations(raw, relPath));

  let parsed: unknown;
  try {
    parsed = extname(filePath).toLowerCase() === '.json' ? JSON.parse(raw) : parseYaml(raw);
  } catch (err) {
    issues.push({
      code: 'PARSE_ERROR',
      severity: 'error',
      source: relPath,
      message: `Failed to parse ${relPath}: ${err instanceof Error ? err.message : String(err)}`,
    });
    return null;
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    for (const err of result.error.issues) {
      issues.push({
        code: 'SCHEMA_VALIDATION_ERROR',
        severity: 'error',
        source: relPath,
        message: `${err.path.join('.') || '<root>'}: ${err.message}`,
      });
    }
    return null;
  }

  return result.data as T;
}

export interface LoadContentResult {
  bundle: ContentBundle | null;
  issues: ValidationIssue[];
}

export function loadAndValidateContent(contentRoot: string): LoadContentResult {
  const issues: ValidationIssue[] = [];

  const releasePath = join(contentRoot, 'release.yaml');
  const release = parseDataFile(releasePath, contentRoot, ContentReleaseSchema, issues);

  const doctrineReferences: DoctrineReference[] = [];
  for (const file of listDataFiles(join(contentRoot, 'doctrine_refs'))) {
    const item = parseDataFile<DoctrineReference>(
      file,
      contentRoot,
      DoctrineReferenceSchema,
      issues,
    );
    if (item) doctrineReferences.push(item);
  }

  const mapAssets: MapAsset[] = [];
  for (const file of listDataFiles(join(contentRoot, 'maps'))) {
    const item = parseDataFile<MapAsset>(file, contentRoot, MapAssetSchema, issues);
    if (item) mapAssets.push(item);
  }

  const units: Unit[] = [];
  const skillNodes: SkillNode[] = [];
  const lessons: Lesson[] = [];
  const exercises: Exercise[] = [];

  const unitsRoot = join(contentRoot, 'units');
  let unitDirs: string[] = [];
  try {
    unitDirs = readdirSync(unitsRoot)
      .map((name) => join(unitsRoot, name))
      .filter((p) => statSync(p).isDirectory())
      .sort();
  } catch {
    issues.push({
      code: 'MISSING_UNITS_DIR',
      severity: 'error',
      message: `Units directory not found at ${unitsRoot}`,
    });
  }

  for (const unitDir of unitDirs) {
    const unitFile = join(unitDir, 'unit.yaml');
    const unit = parseDataFile<Unit>(unitFile, contentRoot, UnitSchema, issues);
    if (unit) units.push(unit);

    for (const file of listDataFiles(join(unitDir, 'nodes'))) {
      const node = parseDataFile<SkillNode>(file, contentRoot, SkillNodeSchema, issues);
      if (node) skillNodes.push(node);
    }

    for (const file of listDataFiles(join(unitDir, 'lessons'))) {
      const lesson = parseDataFile<Lesson>(file, contentRoot, LessonSchema, issues);
      if (lesson) lessons.push(lesson);
    }

    for (const file of listDataFiles(join(unitDir, 'exercises'))) {
      const exercise = parseDataFile<Exercise>(file, contentRoot, ExerciseSchema, issues);
      if (exercise) exercises.push(exercise);
    }
  }

  if (!release) {
    return { bundle: null, issues };
  }

  units.sort((a, b) => a.order_index - b.order_index);
  skillNodes.sort((a, b) => a.order_index - b.order_index);
  lessons.sort((a, b) => a.order_index - b.order_index);
  exercises.sort((a, b) => a.exercise_id.localeCompare(b.exercise_id));
  doctrineReferences.sort((a, b) => a.ref_id.localeCompare(b.ref_id));
  mapAssets.sort((a, b) => a.map_asset_id.localeCompare(b.map_asset_id));

  const candidateBundle: ContentBundle = {
    release: release as ContentBundle['release'],
    doctrine_references: doctrineReferences,
    units,
    skill_nodes: skillNodes,
    lessons,
    exercises,
    map_assets: mapAssets,
  };

  const bundleCheck = ContentBundleSchema.safeParse(candidateBundle);
  if (!bundleCheck.success) {
    for (const err of bundleCheck.error.issues) {
      issues.push({
        code: 'BUNDLE_SCHEMA_ERROR',
        severity: 'error',
        message: `${err.path.join('.')}: ${err.message}`,
      });
    }
    return { bundle: null, issues };
  }

  issues.push(...validateReferentialIntegrity(bundleCheck.data));

  return {
    bundle: bundleCheck.data,
    issues,
  };
}
