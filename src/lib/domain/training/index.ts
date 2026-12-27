/** Public API of the training domain (pure, framework-free). */
export { EXERCISES, EXERCISE_MAP, getExercise } from "./exercises";
export {
  generatePlan,
  estimateExerciseMinutes,
  DEFAULT_SESSION_MINUTES,
  WARMUP_MINUTES,
  WORK_SECONDS_PER_SET,
  type PlanInput,
} from "./program";
export {
  volumeFromPlan,
  volumeFromSets,
  coverageReport,
  volumeTargetFor,
  addExerciseVolume,
  countsAsVolume,
  VOLUME_LANDMARKS,
  MAX_WEEKLY_SETS,
  SMALL_MUSCLES,
  SMALL_MUSCLE_MIN,
  MAJOR_MUSCLES,
  type MuscleVolume,
  type CoverageRow,
  type CoverageStatus,
} from "./volume";
export {
  substitutesFor,
  isExerciseAllowed,
  hasEquipmentFor,
  conflictsWithLimitations,
  type AvailabilityOptions,
} from "./substitutions";
export {
  estimate1RM,
  roundToIncrement,
  lbStepFor,
  loadableLb,
  snapLoad,
  workingSets,
  suggestNext,
  detectPlateau,
  deloadRecommendation,
  findPersonalRecords,
  sessionVolumeKg,
  LOAD_REDUCTION_FRACTION,
  PLATEAU_RULES,
  DELOAD_RULES,
} from "./progression";
export * from "./schedule";
export {
  MEASURES,
  measureOf,
  measureInfo,
  setMeasure,
  formatAmount,
  perSideSuffix,
  normalizePlanned,
  normalizePlan,
  STRETCH_HOLD,
  SET_VALUE_MAX,
  exportMeasures,
  recordsApply,
  e1rmApplies,
  recordAmount,
  amountRecordLabel,
  type MeasureInfo,
} from "./measures";
