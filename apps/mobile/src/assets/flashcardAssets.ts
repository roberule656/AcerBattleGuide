import type { ImageSourcePropType } from 'react-native';

export const FLASHCARD_ASSET_REGISTRY: Record<string, ImageSourcePropType> = {
  // Hand Signals (Unit 1)
  hs_acknowledge: require('../../assets/flashcards/hs_acknowledge.jpg'),
  hs_halt_freeze: require('../../assets/flashcards/hs_halt_freeze.jpg'),
  hs_enemy: require('../../assets/flashcards/hs_enemy.jpg'),
  hs_rv_vs_orv: require('../../assets/flashcards/hs_rv_vs_orv.jpg'),
  hs_single_file: require('../../assets/flashcards/hs_single_file.jpg'),
  hs_extended_line: require('../../assets/flashcards/hs_extended_line.jpg'),
  hs_arrowhead_spearhead: require('../../assets/flashcards/hs_arrowhead_spearhead.jpg'),
  hs_diamond: require('../../assets/flashcards/hs_diamond.jpg'),
  hs_hurry_slow: require('../../assets/flashcards/hs_hurry_slow.jpg'),
  hs_patrol_groups: require('../../assets/flashcards/hs_patrol_groups.jpg'),
  hs_ogp_recce: require('../../assets/flashcards/hs_ogp_recce.jpg'),
  hs_obstacle_mines_ambush: require('../../assets/flashcards/hs_obstacle_mines_ambush.jpg'),

  // Affiliation Frames & Control Measures (Units 1 & 4)
  sym_affiliation_frames: require('../../assets/flashcards/sym_affiliation_frames.png'),
  sym_frame_vs_icon: require('../../assets/flashcards/sym_frame_vs_icon.png'),
  sym_solid_vs_dashed: require('../../assets/flashcards/sym_solid_vs_dashed.png'),
  sym_defensive_oval: require('../../assets/flashcards/sym_defensive_oval.png'),
  cm_phase_line: require('../../assets/flashcards/cm_phase_line.png'),
  cm_line_of_departure: require('../../assets/flashcards/cm_line_of_departure.png'),
  cm_lateral_boundaries: require('../../assets/flashcards/cm_lateral_boundaries.png'),
  cm_enemy_task_graphic: require('../../assets/flashcards/cm_enemy_task_graphic.png'),
  cm_flot_vs_feba: require('../../assets/flashcards/cm_flot_vs_feba.png'),
  cm_pl_and_ld: require('../../assets/flashcards/cm_pl_and_ld.png'),
  col_green_obstacles: require('../../assets/flashcards/col_green_obstacles.png'),
  col_yellow_cbrn: require('../../assets/flashcards/col_yellow_cbrn.png'),

  // Patrolling ORV Formations (Unit 3)
  orv_four_formations: require('../../assets/flashcards/orv_four_formations.png'),

  // GPMG Ballistics & Classes of Fire (Unit 4)
  gm_cone_of_fire: require('../../assets/flashcards/gm_cone_of_fire.png'),
  gm_beaten_zone_range: require('../../assets/flashcards/gm_beaten_zone_range.png'),
  gm_beaten_zone_slope: require('../../assets/flashcards/gm_beaten_zone_slope.png'),
  gm_graze_vs_catch: require('../../assets/flashcards/gm_graze_vs_catch.png'),
  gm_classes_ground: require('../../assets/flashcards/gm_classes_ground.png'),
  gm_classes_target: require('../../assets/flashcards/gm_classes_target.png'),
  gm_enfilade_rule: require('../../assets/flashcards/gm_enfilade_rule.png'),
  gm_classes_weapon: require('../../assets/flashcards/gm_classes_weapon.png'),

  // Defensive Siting & Dimensions (Unit 5)
  def_standto_arcs: require('../../assets/flashcards/def_standto_arcs.png'),
  def_platoon_dimensions: require('../../assets/flashcards/def_platoon_dimensions.png'),
};

export function resolveFlashcardAsset(assetId: string): ImageSourcePropType | null {
  return FLASHCARD_ASSET_REGISTRY[assetId] ?? null;
}
