-- Only adds columns: the program itself and old sessions are switched by
-- scripts/switch-program.ts, which has to be run on purpose.
ALTER TABLE `exercises` ADD `measure` text DEFAULT 'reps' NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `per_side` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `cue` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `swap_group` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `rep_min` integer;--> statement-breakpoint
ALTER TABLE `exercises` ADD `rep_max` integer;--> statement-breakpoint
ALTER TABLE `exercises` ADD `increment` real;--> statement-breakpoint
ALTER TABLE `exercise_slots` ADD `optional` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `legs_feel` text;--> statement-breakpoint
ALTER TABLE `exercise_logs` ADD `exercise_id` integer;--> statement-breakpoint
ALTER TABLE `exercise_logs` ADD `technique_clean` integer;--> statement-breakpoint
ALTER TABLE `exercise_logs` ADD `back_feel` text;--> statement-breakpoint
CREATE INDEX `exercise_logs_exercise_id_idx` ON `exercise_logs` (`exercise_id`);--> statement-breakpoint
UPDATE `exercise_logs` SET `exercise_id` = (
  SELECT s.`exercise_id` FROM `exercise_slots` s WHERE s.`id` = `exercise_logs`.`exercise_slot_id`
);
