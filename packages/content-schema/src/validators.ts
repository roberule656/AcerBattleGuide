import type { ContentBundle, SkillNode } from './entities';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  source?: string;
}

const OPSEC_FORBIDDEN_PATTERNS: Array<{ code: string; regex: RegExp; description: string }> = [
  {
    code: 'OPSEC_CLASSIFICATION_MARKING',
    regex:
      /\b(PROTECTED\s+[ABC]|TOP\s+SECRET|NATO\s+RESTRICTED|NATO\s+SECRET|EYES\s+ONLY|CONFIDENTIAL|FOUO|CUI)\b/i,
    description: 'Classification or controlled-handling marking detected',
  },
  {
    code: 'OPSEC_MILITARY_EMAIL',
    regex: /[A-Z0-9._%+-]+@forces\.gc\.ca\b/i,
    description: 'Official CAF email address (@forces.gc.ca) detected',
  },
  {
    code: 'OPSEC_SERVICE_NUMBER',
    regex: /\b[A-Z]\d{2}\s?\d{3}\s?\d{3}\b/,
    description: 'Potential CAF Service Number pattern detected',
  },
];

export function scanTextForOpsecViolations(text: string, source: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const rule of OPSEC_FORBIDDEN_PATTERNS) {
    const match = text.match(rule.regex);
    if (match) {
      issues.push({
        code: rule.code,
        severity: 'error',
        source,
        message: `${rule.description}: matched "${match[0]}"`,
      });
    }
  }
  return issues;
}

export function validateSkillTreeDag(nodes: SkillNode[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodeMap = new Map<string, SkillNode>();

  for (const node of nodes) {
    if (nodeMap.has(node.node_id)) {
      issues.push({
        code: 'DUPLICATE_NODE_ID',
        severity: 'error',
        source: node.node_id,
        message: `Duplicate skill_node ID "${node.node_id}"`,
      });
    }
    nodeMap.set(node.node_id, node);
  }

  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    inDegree.set(node.node_id, 0);
    adjacency.set(node.node_id, []);
  }

  for (const node of nodes) {
    for (const prereqId of node.prerequisite_node_ids) {
      if (!nodeMap.has(prereqId)) {
        issues.push({
          code: 'MISSING_PREREQ_NODE',
          severity: 'error',
          source: node.node_id,
          message: `Node "${node.node_id}" references missing prerequisite "${prereqId}"`,
        });
        continue;
      }
      adjacency.get(prereqId)?.push(node.node_id);
      inDegree.set(node.node_id, (inDegree.get(node.node_id) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, degree] of inDegree.entries()) {
    if (degree === 0) queue.push(id);
  }

  let visited = 0;
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    visited += 1;
    for (const neighbor of adjacency.get(current) ?? []) {
      const nextDegree = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, nextDegree);
      if (nextDegree === 0) {
        queue.push(neighbor);
      }
    }
  }

  if (visited !== nodeMap.size) {
    issues.push({
      code: 'SKILL_TREE_CYCLE',
      severity: 'error',
      message: `Skill tree DAG contains a cycle (${visited} of ${nodeMap.size} nodes resolved topologically)`,
    });
  }

  return issues;
}

export function validateReferentialIntegrity(bundle: ContentBundle): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const doctrineRefIds = new Set(bundle.doctrine_references.map((r) => r.ref_id));
  const unitIds = new Set(bundle.units.map((u) => u.unit_id));
  const nodeIds = new Set(bundle.skill_nodes.map((n) => n.node_id));
  const exerciseIds = new Set(bundle.exercises.map((e) => e.exercise_id));
  const mapAssetIds = new Set(bundle.map_assets.map((m) => m.map_asset_id));

  for (const unit of bundle.units) {
    for (const prereq of unit.prerequisite_unit_ids) {
      if (!unitIds.has(prereq)) {
        issues.push({
          code: 'MISSING_PREREQ_UNIT',
          severity: 'error',
          source: unit.unit_id,
          message: `Unit "${unit.unit_id}" references missing prerequisite unit "${prereq}"`,
        });
      }
    }
  }

  for (const node of bundle.skill_nodes) {
    if (!unitIds.has(node.unit_id)) {
      issues.push({
        code: 'MISSING_UNIT',
        severity: 'error',
        source: node.node_id,
        message: `Node "${node.node_id}" references missing unit "${node.unit_id}"`,
      });
    }
    for (const refId of node.doctrine_ref_ids) {
      if (!doctrineRefIds.has(refId)) {
        issues.push({
          code: 'MISSING_DOCTRINE_REF',
          severity: 'error',
          source: node.node_id,
          message: `Node "${node.node_id}" references missing doctrine_ref "${refId}"`,
        });
      }
    }
  }

  for (const lesson of bundle.lessons) {
    if (!nodeIds.has(lesson.node_id)) {
      issues.push({
        code: 'MISSING_NODE',
        severity: 'error',
        source: lesson.lesson_id,
        message: `Lesson "${lesson.lesson_id}" references missing skill_node "${lesson.node_id}"`,
      });
    }
    for (const exId of lesson.exercise_ids) {
      if (!exerciseIds.has(exId)) {
        issues.push({
          code: 'MISSING_EXERCISE',
          severity: 'error',
          source: lesson.lesson_id,
          message: `Lesson "${lesson.lesson_id}" references missing exercise "${exId}"`,
        });
      }
    }
  }

  for (const ex of bundle.exercises) {
    for (const refId of ex.doctrine_ref_ids) {
      if (!doctrineRefIds.has(refId)) {
        issues.push({
          code: 'MISSING_DOCTRINE_REF',
          severity: 'error',
          source: ex.exercise_id,
          message: `Exercise "${ex.exercise_id}" references missing doctrine_ref "${refId}"`,
        });
      }
    }
    if (
      ex.exercise_type === 'map_identify' ||
      ex.exercise_type === 'map_place_symbol' ||
      ex.exercise_type === 'map_trace_draw' ||
      ex.exercise_type === 'map_draw_arc_zone'
    ) {
      if (!mapAssetIds.has(ex.payload.map_asset_id)) {
        issues.push({
          code: 'MISSING_MAP_ASSET',
          severity: 'error',
          source: ex.exercise_id,
          message: `Map exercise "${ex.exercise_id}" references missing map_asset "${ex.payload.map_asset_id}"`,
        });
      }
    }
    if (ex.exercise_type === 'flashcards') {
      const assetRefSet = new Set(ex.asset_refs);
      for (const card of ex.payload.cards) {
        for (const img of [card.front_image, card.back_image]) {
          if (img && !assetRefSet.has(img.asset_id)) {
            issues.push({
              code: 'FLASHCARD_IMAGE_MISSING_ASSET_REF',
              severity: 'error',
              source: ex.exercise_id,
              message: `Flashcard "${ex.exercise_id}" card "${card.card_id}" references image "${img.asset_id}" not listed in asset_refs`,
            });
          }
        }
      }
    }
    if (ex.exercise_type === 'mcq' || ex.exercise_type === 'short_scenario_drill') {
      const optionIds = new Set(ex.payload.options.map((o) => o.id));
      if (!optionIds.has(ex.grading_rubric.correct_option_id)) {
        issues.push({
          code: 'INVALID_CORRECT_OPTION',
          severity: 'error',
          source: ex.exercise_id,
          message: `Exercise "${ex.exercise_id}" correct_option_id "${ex.grading_rubric.correct_option_id}" not in options`,
        });
      }
    }
    if (ex.exercise_type === 'order_sequence') {
      const itemIds = new Set(ex.payload.items.map((i) => i.id));
      for (const stepId of ex.grading_rubric.correct_order) {
        if (!itemIds.has(stepId)) {
          issues.push({
            code: 'INVALID_SEQUENCE_STEP',
            severity: 'error',
            source: ex.exercise_id,
            message: `Order sequence "${ex.exercise_id}" references unknown step "${stepId}"`,
          });
        }
      }
    }
    if (ex.exercise_type === 'true_false_why') {
      const rationaleIds = new Set(ex.payload.rationale_options.map((r) => r.id));
      if (!rationaleIds.has(ex.grading_rubric.correct_rationale_id)) {
        issues.push({
          code: 'INVALID_CORRECT_RATIONALE',
          severity: 'error',
          source: ex.exercise_id,
          message: `Exercise "${ex.exercise_id}" correct_rationale_id "${ex.grading_rubric.correct_rationale_id}" not in rationale_options`,
        });
      }
    }
    if (ex.exercise_type === 'map_identify') {
      const regionIds = new Set(ex.payload.candidate_regions.map((r) => r.region_id));
      for (const validId of ex.grading_rubric.valid_region_ids) {
        if (!regionIds.has(validId)) {
          issues.push({
            code: 'INVALID_MAP_REGION',
            severity: 'error',
            source: ex.exercise_id,
            message: `Map identify "${ex.exercise_id}" references unknown region "${validId}"`,
          });
        }
      }
    }
    if (ex.exercise_type === 'map_place_symbol' && ex.grading_rubric.valid_anchor_ids) {
      const anchorIds = new Set((ex.payload.candidate_anchors ?? []).map((a) => a.anchor_id));
      for (const validId of ex.grading_rubric.valid_anchor_ids) {
        if (!anchorIds.has(validId)) {
          issues.push({
            code: 'INVALID_MAP_ANCHOR',
            severity: 'error',
            source: ex.exercise_id,
            message: `Map place symbol "${ex.exercise_id}" references unknown anchor "${validId}"`,
          });
        }
      }
    }
    if (ex.exercise_type === 'map_trace_draw' && ex.grading_rubric.valid_trace_ids) {
      const traceIds = new Set((ex.payload.candidate_traces ?? []).map((t) => t.trace_id));
      for (const validId of ex.grading_rubric.valid_trace_ids) {
        if (!traceIds.has(validId)) {
          issues.push({
            code: 'INVALID_MAP_TRACE',
            severity: 'error',
            source: ex.exercise_id,
            message: `Map trace draw "${ex.exercise_id}" references unknown trace "${validId}"`,
          });
        }
      }
    }
    if (ex.exercise_type === 'map_draw_arc_zone' && ex.grading_rubric.valid_zone_ids) {
      const zoneIds = new Set((ex.payload.candidate_zones ?? []).map((z) => z.zone_id));
      for (const validId of ex.grading_rubric.valid_zone_ids) {
        if (!zoneIds.has(validId)) {
          issues.push({
            code: 'INVALID_MAP_ZONE',
            severity: 'error',
            source: ex.exercise_id,
            message: `Map draw arc/zone "${ex.exercise_id}" references unknown zone "${validId}"`,
          });
        }
      }
    }
  }

  return [...issues, ...validateSkillTreeDag(bundle.skill_nodes)];
}
