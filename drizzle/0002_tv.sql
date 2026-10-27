CREATE TABLE `tv_pairings` (
	`code` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`user_id` text,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `titles` ADD `links` text;--> statement-breakpoint
ALTER TABLE `titles` ADD `links_updated_at` integer;