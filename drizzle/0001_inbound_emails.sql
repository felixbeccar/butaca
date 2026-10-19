CREATE TABLE `inbound_emails` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`from` text NOT NULL,
	`subject` text,
	`status` text NOT NULL,
	`result` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
