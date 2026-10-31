CREATE TABLE `pending_titles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`year` integer,
	`kind` text DEFAULT 'unknown' NOT NULL,
	`user_ids` text NOT NULL,
	`recommended_by` text,
	`note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`last_tried_at` integer
);
--> statement-breakpoint
ALTER TABLE `titles` ADD `available_since` integer;