import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
  programStartDate: text('program_start_date').notNull(),
  programId: integer('program_id'),
  tournamentWeekEnabled: integer('tournament_week_enabled', { mode: 'boolean' })
    .notNull()
    .default(false),
  matchDate: text('match_date'),
  timerSoundEnabled: integer('timer_sound_enabled', { mode: 'boolean' }).notNull().default(true),
  timerVibrationEnabled: integer('timer_vibration_enabled', { mode: 'boolean' })
    .notNull()
    .default(true),
})

export const programs = sqliteTable('programs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  cycleLengthWeeks: integer('cycle_length_weeks').notNull().default(13),
})

export const exercises = sqliteTable('exercises', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  muscleGroup: text('muscle_group').notNull(),
  weightType: text('weight_type', {
    enum: [
      'barbell',
      'dumbbell_per_hand',
      'bodyweight_plus',
      'cable',
      'machine',
      'bodyweight',
      'band',
    ],
  }).notNull(),
  /** What `set_logs.reps` counts for this exercise. */
  measure: text('measure', { enum: ['reps', 'seconds'] }).notNull().default('reps'),
  perSide: integer('per_side', { mode: 'boolean' }).notNull().default(false),
  /** Short technique reminder shown during the workout. */
  cue: text('cue'),
  /** Exercises of one group can replace each other. */
  swapGroup: text('swap_group'),
  /** Defaults used when the exercise replaces another one in a slot. */
  repMin: integer('rep_min'),
  repMax: integer('rep_max'),
  increment: real('increment'),
})

export const workoutTemplates = sqliteTable('workout_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  programId: integer('program_id').notNull(),
  code: text('code', { enum: ['A', 'B', 'H'] }).notNull(),
  sortOrder: integer('sort_order').notNull(),
})

export const exerciseSlots = sqliteTable('exercise_slots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  workoutTemplateId: integer('workout_template_id').notNull(),
  exerciseId: integer('exercise_id').notNull(),
  sortOrder: integer('sort_order').notNull(),
  sets: integer('sets').notNull(),
  repMin: integer('rep_min').notNull(),
  repMax: integer('rep_max').notNull(),
  rirMin: integer('rir_min').notNull(),
  rirMax: integer('rir_max').notNull(),
  restSec: integer('rest_sec').notNull(),
  startWeight: real('start_weight'),
  increment: real('increment').notNull(),
  extraSetInPhase: integer('extra_set_in_phase', { mode: 'boolean' }).notNull().default(false),
  twelveWeekTargetMin: real('twelve_week_target_min'),
  twelveWeekTargetMax: real('twelve_week_target_max'),
  targetReps: integer('target_reps').default(6),
  /** Unused since the two-workout program (kept: columns are only ever added). */
  rotationGroup: text('rotation_group'),
  /** Unused, see rotationGroup. */
  rotationPhase: integer('rotation_phase'),
  /** Removed from the program; kept so past logs still resolve their exercise. */
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  /** Not part of a new session; can be added to it by hand. */
  optional: integer('optional', { mode: 'boolean' }).notNull().default(false),
})

export const workoutSessions = sqliteTable('workout_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  workoutTemplateId: integer('workout_template_id').notNull(),
  date: text('date').notNull(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  /** Unused since the two-workout program: always 1. */
  weekNumber: integer('week_number').notNull(),
  mode: text('mode', { enum: ['normal', 'deload', 'tournament', 'test'] }).notNull(),
  status: text('status', { enum: ['in_progress', 'completed', 'abandoned'] }).notNull(),
  note: text('note'),
  /** Answer to "how are the legs today"; tired = one set less for leg exercises. */
  legsFeel: text('legs_feel', { enum: ['fresh', 'tired'] }),
}, (t) => [
  index('workout_sessions_template_status_finished_idx').on(
    t.workoutTemplateId,
    t.status,
    t.finishedAt,
  ),
])

export const exerciseLogs = sqliteTable('exercise_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: integer('session_id').notNull(),
  exerciseSlotId: integer('exercise_slot_id').notNull(),
  sortOrder: integer('sort_order').notNull(),
  status: text('status', { enum: ['pending', 'done', 'partial', 'skipped'] }).notNull(),
  skipReason: text('skip_reason'),
  suggestedWeight: real('suggested_weight'),
  suggestedStatus: text('suggested_status'),
  /** Exercise actually done: the slot's own one or its replacement. */
  exerciseId: integer('exercise_id'),
  /** Null until the exercise is rated. */
  techniqueClean: integer('technique_clean', { mode: 'boolean' }),
  backFeel: text('back_feel', { enum: ['ok', 'mild', 'pain'] }),
}, (t) => [
  index('exercise_logs_exercise_id_idx').on(t.exerciseId),
  index('exercise_logs_session_id_idx').on(t.sessionId),
  index('exercise_logs_exercise_slot_id_idx').on(t.exerciseSlotId),
])

export const setLogs = sqliteTable('set_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  exerciseLogId: integer('exercise_log_id').notNull(),
  setIndex: integer('set_index').notNull(),
  weight: real('weight'),
  reps: integer('reps'),
  rir: integer('rir'),
  status: text('status', { enum: ['pending', 'done', 'skipped'] }).notNull(),
  isExtra: integer('is_extra', { mode: 'boolean' }).notNull().default(false),
  skipReason: text('skip_reason'),
  completedAt: text('completed_at'),
}, (t) => [index('set_logs_exercise_log_id_set_index_idx').on(t.exerciseLogId, t.setIndex)])

export const progressionState = sqliteTable('progression_state', {
  exerciseSlotId: integer('exercise_slot_id').primaryKey(),
  currentWeight: real('current_weight'),
  stallCount: integer('stall_count').notNull().default(0),
  lastStatus: text('last_status'),
  bwProgressionMode: text('bw_progression_mode'),
  updatedAt: text('updated_at').notNull(),
})

export const restTimers = sqliteTable('rest_timers', {
  sessionId: integer('session_id').primaryKey(),
  endsAt: text('ends_at').notNull(),
  label: text('label'),
})

export const syncReceipts = sqliteTable('sync_receipts', {
  localId: text('local_id').primaryKey(),
  serverSessionId: integer('server_session_id').notNull(),
  syncedAt: text('synced_at').notNull(),
})

export const bodyWeightLogs = sqliteTable('body_weight_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(),
  weightKg: real('weight_kg').notNull(),
  sessionId: integer('session_id').unique(),
  note: text('note'),
  createdAt: text('created_at').notNull(),
})

export type Settings = typeof settings.$inferSelect
export type Program = typeof programs.$inferSelect
export type Exercise = typeof exercises.$inferSelect
export type WorkoutTemplate = typeof workoutTemplates.$inferSelect
export type ExerciseSlot = typeof exerciseSlots.$inferSelect
export type WorkoutSession = typeof workoutSessions.$inferSelect
export type ExerciseLog = typeof exerciseLogs.$inferSelect
export type SetLog = typeof setLogs.$inferSelect
export type ProgressionState = typeof progressionState.$inferSelect
export type RestTimer = typeof restTimers.$inferSelect
export type BodyWeightLog = typeof bodyWeightLogs.$inferSelect

/** A and B take turns in the gym; H is the home workout and never moves that queue. */
export type WorkoutTemplateCode = 'A' | 'B' | 'H'
export type BackFeel = 'ok' | 'mild' | 'pain'
export type LegsFeel = 'fresh' | 'tired'
export type SessionMode = 'normal' | 'deload' | 'tournament' | 'test'
export type SkipReason =
  | 'equipment_busy'
  | 'pain'
  | 'no_time'
  | 'other'

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  equipment_busy: 'Зайнятий тренажер',
  pain: 'Біль або дискомфорт',
  no_time: 'Немає часу',
  other: 'Інше',
}
