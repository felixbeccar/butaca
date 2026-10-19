CREATE TABLE `entries` (
	`user_id` text NOT NULL,
	`title_id` text NOT NULL,
	`status` text NOT NULL,
	`rating` integer,
	`note` text,
	`recommended_by` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`added_at` integer DEFAULT (unixepoch()) NOT NULL,
	`watched_at` integer,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `title_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`title_id`) REFERENCES `titles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `entries_user_status` ON `entries` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `titles` (
	`id` text PRIMARY KEY NOT NULL,
	`tmdb_id` integer NOT NULL,
	`media_type` text NOT NULL,
	`title` text NOT NULL,
	`original_title` text,
	`year` integer,
	`poster_path` text,
	`backdrop_path` text,
	`overview` text,
	`genres` text,
	`runtime` integer,
	`seasons` integer,
	`vote_average` real,
	`providers` text,
	`providers_link` text,
	`details_updated_at` integer,
	`providers_updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
