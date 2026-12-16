import type { RepDbImages, DbExercise, FilterCounts, ExerciseFilterOptions, DbWorkoutProgram, DbGeneratorSettings, DbWorkoutProgramWithStats, DbWorkoutDay, DbWorkoutExercise, DbDayWithExercises, DbBookmark, DbReport, DbProfile, DbProfileWithStats, DbFollow, DbSubscription, DbWorkoutLoggedSet, DbWorkoutLoggedExercise, DbWorkoutLog, DbUserExercisePr, DbExerciseProgressionPoint, DbWorkoutHistoryExport } from './/interfaces';
export type { RepDbImages, DbExercise, FilterCounts, ExerciseFilterOptions, DbWorkoutProgram, DbGeneratorSettings as GeneratorSettings, DbWorkoutProgramWithStats, DbWorkoutDay, DbWorkoutExercise, DbDayWithExercises, DbBookmark, DbReport, DbProfile, DbProfileWithStats, DbFollow, DbSubscription, DbWorkoutLoggedSet, DbWorkoutLoggedExercise, DbWorkoutLog, DbUserExercisePr, DbExerciseProgressionPoint, DbWorkoutHistoryExport } from './/interfaces';

export function getExerciseThumb(ex: DbExercise): string {
  if (!ex?.images?.flat) return '';
  return ex.images.flat.start || ex.images.flat.main || '';
}

export function getExerciseImages(ex: DbExercise): string[] {
  if (!ex?.images?.flat) return [];
  const f = ex.images.flat;
  if (f.start && f.peak) return [f.start, f.peak];
  if (f.main) return [f.main];
  if (f.start) return [f.start];
  return [];
}
